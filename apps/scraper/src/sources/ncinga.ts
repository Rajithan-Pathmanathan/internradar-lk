// NCINGA — https://www.ncinga.net/careers-people/ (WordPress behind Cloudflare; Node fetch gets 200,
// probed 2026-12-16). robots.txt only disallows /wp-admin/.
// List cards (.img-content-card) → job pages, which add "Job Type:" and "Job Location:" (1 + N requests;
// 4 jobs on 2026-12-16). Apply = email CV (careers@ncinga.net) or the form on the job page.
import * as cheerio from "cheerio";
import { politeFetch } from "../lib/http.ts";
import { categoryOf, roleTypeOf, workModeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";

const NAME = "NCINGA";
const LIST = "https://www.ncinga.net/careers-people/";

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Job page URLs from the careers list. */
export function ncingaLinks(html: string): string[] {
  const $ = cheerio.load(html);
  const links = $(".img-content-card a[href*='/careers-people/']").toArray().map((a) => $(a).attr("href") ?? "");
  return [...new Set(links.filter((h) => /\/careers-people\/[^/]+\/$/.test(h)))];
}

export type NcingaJob = { slug: string; url: string; title: string; jobType: string; location: string; description: string };

export function ncingaJob(html: string, url: string): NcingaJob {
  const $ = cheerio.load(html);
  const facts = clean($(".double-para").filter((_, el) => $(el).text().includes("Job Type:")).first().text());
  return {
    slug: url.replace(/\/$/, "").split("/").pop() ?? url,
    url,
    title: clean($("h1.double-heading-1").first().text()),
    jobType: facts.match(/Job Type:\s*(.*?)\s*(?:Job Location:|$)/)?.[1] ?? "",
    location: facts.match(/Job Location:\s*(.*)$/)?.[1] ?? "",
    description: $(".double-heading-paragraph, .comp-heading-with-list")
      .toArray()
      .map((el) => clean($(el).text()))
      .join("\n"),
  };
}

export const ncinga: SourceAdapter = {
  name: NAME,

  async *fetch() {
    for (const url of ncingaLinks(await politeFetch(LIST, { source: NAME }))) {
      const job = ncingaJob(await politeFetch(url, { source: NAME }), url);
      yield { rawId: job.slug, url, payload: job };
    }
  },

  parse: parseNcinga,
};

export function parseNcinga(item: RawItem): NormalizedJob | null {
  const j = item.payload as NcingaJob;
  if (!j?.title) return null;
  const roleType = roleTypeOf(j.title);
  return {
    title: j.title,
    company: "NCINGA",
    category: categoryOf(j.title, j.description),
    roleType: roleType === "Excluded" && /intern/i.test(j.jobType) ? "Intern" : roleType,
    location: !j.location ? "Sri Lanka" : /sri lanka/i.test(j.location) ? j.location : `${j.location}, Sri Lanka`,
    workMode: workModeOf(j.description),
    postedDate: null,
    closingDate: null,
    skills: [],
    source: NAME,
    applyUrl: j.url,
    sourceUrl: j.url,
    rawId: j.slug,
    description: j.description,
  };
}
