// WSO2 / Choreo Labs — wso2.com/careers redirects to choreolabs.com/careers (robots.txt allows /careers).
// Two static pages, read with Cheerio:
//   /careers               → li.cl-car-card (all jobs are in the HTML; "Load More" only un-hides cards)
//   /careers/internships/  → .pd-card-col cards
// Cards carry title, team and country, so no detail requests (2 requests per run).
import * as cheerio from "cheerio";
import { politeFetch } from "../lib/http.ts";
import { categoryOf, roleTypeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";

const NAME = "WSO2";
const ORIGIN = "https://choreolabs.com";

export type ChoreoCard = { rawId: string; title: string; team: string; location: string; jobType: string; url: string };

/** Main careers page: `/careers/<id>/<yyyy-mm>-<slug>-<country>` → rawId = id. */
export function choreoCareers(html: string): ChoreoCard[] {
  const $ = cheerio.load(html);
  return $("li.cl-car-card")
    .toArray()
    .map((li) => {
      const card = $(li);
      const href = card.find("a").attr("href") ?? "";
      const meta = card.find(".cl-car-card__meta span").toArray().map((s) => $(s).text().trim());
      return {
        rawId: href.match(/\/careers\/(\d+)\//)?.[1] ?? href,
        title: card.find(".cl-story-card__name").text().trim(),
        team: card.find(".cl-tag").text().trim(),
        location: meta[0] ?? card.attr("data-location") ?? "",
        jobType: meta[1] ?? "",
        url: ORIGIN + href,
      };
    });
}

/** Internships page: `/careers/internships/<slug>/` → rawId = "internship/<slug>". */
export function choreoInternships(html: string): ChoreoCard[] {
  const $ = cheerio.load(html);
  return $(".pd-card-col")
    .toArray()
    .map((col) => {
      const card = $(col);
      const href = card.find("a").first().attr("href") ?? "";
      return {
        rawId: "internship/" + href.replace(/\/$/, "").split("/").pop(),
        title: card.find("h5").text().trim(),
        team: card.attr("data-pd-team") ?? "",
        location: card.attr("data-pd-location") ?? "",
        jobType: "Intern",
        url: ORIGIN + href,
      };
    });
}

const isSriLanka = (c: ChoreoCard) => /sri[ -]lanka/i.test(c.location);

export const wso2: SourceAdapter = {
  name: NAME,

  async *fetch() {
    const cards = [
      ...choreoCareers(await politeFetch(`${ORIGIN}/careers`, { source: NAME })),
      ...choreoInternships(await politeFetch(`${ORIGIN}/careers/internships/`, { source: NAME })),
    ];
    for (const c of cards.filter(isSriLanka)) yield { rawId: c.rawId, url: c.url, payload: c };
  },

  parse: parseWso2,
};

export function parseWso2(item: RawItem): NormalizedJob | null {
  const c = item.payload as ChoreoCard;
  if (!c?.title) return null;
  const roleType = roleTypeOf(c.title);
  return {
    title: c.title,
    company: "WSO2", // canonical name; the site now says "Choreo Labs"
    category: categoryOf(c.title),
    roleType: roleType === "Excluded" && c.jobType === "Intern" ? "Intern" : roleType,
    location: "Colombo, Sri Lanka", // ponytail: all Sri Lanka roles are at the Colombo office; read the detail page if that changes
    workMode: "Unknown",
    postedDate: null,
    closingDate: null,
    skills: [],
    source: NAME,
    applyUrl: c.url,
    sourceUrl: c.url,
    rawId: c.rawId,
  };
}
