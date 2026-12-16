// Workday career sites (Sysco LABS, LSEG …) expose a public JSON API ("CXS"):
//   POST {api}/jobs            → list, 20 per page: { total, jobPostings[{ externalPath, ... }] }
//   GET  {api}{externalPath}   → one job: { jobPostingInfo, hiringOrganization, similarJobs }
// where {api} = https://<host>/wday/cxs/<tenant>/<site>
import { politeFetch } from "../lib/http.ts";
import { categoryOf, htmlToText, roleTypeOf, workModeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";

export type WorkdayConfig = {
  name: string; // sources.name
  company: string; // canonical company name
  host: string;
  tenant: string;
  site: string;
  appliedFacets?: Record<string, string[]>; // e.g. a Sri Lanka location filter
  searchText?: string;
};

type ListPage = { total: number; jobPostings?: { externalPath: string }[] };
type JobInfo = {
  title: string;
  jobDescription?: string;
  location?: string;
  startDate?: string; // yyyy-mm-dd, the posting date
  timeType?: string;
  remoteType?: string;
  jobReqId: string;
  externalUrl: string;
  postedOn?: string; // relative text ("Posted Today") — changes daily, so never hashed
  jobRequisitionLocation?: { descriptor?: string; country?: { descriptor?: string } };
};
type Detail = { jobPostingInfo: JobInfo; hiringOrganization?: { name?: string } };

const PAGE_SIZE = 20; // Workday's maximum

export function workday(cfg: WorkdayConfig): SourceAdapter {
  const api = `https://${cfg.host}/wday/cxs/${cfg.tenant}/${cfg.site}`;
  const json = { "content-type": "application/json" };

  return {
    name: cfg.name,

    async *fetch() {
      let total = Infinity;
      for (let offset = 0; offset < total; offset += PAGE_SIZE) {
        const body = JSON.stringify({ appliedFacets: cfg.appliedFacets ?? {}, limit: PAGE_SIZE, offset, searchText: cfg.searchText ?? "" });
        const page: ListPage = JSON.parse(await politeFetch(`${api}/jobs`, { method: "POST", headers: json, body, source: cfg.name }));
        if (offset === 0) total = page.total; // later pages report total = 0 (Workday quirk)
        if (!page.jobPostings?.length) break;

        // ponytail: one detail request per posting every run (~4 s each). Fine for ~50 jobs;
        // if a source grows to hundreds, skip details for rawIds already stored and unchanged.
        for (const posting of page.jobPostings) {
          const detail: Detail = JSON.parse(await politeFetch(`${api}${posting.externalPath}`, { source: cfg.name }));
          const { postedOn: _volatile, ...info } = detail.jobPostingInfo;
          yield {
            rawId: info.jobReqId,
            url: info.externalUrl,
            payload: { jobPostingInfo: info, hiringOrganization: detail.hiringOrganization },
          };
        }
      }
    },

    parse: (item) => parseWorkday(item, cfg),
  };
}

export function parseWorkday(item: RawItem, cfg: Pick<WorkdayConfig, "name" | "company">): NormalizedJob | null {
  const info = (item.payload as Detail).jobPostingInfo;
  if (!info?.title) return null;
  const description = htmlToText(info.jobDescription ?? "");
  const place = (info.jobRequisitionLocation?.descriptor ?? info.location ?? "").replace(/\s+/g, " ").trim();
  const country = info.jobRequisitionLocation?.country?.descriptor;
  const location = country && !place.includes(country) ? `${place}, ${country}` : place;

  return {
    title: info.title.trim(),
    company: cfg.company,
    category: categoryOf(info.title),
    roleType: roleTypeOf(info.title),
    location,
    workMode: workModeOf(`${info.remoteType ?? ""} ${description}`),
    postedDate: info.startDate ?? null,
    closingDate: null, // Workday does not publish closing dates
    skills: [], // Phase 4
    source: cfg.name,
    applyUrl: info.externalUrl,
    sourceUrl: info.externalUrl,
    rawId: info.jobReqId,
  };
}
