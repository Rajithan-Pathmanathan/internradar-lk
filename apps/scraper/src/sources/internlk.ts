// intern.lk — robots.txt explicitly allows POST /api/search/jobs for all bots.
// Without signing in only page 1 (20 items) of a search is returned (page 2 → "sign_in_required"),
// and we never sign in. So we run several narrow searches, newest first, once a day.
// The API ignores category/district keys (tested 2026-12-16): filtering happens in Phase 4.
import { politeFetch } from "../lib/http.ts";
import { categoryOf, roleTypeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";
import type { RoleType, WorkMode } from "@internradar/db";

const NAME = "intern.lk";
const SEARCHES: Record<string, unknown>[] = [
  { internships_only: true }, // the 20 newest internships, any field
  ...["devops", "cloud", "security", "cyber", "soc", "network", "system administrator", "sre", "linux", "infrastructure", "it support", "it intern"].map(
    (q) => ({ q }),
  ),
];

type SearchItem = {
  id: string;
  slug: string;
  title: string;
  company: { name: string; sourced?: boolean };
  category: string; // intern.lk's own field, e.g. "IT – Software"
  employment_type: string; // internship | industrial_training | trainee | graduate_trainee | full_time | …
  work_mode: string; // onsite | hybrid | remote
  location: string;
  closes_on: string | null; // yyyy-mm-dd
  published_at: string | null; // ISO timestamp
  skills: string[];
  apply_mode: string;
};

/** Only stable fields are kept: days_left and applicants change daily. */
const stableFields = (j: SearchItem) => ({
  id: j.id,
  slug: j.slug,
  title: j.title,
  company: { name: j.company?.name, sourced: j.company?.sourced },
  category: j.category,
  employment_type: j.employment_type,
  work_mode: j.work_mode,
  location: j.location,
  closes_on: j.closes_on,
  published_at: j.published_at,
  skills: j.skills,
  apply_mode: j.apply_mode,
});

const jobUrl = (slug: string) => `https://intern.lk/jobs/${slug}`;

export const internlk: SourceAdapter = {
  name: NAME,

  async *fetch() {
    const seen = new Set<string>();
    for (const search of SEARCHES) {
      const body = JSON.stringify({ ...search, sort: "newest", page: 1 });
      const res = JSON.parse(
        await politeFetch("https://intern.lk/api/search/jobs", { method: "POST", headers: { "content-type": "application/json" }, body, source: NAME }),
      ) as { items?: SearchItem[]; error?: { code: string } };
      if (res.error) throw new Error(`intern.lk search ${body} → ${res.error.code}`);
      for (const item of res.items ?? []) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        yield { rawId: item.id, url: jobUrl(item.slug), payload: stableFields(item) };
      }
    }
  },

  parse: parseInternLk,
};

export function parseInternLk(item: RawItem): NormalizedJob | null {
  const j = item.payload as ReturnType<typeof stableFields>;
  if (!j?.title) return null;
  return {
    title: j.title.replace(/\s+/g, " ").trim(),
    company: (j.company?.name ?? "").trim(),
    category: categoryOf(j.title, `${j.category} ${(j.skills ?? []).join(" ")}`),
    roleType: internLkRoleType(j.title, j.employment_type),
    location: j.location ?? "",
    workMode: WORK_MODES[j.work_mode] ?? "Unknown",
    postedDate: j.published_at?.slice(0, 10) ?? null,
    closingDate: j.closes_on ?? null,
    skills: j.skills ?? [],
    source: NAME,
    applyUrl: jobUrl(j.slug),
    sourceUrl: jobUrl(j.slug),
    rawId: j.id,
  };
}

const WORK_MODES: Record<string, WorkMode> = { onsite: "OnSite", hybrid: "Hybrid", remote: "Remote" };

/** Title rules first; if the title says nothing, trust intern.lk's employment_type. */
export function internLkRoleType(title: string, employmentType: string): RoleType {
  const fromTitle = roleTypeOf(title);
  if (fromTitle !== "Excluded") return fromTitle;
  if (employmentType === "internship" || employmentType === "industrial_training") return "Intern";
  if (employmentType === "trainee" || employmentType === "management_trainee") return "Trainee";
  return "Excluded"; // full_time, graduate_trainee (graduate roles are out of scope), …
}
