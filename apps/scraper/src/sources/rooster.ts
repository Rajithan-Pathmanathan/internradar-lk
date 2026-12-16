// Rooster.jobs — public JSON search API (api.rooster.jobs has no robots.txt → allowed).
//   POST https://api.rooster.jobs/jobSearch/jobs/search
//   body {"query":["devops"],"limit":20,"page":1,"filters":{"country":"Sri Lanka","jobTypes":["internship"]}}
//   → { status, message, body: { count, facets, data[] } }
// Body keys captured from the site's own requests (2026-12-16). Paging works without login.
import { politeFetch } from "../lib/http.ts";
import { categoryOf, roleTypeOf, workModeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";
import type { WorkMode } from "@internradar/db";

const NAME = "Rooster.jobs";
// Keyword search is fuzzy (matches descriptions; 480 hits, 29 IT on 2026-12-16) → page 1 only.
const SEARCHES: { query: string[]; filters: Record<string, unknown>; pages: number }[] = [
  { query: [], filters: { jobTypes: ["internship"] }, pages: 5 }, // every internship in Sri Lanka (48 = 3 pages)
  ...["intern", "trainee", "devops", "cloud", "security", "cyber", "soc", "network", "system administrator", "sre", "linux", "infrastructure", "it support"].map(
    (q) => ({ query: [q], filters: {}, pages: 1 }),
  ),
];

type RoosterJob = {
  id: number;
  title: string;
  description: string;
  company_name: string;
  subsidiary_company_name: string | null;
  job_type: string; // full-time | internship | contract | part-time …
  location: string;
  tags: string[];
  created_at: string; // "2026-12-07 16:11:40"
  remote: boolean;
  class: string;
  subclass: string;
};

/** updated_at, logos and salary fields are dropped: they change without the job changing. */
const stableFields = (j: RoosterJob) => ({
  id: j.id,
  title: j.title,
  description: j.description,
  company_name: j.company_name,
  subsidiary_company_name: j.subsidiary_company_name,
  job_type: j.job_type,
  location: j.location,
  tags: j.tags,
  created_at: j.created_at,
  remote: j.remote,
  class: j.class,
  subclass: j.subclass,
});

const jobUrl = (id: number | string) => `https://rooster.jobs/jobs/${id}`;

export const rooster: SourceAdapter = {
  name: NAME,

  async *fetch() {
    const seen = new Set<number>();
    for (const s of SEARCHES) {
      for (let page = 1; page <= s.pages; page++) {
        const body = JSON.stringify({ query: s.query, limit: 20, page, filters: { country: "Sri Lanka", ...s.filters } });
        const res = JSON.parse(
          await politeFetch("https://api.rooster.jobs/jobSearch/jobs/search", { method: "POST", headers: { "content-type": "application/json" }, body, source: NAME }),
        ) as { status: number; body?: { count: number; data: RoosterJob[] } };
        if (res.status !== 200 || !res.body) throw new Error(`Rooster search ${body} → status ${res.status}`);
        for (const job of res.body.data) {
          if (seen.has(job.id)) continue;
          seen.add(job.id);
          yield { rawId: String(job.id), url: jobUrl(job.id), payload: stableFields(job) };
        }
        if (page * 20 >= res.body.count) break;
      }
    }
  },

  parse: parseRooster,
};

export function parseRooster(item: RawItem): NormalizedJob | null {
  const j = item.payload as ReturnType<typeof stableFields>;
  if (!j?.title) return null;
  const roleType = roleTypeOf(j.title);
  return {
    title: j.title.replace(/\s+/g, " ").trim(),
    company: (j.subsidiary_company_name ?? j.company_name ?? "").trim(),
    category: categoryOf(j.title, `${j.class} ${j.subclass} ${j.description}`),
    roleType: roleType === "Excluded" && j.job_type === "internship" ? "Intern" : roleType,
    location: j.location ?? "",
    workMode: roosterWorkMode(j.remote, j.description ?? ""),
    postedDate: j.created_at?.slice(0, 10) ?? null,
    closingDate: null, // not published
    skills: j.tags ?? [],
    source: NAME,
    applyUrl: jobUrl(j.id),
    sourceUrl: jobUrl(j.id),
    rawId: String(j.id),
    description: j.description ?? "",
  };
}

/** Words in the description win (hybrid/on-site); otherwise the remote flag. */
export function roosterWorkMode(remote: boolean, description: string): WorkMode {
  const fromText = workModeOf(description);
  if (fromText !== "Unknown") return fromText;
  return remote ? "Remote" : "OnSite";
}
