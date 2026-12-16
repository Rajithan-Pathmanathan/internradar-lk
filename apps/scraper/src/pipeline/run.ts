// Entry point: pnpm scrape [--source "Sysco LABS"] [--reparse] [--rebuild]
// For each enabled source that has an adapter:
//   1. log a ScrapeRun   2. fetch → upsert raw_listings (new / changed / unchanged by content hash)
//   3. parse + classify pending raw listings → upsert jobs + job_sources (or drop if out of scope)
//   4. close the ScrapeRun
// After all sources: mark jobs open/closed (closing date passed, or gone from the latest successful run).
// --reparse: skip 1, 2 and 4 — mark every stored raw listing pending and redo step 3. No network.
// --rebuild (pnpm dedupe:rebuild): delete every job the owner does not track, then --reparse all sources.
// One failing source never stops the others.
import { parseArgs } from "node:util";
import { prisma, type Prisma, type Source } from "@internradar/db";
import { colomboDate, pruneCache, sha256 } from "../lib/cache.ts";
import { adapters } from "../sources/index.ts";
import { classify } from "./classify.ts";
import { findMatch, fingerprint, isOpen, mergeJob, type JobFields } from "./dedupe.ts";
import type { NormalizedJob, SourceAdapter } from "../sources/types.ts";

const { values: args } = parseArgs({ options: { source: { type: "string" }, reparse: { type: "boolean" }, rebuild: { type: "boolean" } } });
// (declared before the top-level loop runs) Active jobs for fuzzy matching, reloaded per source and kept current while parsing.
const CANDIDATE = { id: true, company: true, title: true, closingDate: true } as const;
type Candidate = { id: number; company: string; title: string; closingDate: Date | null };
let active: Candidate[] = [];
if (args.rebuild && args.source) throw new Error("--rebuild works on all sources; drop --source");

const sources = await prisma.source.findMany({
  where: { enabled: true, ...(args.source ? { name: args.source } : {}) },
  orderBy: { id: "asc" },
});
if (args.source && sources.length === 0) console.error(`No enabled source named "${args.source}" (run pnpm db:seed?)`);
if (args.rebuild) {
  const { count } = await prisma.job.deleteMany({ where: { tracking: { is: null } } }); // job_sources cascade
  console.log(JSON.stringify({ event: "rebuild", deletedJobs: count }));
}

if (!args.reparse && !args.rebuild) {
  const pruned = await pruneCache(30);
  if (pruned.length) console.log(JSON.stringify({ event: "cache-pruned", folders: pruned }));
}

let failedSources = 0;
for (const source of sources) {
  const adapter = adapters.find((a) => a.name === source.name);
  if (!adapter) {
    if (args.source) console.error(`No adapter written yet for "${source.name}"`);
    continue;
  }
  if (args.reparse || args.rebuild) await reparseSource(source, adapter);
  else if (!(await runSource(source, adapter))) failedSources++;
}
await updateOpenClosed();
await prisma.$disconnect();
// Non-zero exit when a source failed, so cron.log / docker show it. Other sources still ran.
if (failedSources) process.exitCode = 1;

async function runSource(source: Source, adapter: SourceAdapter) {
  const run = await prisma.scrapeRun.create({ data: { sourceId: source.id } });
  const counts = { itemsFound: 0, itemsNew: 0, itemsChanged: 0 };
  try {
    for await (const item of adapter.fetch()) {
      counts.itemsFound++;
      const outcome = await storeRaw(source.id, item.rawId, item.url, item.payload);
      if (outcome === "new") counts.itemsNew++;
      if (outcome === "changed") counts.itemsChanged++;
    }
    const parsed = await parsePending(source.id, adapter);
    await prisma.scrapeRun.update({ where: { id: run.id }, data: { ...counts, status: "Success", finishedAt: new Date() } });
    console.log(JSON.stringify({ event: "run", source: source.name, status: "Success", ...counts, ...parsed }));
    return true;
  } catch (err) {
    const error = err instanceof Error ? err.stack ?? err.message : String(err);
    await prisma.scrapeRun.update({ where: { id: run.id }, data: { ...counts, status: "Failed", error, finishedAt: new Date() } });
    console.error(JSON.stringify({ event: "run", source: source.name, status: "Failed", ...counts, error }));
    return false;
  }
}

