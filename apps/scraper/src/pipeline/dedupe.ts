// Phase 5: one Job per real opening. Pure functions (no DB) → test/dedupe.test.ts. run.ts does the I/O.
import type { NormalizedJob } from "../sources/types.ts";

// ── Companies ────────────────────────────────────────────────────────────────────────────────────
/** Legal/generic words dropped from the END of a company name, repeatedly. */
const COMPANY_SUFFIX = /\s+(pvt|pte|private|ltd|limited|plc|llc|inc|co|company|sri lanka|lanka|lk|technologies|technology|global solutions|solutions|global services|holdings|group|international)$/;
/** Normalized name → canonical normalized name (add pairs as they show up in the data). */
const COMPANY_ALIAS: Record<string, string> = {
  "choreo labs": "wso2",
  "choreo": "wso2",
  "dialog axiata": "dialog",
  "hcltech": "hcl",
  "millennium it esp": "millenniumit esp",
  "london stock exchange": "lseg",
};
/** Names that hide the real employer: never fuzzy-merge on them. */
const UNKNOWN_COMPANY = new Set(["", "confidential", "private", "a leading company"]);

export function normalizeCompany(name: string): string {
  let s = name.toLowerCase().replace(/&/g, " and ").replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  for (let prev = ""; prev !== s; ) [prev, s] = [s, s.replace(COMPANY_SUFFIX, "").trim()];
  return COMPANY_ALIAS[s] ?? s;
}

/** Equal after normalizing, or one is a word-prefix of the other ("x venture" ~ "x venture global"). */
export function sameCompany(a: string, b: string): boolean {
  const [x, y] = [normalizeCompany(a), normalizeCompany(b)];
  if (UNKNOWN_COMPANY.has(x) || UNKNOWN_COMPANY.has(y)) return false;
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
}

// ── Titles ───────────────────────────────────────────────────────────────────────────────────────
const TITLE_NOISE = /\b(urgent|urgently|vacancy|vacancies|hiring|we are hiring|opportunity|20\d\d|colombo|head office|ho)\b/g;

/** Lowercase, drop "| Wattala"-style tails and "(1)" counters, unify intern words, sort the words. */
export function normalizeTitle(title: string): string {
  const words = title
    .toLowerCase()
    .replace(/\s\|.*$/, "") // XpressJobs: "Intern - Finance | Rajagiriya"
    .replace(/\(\s*\d+\s*\)/g, " ") // "IT Trainee - Cyber Security (1)"
    .replace(/\binternships?\b|\binterns\b/g, "intern")
    .replace(/\btrainees\b/g, "trainee")
    .replace(TITLE_NOISE, " ")
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  // Word order does not matter: "DevOps Intern" = "Intern - DevOps"
  return [...new Set(words)].sort().join(" ");
}

/** Dice coefficient on character bigrams: 1 = identical, 0 = nothing shared. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const grams = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) grams.set(a.slice(i, i + 2), (grams.get(a.slice(i, i + 2)) ?? 0) + 1);
  let shared = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2);
    const n = grams.get(g) ?? 0;
    if (n > 0) {
      shared++;
      grams.set(g, n - 1);
    }
  }
  return (2 * shared) / (a.length - 1 + b.length - 1);
}

// ── Matching ─────────────────────────────────────────────────────────────────────────────────────
export const MIN_SIMILARITY = 0.85;
/** Two known closing dates further apart than this are different rounds of hiring. */
const MAX_CLOSING_GAP_DAYS = 7;

type Key = { company: string; title: string; closingDate: string | null };

export function fingerprint(job: Key): string {
  return `${normalizeCompany(job.company)}|${normalizeTitle(job.title)}|${job.closingDate ?? "none"}`;
}

const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** How alike two postings are (0 = never merge). A missing closing date on either side is fine. */
export function matchScore(a: Key, b: Key): number {
  if (!sameCompany(a.company, b.company)) return 0;
  if (a.closingDate && b.closingDate && days(a.closingDate, b.closingDate) > MAX_CLOSING_GAP_DAYS) return 0;
  const s = similarity(normalizeTitle(a.title), normalizeTitle(b.title));
  return s >= MIN_SIMILARITY ? s : 0;
}

/** Best fuzzy match among candidate jobs (normally: all active jobs), or null. */
export function findMatch<T extends Key>(job: Key, candidates: T[]): T | null {
  let best: T | null = null;
  let bestScore = 0;
  for (const c of candidates) {
    const s = matchScore(job, c);
    if (s > bestScore) [best, bestScore] = [c, s];
  }
  return best;
}

// ── Merging ──────────────────────────────────────────────────────────────────────────────────────
export type JobFields = Pick<
  NormalizedJob,
  "title" | "company" | "category" | "roleType" | "location" | "workMode" | "postedDate" | "closingDate" | "skills" | "applyUrl"
>;
const ROLE_RANK = { Intern: 2, Trainee: 1, Excluded: 0 } as const;
const earliest = (a: string | null, b: string | null) => (a && b ? (a < b ? a : b) : (a ?? b));

/**
 * Combine a job already stored with another source's view of it.
 * A company career page wins title, company name and apply link; otherwise first-seen values stay
 * and only empty fields get filled.
 */
// ponytail: fields only ever fill in, so a value a portal later corrects sticks; `pnpm dedupe:rebuild` resets.
export function mergeJob(existing: JobFields, incoming: JobFields, incomingIsCompanyPage: boolean): JobFields {
  const skills = [...new Map([...existing.skills, ...incoming.skills].map((s) => [s.toLowerCase(), s])).values()];
  return {
    title: incomingIsCompanyPage ? incoming.title : existing.title,
    company: incomingIsCompanyPage ? incoming.company : existing.company,
    applyUrl: incomingIsCompanyPage ? incoming.applyUrl : existing.applyUrl,
    category: existing.category,
    roleType: ROLE_RANK[incoming.roleType] > ROLE_RANK[existing.roleType] ? incoming.roleType : existing.roleType,
    location: existing.location || incoming.location,
    workMode: existing.workMode === "Unknown" ? incoming.workMode : existing.workMode,
    postedDate: earliest(existing.postedDate, incoming.postedDate),
    closingDate: existing.closingDate ?? incoming.closingDate,
    skills,
  };
}

// ── Open / closed ────────────────────────────────────────────────────────────────────────────────
type Seen = { sourceId: number; lastSeenAt: Date };

/**
 * A job is open while its closing date has not passed AND at least one source still showed it in
 * that source's latest SUCCESSFUL run. A failed run never closes anything; a source with no
 * successful run yet cannot vouch either way, so its links count as seen.
 */
export function isOpen(closingDate: string | null, links: Seen[], latestSuccess: Map<number, Date>, today: string): boolean {
  if (closingDate && closingDate < today) return false;
  return links.some((l) => {
    const ok = latestSuccess.get(l.sourceId);
    return !ok || l.lastSeenAt >= ok;
  });
}
