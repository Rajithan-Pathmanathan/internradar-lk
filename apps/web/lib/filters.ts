// The ONE filter used by the pages and the CSV/JSON exports, built from URL search params.
import { prisma, type Category, type Prisma, type RoleType, type TrackStatus, type WorkMode } from "@internradar/db";
import { CATEGORY, ROLE, STATUS, WORK_MODE } from "./labels";

export type Params = Record<string, string | string[] | undefined>;

/** Today in Sri Lanka as a UTC-midnight Date, matching how closingDate (a DATE column) comes back. */
export function today(): Date {
  return new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }));
}
export const daysLeft = (closing: Date | null) => (closing ? Math.round((closing.getTime() - today().getTime()) / 86_400_000) : null);

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
/** Accept only real enum values from the URL (anything else is ignored). */
const pick = <T extends string>(map: Record<T, string>, v: string | undefined) => (v && v in map ? (v as T) : undefined);

export function readFilters(p: Params) {
  return {
    role: pick<RoleType>(ROLE, one(p.role)) ?? "Intern",
    q: one(p.q),
    category: pick<Category>(CATEGORY, one(p.category)),
    workMode: pick<WorkMode>(WORK_MODE, one(p.workMode)),
    company: one(p.company),
    status: one(p.status) === "New" ? ("New" as const) : pick<TrackStatus>(STATUS, one(p.status)),
    closing7d: one(p.closing) === "7d",
    showExcluded: one(p.showExcluded) === "1",
    showClosed: one(p.showClosed) === "1",
  };
}
export type Filters = ReturnType<typeof readFilters>;

export function whereOf(f: Filters): Prisma.JobWhereInput {
  const t = today();
  return {
    roleType: f.showExcluded ? { in: [f.role, "Excluded"] } : f.role,
    ...(f.showClosed ? {} : { isActive: true }),
    ...(f.q ? { OR: [{ title: { contains: f.q, mode: "insensitive" } }, { company: { contains: f.q, mode: "insensitive" } }] } : {}),
    ...(f.category ? { category: f.category } : {}),
    ...(f.workMode ? { workMode: f.workMode } : {}),
    ...(f.company ? { company: { contains: f.company, mode: "insensitive" } } : {}),
    ...(f.status === "New" ? { tracking: { is: null } } : f.status ? { tracking: { is: { status: f.status } } } : {}),
    ...(f.closing7d ? { closingDate: { gte: t, lte: new Date(t.getTime() + 7 * 86_400_000) } } : {}),
  };
}

export function findJobs(f: Filters) {
  return prisma.job.findMany({
    where: whereOf(f),
    orderBy: [{ closingDate: { sort: "asc", nulls: "last" } }, { firstSeenAt: "desc" }],
    include: { tracking: true, sources: { include: { source: { select: { name: true } } } } },
  });
}
export type JobRow = Awaited<ReturnType<typeof findJobs>>[number];

/** Current filters as a query string (for export links), without empty values. */
export function queryOf(p: Params, extra: Record<string, string> = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...p, ...extra })) if (one(v)) q.set(k, one(v)!);
  return q.toString();
}
