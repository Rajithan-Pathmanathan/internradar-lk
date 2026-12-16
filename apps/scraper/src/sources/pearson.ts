// Pearson (pearson.jobs, a Nuxt site) — public JSON search API; robots.txt only disallows /*feed/:
//   GET /api/v1/solr/search?location=Sri%20Lanka&page=N&num_items=15
//   → { jobs[], pagination: { total, has_more_pages, page } }
// The list has everything we need (title, location, description, work type), so no detail requests.
import { politeFetch } from "../lib/http.ts";
import { categoryOf, htmlToText, roleTypeOf, workModeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";
import type { WorkMode } from "@internradar/db";

const NAME = "Pearson";

type PearsonJob = {
  guid: string; // stable id, e.g. "25D46D85D2914F7082F4EDB64D0C5D81"
  reqid: string;
  title_exact: string;
  title_slug: string;
  company_exact: string;
  location_exact: string; // "Colombo, LKA" | "Virtual, LKA"
  city_exact?: string;
  country_exact?: string;
  date_new?: string; // posting timestamp
  description?: string; // markdown-ish text
  job_category?: string;
  job_type?: string;
  job_shift?: string;
  other?: string; // JSON string: {"Job Family":"TECHNOLOGY","WorkPlaceTypeCode":"Hybrid"}
};
type SearchResponse = { jobs: PearsonJob[]; pagination: { has_more_pages: boolean } };

/** Only stable fields are kept: score, salted_date and _version_ change between requests. */
const stableFields = (j: PearsonJob) => ({
  guid: j.guid,
  reqid: j.reqid,
  title_exact: j.title_exact,
  title_slug: j.title_slug,
  company_exact: j.company_exact,
  location_exact: j.location_exact,
  city_exact: j.city_exact,
  country_exact: j.country_exact,
  date_new: j.date_new,
  description: j.description,
  job_category: j.job_category,
  job_type: j.job_type,
  job_shift: j.job_shift,
  other: j.other,
});

/** "Virtual, LKA" + "staff-data-engineer" + guid → https://pearson.jobs/virtual-lka/staff-data-engineer/<guid>/job/ */
const jobUrl = (j: Pick<PearsonJob, "location_exact" | "title_slug" | "guid">) =>
  `https://pearson.jobs/${j.location_exact.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}/${j.title_slug}/${j.guid}/job/`;

export const pearson: SourceAdapter = {
  name: NAME,

  async *fetch() {
    for (let page = 1; ; page++) {
      const url = `https://pearson.jobs/api/v1/solr/search?location=Sri%20Lanka&page=${page}&num_items=15`;
      const res: SearchResponse = JSON.parse(await politeFetch(url, { source: NAME }));
      for (const job of res.jobs) yield { rawId: job.guid, url: jobUrl(job), payload: stableFields(job) };
      if (!res.pagination?.has_more_pages) break;
    }
  },

  parse: parsePearson,
};

export function parsePearson(item: RawItem): NormalizedJob | null {
  const j = item.payload as ReturnType<typeof stableFields>;
  if (!j?.title_exact) return null;
  const url = jobUrl(j);
  return {
    title: j.title_exact.trim(),
    company: "Pearson",
    category: categoryOf(j.title_exact, htmlToText(j.description ?? "")),
    roleType: roleTypeOf(j.title_exact),
    location: [j.location_exact, j.country_exact].filter(Boolean).join(", "),
    workMode: pearsonWorkMode(j.other, j.description ?? ""),
    postedDate: j.date_new?.slice(0, 10) ?? null,
    closingDate: null, // not published
    skills: [],
    source: NAME,
    applyUrl: url,
    sourceUrl: url,
    rawId: j.guid,
    description: htmlToText(j.description ?? ""),
  };
}

const WORKPLACE: Record<string, WorkMode> = { hybrid: "Hybrid", remote: "Remote", onsite: "OnSite", "on-site": "OnSite" };

/** Pearson's own WorkPlaceTypeCode first, else words in the description. */
export function pearsonWorkMode(other: string | undefined, description: string): WorkMode {
  try {
    const code = String(JSON.parse(other ?? "{}").WorkPlaceTypeCode ?? "").toLowerCase();
    if (WORKPLACE[code]) return WORKPLACE[code];
  } catch {
    // malformed "other" → fall through to the description
  }
  return workModeOf(htmlToText(description));
}
