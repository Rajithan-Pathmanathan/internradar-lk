import type { Category, RoleType, WorkMode } from "@internradar/db";

/** What every source's parse() must output (CLAUDE.md schema; enums use the Prisma names). */
export type NormalizedJob = {
  title: string;
  company: string; // canonical, e.g. "Sysco LABS"
  category: Category; // CloudDevOps shown as "Cloud/DevOps" in the UI
  roleType: RoleType;
  location: string;
  workMode: WorkMode; // OnSite shown as "On-site"
  postedDate: string | null; // yyyy-mm-dd
  closingDate: string | null; // yyyy-mm-dd
  skills: string[];
  source: string;
  applyUrl: string;
  sourceUrl: string;
  rawId: string;
  /** Pipeline only (not stored): text the classifier reads for skills. */
  description?: string;
};

/** One posting exactly as the site gave it (payload must hold only stable fields: it is hashed). */
export type RawItem = { rawId: string; url: string; payload: unknown };

export type SourceAdapter = {
  name: string; // must equal sources.name in the DB
  fetch(): AsyncIterable<RawItem>; // network: uses politeFetch only
  parse(item: RawItem): NormalizedJob | null; // pure: no network, no DB → testable with fixtures
};
