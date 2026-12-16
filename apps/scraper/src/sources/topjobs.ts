// TopJobs — old JSP site, no robots.txt (redirects to home page) → no restrictions; Node fetch gets 200.
// One page per functional area lists every open ad in a table (no paging):
//   FA=HNS  IT hardware / networks / systems   (81 ads on 2026-12-16)
//   FA=SDQ  IT software / DB / QA / web          (~262 ads)
// Row: tr[onclick="createAlert(rid, ac, jc, ec, …)"], h2 = title, h1 = company, then opening date,
// closing date ("Tue Dec 29 2026") and town cells. Many ads are images → title-only is all we get.
import * as cheerio from "cheerio";
import { politeFetch } from "../lib/http.ts";
import { categoryOf, roleTypeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";

const NAME = "TopJobs";
const AREAS = ["HNS", "SDQ"];

export type TopJobsRow = { jc: string; title: string; company: string; opening: string; closing: string; town: string; url: string };

export function topJobsRows(html: string, fa: string): TopJobsRow[] {
  const $ = cheerio.load(html);
  return $("tr[onclick^='createAlert']")
    .toArray()
    .map((el) => {
      const row = $(el);
      const [rid = "0", ac = "", jc = "", ec = ""] = [...(row.attr("onclick") ?? "").matchAll(/'([^']*)'/g)].map((m) => m[1]);
      const cells = row.children("td").toArray().map((td) => $(td).text().replace(/\s+/g, " ").trim());
      return {
        jc,
        title: row.find("h2").first().text().replace(/\s+/g, " ").trim(),
        company: row.find("h1").first().text().replace(/\s+/g, " ").trim(),
        opening: cells[4] ?? "",
        closing: cells[5] ?? "",
        town: cells[6] ?? "",
        url: `https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=${rid}&ac=${ac}&jc=${jc}&ec=${ec}&pg=applicant/vacancybyfunctionalarea.jsp&fa=${fa}`,
      };
    })
    .filter((r) => r.jc && r.title);
}

export const topjobs: SourceAdapter = {
  name: NAME,

  async *fetch() {
    const seen = new Set<string>();
    for (const fa of AREAS) {
      const html = await politeFetch(`https://www.topjobs.lk/applicant/vacancybyfunctionalarea.jsp?FA=${fa}`, { source: NAME });
      for (const r of topJobsRows(html, fa)) {
        if (seen.has(r.jc)) continue;
        seen.add(r.jc);
        yield { rawId: r.jc, url: r.url, payload: r };
      }
    }
  },

  parse: parseTopJobs,
};

const MONTHS: Record<string, string> = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };

/** "Tue Dec 29 2026" → "2026-12-29" */
export function topJobsDate(s: string): string | null {
  const m = s.match(/([A-Z][a-z]{2}) (\d{1,2}) (\d{4})/);
  return m && MONTHS[m[1]] ? `${m[3]}-${MONTHS[m[1]]}-${m[2].padStart(2, "0")}` : null;
}

export function parseTopJobs(item: RawItem): NormalizedJob | null {
  const r = item.payload as TopJobsRow;
  if (!r?.title) return null;
  return {
    title: r.title,
    company: r.company,
    category: categoryOf(r.title),
    roleType: roleTypeOf(r.title),
    location: r.town,
    workMode: "Unknown", // the ad body is often an image
    postedDate: topJobsDate(r.opening),
    closingDate: topJobsDate(r.closing),
    skills: [],
    source: NAME,
    applyUrl: r.url,
    sourceUrl: r.url,
    rawId: r.jc,
  };
}
