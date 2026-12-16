// Entry point: pnpm scrape [--source "Sysco LABS"] [--reparse]
// For each enabled source that has an adapter:
//   1. log a ScrapeRun   2. fetch → upsert raw_listings (new / changed / unchanged by content hash)
//   3. parse + classify pending raw listings → upsert jobs + job_sources (or drop if out of scope)
//   4. close the ScrapeRun
// --reparse: skip 1, 2 and 4 — mark every stored raw listing pending and redo step 3. No network.
// One failing source never stops the others.
import { parseArgs } from "node:util";
import { prisma, type Prisma, type Source } from "@internradar/db";
import { sha256 } from "../lib/cache.ts";
import { adapters } from "../sources/index.ts";
import { classify } from "./classify.ts";
import type { NormalizedJob, SourceAdapter } from "../sources/types.ts";

const { values: args } = parseArgs({ options: { source: { type: "string" }, reparse: { type: "boolean" } } });

const sources = await prisma.source.findMany({
  where: { enabled: true, ...(args.source ? { name: args.source } : {}) },
  orderBy: { id: "asc" },
});
if (args.source && sources.length === 0) console.error(`No enabled source named "${args.source}" (run pnpm db:seed?)`);

for (const source of sources) {
  const adapter = adapters.find((a) => a.name === source.name);
  if (!adapter) {
    if (args.source) console.error(`No adapter written yet for "${source.name}"`);
    continue;
  }
  if (args.reparse) await reparseSource(source, adapter);
  else await runSource(source, adapter);
}
await prisma.$disconnect();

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
  } catch (err) {
    const error = err instanceof Error ? err.stack ?? err.message : String(err);
    await prisma.scrapeRun.update({ where: { id: run.id }, data: { ...counts, status: "Failed", error, finishedAt: new Date() } });
    console.error(JSON.stringify({ event: "run", source: source.name, status: "Failed", ...counts, error }));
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
    return "changed";
  }
  await prisma.rawListing.update({ where, data: { lastSeenAt: now } });
  await prisma.jobSource.updateMany({ where: { rawListingId: existing.id }, data: { lastSeenAt: now } });
  return "unchanged";
}

/** Turn every not-yet-parsed raw listing of this source into a Job (+ JobSource link), or drop it. */
async function parsePending(sourceId: number, adapter: SourceAdapter) {
  const pending = await prisma.rawListing.findMany({ where: { sourceId, parsedAt: null } });
  let parsed = 0;
  const dropped = { remote: 0, location: 0, domain: 0 };
  for (const raw of pending) {
    try {
      const parsedJob = adapter.parse({ rawId: raw.rawId, url: raw.url, payload: raw.payload });
      const verdict = parsedJob ? classify(parsedJob) : null;
      if (verdict && !verdict.dropReason) await saveJob(sourceId, raw.id, verdict.job);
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
  await prisma.job.deleteMany({ where: { id: jobId, sources: { none: {} }, tracking: { is: null } } });
}

async function saveJob(sourceId: number, rawListingId: number, job: NormalizedJob) {
  // ponytail: exact-match fingerprint only. Phase 5 adds normalization + fuzzy (>= 0.85) merging.
  const fingerprint = [job.company, job.title, job.closingDate ?? "none"].map((s) => s.toLowerCase().trim()).join("|");
  const now = new Date();
  const data = {
    title: job.title,
    company: job.company,
    category: job.category,
    roleType: job.roleType,
    location: job.location,
    workMode: job.workMode,
    postedDate: job.postedDate ? new Date(job.postedDate) : null,
    closingDate: job.closingDate ? new Date(job.closingDate) : null,
    skills: job.skills,
    applyUrl: job.applyUrl,
  };
  const saved = await prisma.job.upsert({
    where: { fingerprint },
    create: { fingerprint, ...data },
    update: { ...data, lastSeenAt: now, isActive: true },
  });
  const link = { jobId: saved.id, sourceId, sourceUrl: job.sourceUrl, applyUrl: job.applyUrl, lastSeenAt: now };
  const before = await prisma.jobSource.findUnique({ where: { rawListingId }, select: { jobId: true } });
  await prisma.jobSource.upsert({ where: { rawListingId }, create: { rawListingId, ...link }, update: link });
  if (before && before.jobId !== saved.id) await deleteIfOrphan(before.jobId); // fingerprint changed on re-parse
}