async function reparseSource(source: Source, adapter: SourceAdapter) {
  await prisma.rawListing.updateMany({ where: { sourceId: source.id }, data: { parsedAt: null } });
  const parsed = await parsePending(source.id, adapter);
  console.log(JSON.stringify({ event: "reparse", source: source.name, ...parsed }));
}

/** Insert or update one raw listing; tells whether it was new, changed or unchanged. */
async function storeRaw(sourceId: number, rawId: string, url: string, payload: unknown) {
  const contentHash = sha256(JSON.stringify(payload));
  const now = new Date();
  const where = { sourceId_rawId: { sourceId, rawId } };
  const existing = await prisma.rawListing.findUnique({ where, select: { id: true, contentHash: true } });

  if (!existing) {
    await prisma.rawListing.create({ data: { sourceId, rawId, url, payload: payload as Prisma.InputJsonValue, contentHash } });
    return "new";
  }
  if (existing.contentHash !== contentHash) {
    await prisma.rawListing.update({
      where,
      data: { url, payload: payload as Prisma.InputJsonValue, contentHash, lastSeenAt: now, parsedAt: null },
    });
    await prisma.jobSource.updateMany({ where: { rawListingId: existing.id }, data: { lastSeenAt: now } });
    return "changed";
  }
  await prisma.rawListing.update({ where, data: { lastSeenAt: now } });
  await prisma.jobSource.updateMany({ where: { rawListingId: existing.id }, data: { lastSeenAt: now } });
  return "unchanged";
}

/** Turn every not-yet-parsed raw listing of this source into a Job (+ JobSource link), or drop it. */
async function parsePending(sourceId: number, adapter: SourceAdapter) {
  const pending = await prisma.rawListing.findMany({ where: { sourceId, parsedAt: null } });
  const isCompanyPage = (await prisma.source.findUniqueOrThrow({ where: { id: sourceId } })).kind === "COMPANY";
  active = await prisma.job.findMany({ where: { isActive: true }, select: CANDIDATE });
  let parsed = 0;
  const dropped = { remote: 0, location: 0, domain: 0 };
  for (const raw of pending) {
    try {
      const parsedJob = adapter.parse({ rawId: raw.rawId, url: raw.url, payload: raw.payload });
      const verdict = parsedJob ? classify(parsedJob) : null;
      if (verdict && !verdict.dropReason) await saveJob(sourceId, raw, verdict.job, isCompanyPage);
      else {
        if (verdict?.dropReason) dropped[verdict.dropReason]++;
        await unlinkRaw(raw.id); // was it in scope before? remove its Job link now
      }
      await prisma.rawListing.update({ where: { id: raw.id }, data: { parsedAt: new Date() } });
      parsed++;
    } catch (err) {
      // Leave parsedAt null so it is retried next run; one bad posting must not stop the rest.
      console.error(JSON.stringify({ event: "parse-error", rawListingId: raw.id, error: String(err) }));
    }
  }
  return { parsed, kept: parsed - dropped.remote - dropped.location - dropped.domain, dropped };
}

/** Remove this raw listing's job link, and the job itself if no other source still lists it. */
async function unlinkRaw(rawListingId: number) {
  const link = await prisma.jobSource.findUnique({ where: { rawListingId }, select: { jobId: true } });
  if (!link) return;
  await prisma.jobSource.delete({ where: { rawListingId } });
  await deleteIfOrphan(link.jobId);
}

/** A job no source lists any more is removed — unless the owner already tracks it (Saved/Applied…). */
async function deleteIfOrphan(jobId: number) {
  const { count } = await prisma.job.deleteMany({ where: { id: jobId, sources: { none: {} }, tracking: { is: null } } });
  if (count) active = active.filter((c) => c.id !== jobId);
}

// function declarations (hoisted): the top-level loop above calls into these before this line runs
function day(d: Date | null) {
  return d ? d.toISOString().slice(0, 10) : null;
}
function asKey(c: Candidate) {
  return { ...c, closingDate: day(c.closingDate) };
}
function toDb(f: JobFields) {
  return { ...f, postedDate: f.postedDate ? new Date(f.postedDate) : null, closingDate: f.closingDate ? new Date(f.closingDate) : null };
}
type RawSeen = { id: number; firstSeenAt: Date; lastSeenAt: Date };

