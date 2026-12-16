// N-able (Pvt) Ltd, Sri Lanka — https://www.n-able.biz/careers/ (NOT the global n-able.com).
// robots.txt: Yoast default, all allowed. Node fetch gets 200 (probed 2026-12-16).
// One static page: every opening is a `div.job[data-slug]` with an h3 title, a .meta line and the full
// description in <template class="job-body">. Apply is a form on the same page → applyUrl = page + #job-<slug>.
import * as cheerio from "cheerio";
import { politeFetch } from "../lib/http.ts";
import { categoryOf, htmlToText, roleTypeOf, workModeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";

const NAME = "N-able";
const PAGE = "https://www.n-able.biz/careers/";

export type NableJob = { slug: string; title: string; meta: string; description: string };

export function nableJobs(html: string): NableJob[] {
  const $ = cheerio.load(html);
  return $("div.job[data-slug]")
    .toArray()
    .map((el) => {
      const job = $(el);
      return {
        slug: job.attr("data-slug") ?? "",
        title: job.find("h3").first().text().replace(/\s+/g, " ").trim(),
        meta: job.find(".meta").first().text().replace(/\s+/g, " ").trim(),
        description: htmlToText(job.find("template.job-body").html() ?? ""),
      };
    })
    .filter((j) => j.slug && j.title);
}

export const nable: SourceAdapter = {
  name: NAME,

  async *fetch() {
    for (const job of nableJobs(await politeFetch(PAGE, { source: NAME }))) {
      yield { rawId: job.slug, url: `${PAGE}#job-${job.slug}`, payload: job };
    }
  },

  parse: parseNable,
};

export function parseNable(item: RawItem): NormalizedJob | null {
  const j = item.payload as NableJob;
  if (!j?.title) return null;
  const url = `${PAGE}#job-${j.slug}`;
  return {
    title: j.title,
    company: "N-able",
    category: categoryOf(j.title, j.description),
    roleType: roleTypeOf(j.title),
    location: j.meta || "Colombo, Sri Lanka", // most jobs show no location; N-able is Colombo-based
    workMode: workModeOf(`${j.meta} ${j.description}`),
    postedDate: null,
    closingDate: null,
    skills: [],
    source: NAME,
    applyUrl: url,
    sourceUrl: url,
    rawId: j.slug,
    description: j.description,
  };
}
