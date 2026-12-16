// MillenniumIT ESP — vacancies on Manatal: https://www.careers-page.com/mitesp (no robots.txt → allowed;
// Node fetch gets 200, no bot challenge — probed 2026-12-16). Server-rendered list, 25 per page,
// "?page=N" links until the last page. Cards: li.media → h5 title, map-marker location, building = department.
import * as cheerio from "cheerio";
import { politeFetch } from "../lib/http.ts";
import { categoryOf, roleTypeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";

const NAME = "MillenniumIT ESP";
const BASE = "https://www.careers-page.com/mitesp";
const MAX_PAGES = 10; // ponytail: safety cap; ~2 pages on 2026-12-16

export type MitespCard = { code: string; title: string; location: string; department: string; url: string };

export function mitespPage(html: string): { cards: MitespCard[]; hasNext: (page: number) => boolean } {
  const $ = cheerio.load(html);
  const cards = $("li.media")
    .toArray()
    .map((li) => {
      const card = $(li);
      const href = card.find("a[href*='/job/']").first().attr("href") ?? "";
      const info = card.find(".media-body > span.text-secondary");
      return {
        code: href.split("/job/")[1] ?? "",
        title: card.find("h5").text().replace(/\s+/g, " ").trim(),
        location: info.find(".fa-map-marker-alt").parent().text().replace(/\s+/g, " ").trim(),
        department: info.find(".fa-building").parent().text().replace(/\s+/g, " ").trim(),
        url: "https://www.careers-page.com" + href,
      };
    })
    .filter((c) => c.code && c.title);
  const pageLinks = new Set($("a[href^='?page=']").toArray().map((a) => $(a).attr("href")));
  return { cards, hasNext: (page) => pageLinks.has(`?page=${page + 1}`) };
}

export const mitesp: SourceAdapter = {
  name: NAME,

  async *fetch() {
    const seen = new Set<string>();
    for (let page = 1; page <= MAX_PAGES; page++) {
      const { cards, hasNext } = mitespPage(await politeFetch(page === 1 ? BASE : `${BASE}?page=${page}`, { source: NAME }));
      for (const c of cards) {
        if (seen.has(c.code)) continue;
        seen.add(c.code);
        yield { rawId: c.code, url: c.url, payload: c };
      }
      if (!hasNext(page)) break;
    }
  },

  parse: parseMitesp,
};

export function parseMitesp(item: RawItem): NormalizedJob | null {
  const c = item.payload as MitespCard;
  if (!c?.title) return null;
  return {
    title: c.title,
    company: "MillenniumIT ESP",
    category: categoryOf(c.title, c.department), // department e.g. "Managed Services", "Cyber Security"
    roleType: roleTypeOf(c.title),
    location: c.location || "Sri Lanka", // a few cards list no location; the company is Sri Lanka only
    workMode: "Unknown", // only on the job page
    postedDate: null,
    closingDate: null,
    skills: [],
    source: NAME,
    applyUrl: c.url,
    sourceUrl: c.url,
    rawId: c.code,
  };
}