/** Put one in-scope posting into jobs: same fingerprint or a fuzzy match → merge, else a new job. */
async function saveJob(sourceId: number, raw: RawSeen, job: NormalizedJob, isCompanyPage: boolean) {
  const fp = fingerprint(job);
  const fields: JobFields = {
    title: job.title, company: job.company, category: job.category, roleType: job.roleType, location: job.location,
    workMode: job.workMode, postedDate: job.postedDate, closingDate: job.closingDate, skills: job.skills, applyUrl: job.applyUrl,
  };
  const target =
    (await prisma.job.findUnique({ where: { fingerprint: fp }, select: { id: true } })) ??
    findMatch({ company: job.company, title: job.title, closingDate: job.closingDate }, active.map(asKey));

  let jobId: number;
  if (!target) {
    const created = await prisma.job.create({
      data: { fingerprint: fp, ...toDb(fields), firstSeenAt: raw.firstSeenAt, lastSeenAt: raw.lastSeenAt },
      select: CANDIDATE,
    });
    active.push(created);
    jobId = created.id;
  } else {
    jobId = target.id;
    const stored = await prisma.job.findUniqueOrThrow({ where: { id: jobId }, include: { sources: { select: { rawListingId: true } } } });
    // Only this raw listing feeds the job (e.g. a re-parse): its new values replace the old ones.
    const soleSource = stored.sources.every((s) => s.rawListingId === raw.id);
    const merged = soleSource
      ? fields
      : mergeJob({ ...stored, postedDate: day(stored.postedDate), closingDate: day(stored.closingDate) }, fields, isCompanyPage);
    const newFp = fingerprint(merged);
    const fpFree = newFp === stored.fingerprint || !(await prisma.job.findUnique({ where: { fingerprint: newFp }, select: { id: true } }));
    const updated = await prisma.job.update({
      where: { id: jobId },
      data: {
        ...toDb(merged),
        ...(fpFree ? { fingerprint: newFp } : {}),
        firstSeenAt: raw.firstSeenAt < stored.firstSeenAt ? raw.firstSeenAt : stored.firstSeenAt,
        lastSeenAt: raw.lastSeenAt > stored.lastSeenAt ? raw.lastSeenAt : stored.lastSeenAt,
      },
      select: CANDIDATE,
    });
    active = [...active.filter((c) => c.id !== jobId), updated];
  }

  const link = { jobId, sourceId, sourceUrl: job.sourceUrl, applyUrl: job.applyUrl, lastSeenAt: raw.lastSeenAt };
  const before = await prisma.jobSource.findUnique({ where: { rawListingId: raw.id }, select: { jobId: true } });
  await prisma.jobSource.upsert({
    where: { rawListingId: raw.id },
    create: { rawListingId: raw.id, firstSeenAt: raw.firstSeenAt, ...link },
    update: link,
  });
  if (before && before.jobId !== jobId) await deleteIfOrphan(before.jobId); // moved to another job
}

/** Open = closing date not passed AND still shown by a source's latest successful run. Reopens too. */
async function updateOpenClosed() {
  const runs = await prisma.scrapeRun.groupBy({ by: ["sourceId"], where: { status: "Success" }, _max: { startedAt: true } });
  const latest = new Map(runs.map((r) => [r.sourceId, r._max.startedAt!]));
  const jobs = await prisma.job.findMany({
    select: { id: true, isActive: true, closingDate: true, lastSeenAt: true, sources: { select: { sourceId: true, lastSeenAt: true } } },
  });
  const today = colomboDate();
  const counts = { open: 0, closed: 0, nowClosed: 0, reopened: 0 };
  for (const j of jobs) {
    const open = isOpen(day(j.closingDate), j.sources, latest, today);
    counts[open ? "open" : "closed"]++;
    if (open !== j.isActive) counts[open ? "reopened" : "nowClosed"]++;
    const seen = new Date(Math.max(j.lastSeenAt.getTime(), ...j.sources.map((x) => x.lastSeenAt.getTime())));
    if (open !== j.isActive || seen.getTime() !== j.lastSeenAt.getTime()) {
      await prisma.job.update({ where: { id: j.id }, data: { isActive: open, lastSeenAt: seen } });
    }
  }
  console.log(JSON.stringify({ event: "open-closed", today, ...counts }));
}
