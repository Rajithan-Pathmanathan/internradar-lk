// IFS — SmartRecruiters career page (ifs.com itself has a bot checkpoint; SmartRecruiters' JSON API is
// robots-disallowed). careers.smartrecruiters.com has no robots.txt; Node fetch gets 200 (2026-12-16).
//   https://careers.smartrecruiters.com/IFS1?location=Colombo → li.opening-job cards (24 on 2026-12-16),
//   server-rendered. Cards: a[href=jobs.smartrecruiters.com/IFS1/<id>-<slug>], h4 title, optional
//   spl-tooltip "Employees work in a hybrid mode" / "Employees can work remotely".
import * as cheerio from "cheerio";
import { politeFetch } from "../lib/http.ts";
import { categoryOf, roleTypeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";
import type { WorkMode } from "@internradar/db";

const NAME = "IFS";
// ponytail: one page; if Colombo ever passes the page size, follow its "?page=N" links
const URL_COLOMBO = "https://careers.smartrecruiters.com/IFS1?location=Colombo";

export type IfsCard = { id: string; title: string; workplace: string; url: string };

export function ifsCards(html: string): IfsCard[] {
  const $ = cheerio.load(html);
  return $("li.opening-job")
    .toArray()
    .map((li) => {
      const card = $(li);
      const url = card.find("a[href*='/IFS1/']").first().attr("href") ?? "";
      return {
        id: url.match(/\/IFS1\/(\d+)/)?.[1] ?? "",
        title: card.find("h4").first().text().replace(/\s+/g, " ").trim(),
        workplace: card.find("spl-tooltip").attr("content") ?? "",
        url,
      };
    })
    .filter((c) => c.id && c.title);
}

export const ifs: SourceAdapter = {
  name: NAME,

  async *fetch() {
    for (const c of ifsCards(await politeFetch(URL_COLOMBO, { source: NAME }))) yield { rawId: c.id, url: c.url, payload: c };
  },

  parse: parseIfs,
};

export function ifsWorkMode(tooltip: string): WorkMode {
  if (/hybrid/i.test(tooltip)) return "Hybrid";
  if (/remote/i.test(tooltip)) return "Remote";
  return "Unknown"; // no tooltip = not stated
}

export function parseIfs(item: RawItem): NormalizedJob | null {
  const c = item.payload as IfsCard;
  if (!c?.title) return null;
  return {
    title: c.title,
    company: "IFS",
    category: categoryOf(c.title),
    roleType: roleTypeOf(c.title),
    location: "Colombo, Sri Lanka",
    workMode: ifsWorkMode(c.workplace),
    postedDate: null,
    closingDate: null,
    skills: [],
    source: NAME,
    applyUrl: c.url,
    sourceUrl: c.url,
    rawId: c.id,
  };
}
