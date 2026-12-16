// XpressJobs (xpress.jobs) — React site backed by a public JSON API (robots.txt allows all):
//   GET /api/jobs/searchJobs?page=N&pageSize=20&sectors=<id>&…  → array of jobs, each with recordCount (= total)
// The list already has title, company, closing date, location and a remote flag, so no detail requests.
import { politeFetch } from "../lib/http.ts";
import { categoryOf, roleTypeOf, workModeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";
import type { WorkMode } from "@internradar/db";

const SECTORS = [27, 30, 139]; // Internship/Undergraduate, IT-SWare/Internet, IT-HWare/Networks/Systems
const PAGE_SIZE = 20;
const NAME = "XpressJobs";

type ListItem = {
  jobId: number;
  jobTitle: string;
  organizationId: number;
  organizationName: string;
  overview: string | null;
  expiryDateOnWebsite: string | null; // "2026-12-30T01:54:55.437"
  jobType: string | null;
  locations: string | null; // " Colombo, Western Province; Work From Home / Hybrid, Remote Work"
  remote: boolean;
  isGovernmentJob: boolean;
  recordCount: number;
};

/** Only stable fields are kept: counters such as viewCount / expireDayCountDown change daily. */
const stableFields = (j: ListItem) => ({
  jobId: j.jobId,
  jobTitle: j.jobTitle,
  organizationId: j.organizationId,
  organizationName: j.organizationName,
  overview: j.overview,
  expiryDateOnWebsite: j.expiryDateOnWebsite,
  jobType: j.jobType,
  locations: j.locations,
  remote: j.remote,
  isGovernmentJob: j.isGovernmentJob,
});

const jobUrl = (id: number | string) => `https://xpress.jobs/jobs/view/${id}`;

export const xpressjobs: SourceAdapter = {
  name: NAME,

  async *fetch() {
    const seen = new Set<number>(); // a job can be in two sectors
    for (const sector of SECTORS) {
      for (let page = 1; ; page++) {
        const url =
          `https://xpress.jobs/api/jobs/searchJobs?page=${page}&pageSize=${PAGE_SIZE}&keyword=&locations=` +
          `&sectors=${sector}&jobTypes=&careerLevels=&sortBy=SortedCreateDate+DESC&byCVLess=false&byWalkIn=false`;
        const items: ListItem[] = JSON.parse(await politeFetch(url, { source: NAME }));
        for (const item of items) {
          if (seen.has(item.jobId)) continue;
          seen.add(item.jobId);
          yield { rawId: String(item.jobId), url: jobUrl(item.jobId), payload: stableFields(item) };
        }
        if (items.length < PAGE_SIZE || page * PAGE_SIZE >= (items[0]?.recordCount ?? 0)) break;
      }
    }
  },

  parse: parseXpressJobs,
};

export function parseXpressJobs(item: RawItem): NormalizedJob | null {
  const j = item.payload as ReturnType<typeof stableFields>;
  if (!j?.jobTitle) return null;
  const location = (j.locations ?? "").replace(/\s+/g, " ").trim();
  return {
    title: j.jobTitle.replace(/\s+/g, " ").trim(),
    company: j.organizationName.trim(),
    category: categoryOf(j.jobTitle, j.overview ?? ""),
    roleType: roleTypeOf(j.jobTitle),
    location,
    workMode: xpressWorkMode(`${j.jobTitle} ${j.overview ?? ""}`, location, j.remote),
    postedDate: null, // the list API has no posting date
    closingDate: j.expiryDateOnWebsite?.slice(0, 10) ?? null,
    skills: [],
    source: NAME,
    applyUrl: jobUrl(j.jobId),
    sourceUrl: jobUrl(j.jobId),
    rawId: String(j.jobId),
    description: j.overview ?? "",
  };
}

/**
 * Words in the text win ("| Hybrid" in a title). Otherwise use the portal's own data:
 * remote=false → a physical-location job (On-site); remote=true plus a real place → Hybrid;
 * remote=true and only the "Work From Home / Hybrid, Remote Work" option → Remote.
 */
export function xpressWorkMode(text: string, location: string, remote: boolean): WorkMode {
  const fromText = workModeOf(text);
  if (fromText !== "Unknown") return fromText;
  if (!remote) return "OnSite";
  const places = location.split(";").map((p) => p.trim()).filter((p) => p && !/work from home|remote/i.test(p));
  return places.length > 0 ? "Hybrid" : "Remote";
}
