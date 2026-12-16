// ITPro.lk — tech-only job board, server-rendered (Node fetch 200 through Cloudflare, 2026-12-16).
// robots.txt: `*` only disallows admin paths, but the Twitterbot group adds Crawl-delay 10 and
// Disallow /*? — we honour both: ≥10 s between requests, no URLs with "?". Paging is "?p=N", so we
// read page 1 (newest 50) of 4 categories; with daily runs that catches new posts.
import * as cheerio from "cheerio";
import { politeFetch } from "../lib/http.ts";
import { categoryOf, roleTypeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";

const NAME = "ITPro.lk";
const CATEGORIES = ["internship", "devops-cloud", "hardware-networking", "information-technology"];

export type ItproCard = { id: string; title: string; company: string; location: string; jobType: string; postedAt: string; url: string };

export function itproCards(html: string): ItproCard[] {
  const $ = cheerio.load(html);
  return $("article.job-card")
    .toArray()
    .map((el) => {
      const card = $(el);
      const [location = "", jobType = ""] = card.find(".jc-company-info span.la").first().text().split("•").map((s) => s.trim());
      return {
        id: card.attr("id") ?? "",
        title: card.find(".jc-title").text().replace(/\s+/g, " ").trim(),
        company: card.find(".jc-company").text().replace(/\s+/g, " ").trim(),
        location,
        jobType,
        postedAt: card.find("time.time-posted").attr("datetime") ?? "",
        url: card.find("a.jcl").attr("href") ?? "",
      };
    })
    .filter((c) => c.id && c.title);
}

export const itpro: SourceAdapter = {
  name: NAME,

  async *fetch() {
    const seen = new Set<string>();
    for (const cat of CATEGORIES) {
      for (const c of itproCards(await politeFetch(`https://itpro.lk/jobs/${cat}/`, { source: NAME, minGapMs: 10_000 }))) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        yield { rawId: c.id, url: c.url, payload: c };
      }
    }
  },

  parse: parseItpro,
};

export function parseItpro(item: RawItem): NormalizedJob | null {
  const c = item.payload as ItproCard;
  if (!c?.title) return null;
  const roleType = roleTypeOf(c.title);
  return {
    title: c.title,
    company: c.company,
    category: categoryOf(c.title),
    roleType: roleType === "Excluded" && /internship/i.test(c.jobType) ? "Intern" : roleType,
    location: c.location,
    workMode: /remote/i.test(c.location) ? "Remote" : "Unknown",
    postedDate: c.postedAt.slice(0, 10) || null, // local (+05:30) date
    closingDate: null,
    skills: [],
    source: NAME,
    applyUrl: c.url,
    sourceUrl: c.url,
    rawId: c.id,
  };
}
