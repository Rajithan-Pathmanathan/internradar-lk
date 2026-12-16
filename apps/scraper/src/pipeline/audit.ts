// pnpm audit:dropped — list Intern/Trainee postings the classifier drops, with the reason. Read-only, no network.
// Use it after changing classify.ts rules to spot good internships that get filtered out.
import { prisma } from "@internradar/db";
import { adapters } from "../sources/index.ts";
import { classify } from "./classify.ts";

const raws = await prisma.rawListing.findMany({ include: { source: true } });
const rows: string[] = [];
for (const raw of raws) {
  const adapter = adapters.find((a) => a.name === raw.source.name);
  const job = adapter?.parse({ rawId: raw.rawId, url: raw.url, payload: raw.payload });
  if (!job || job.roleType === "Excluded") continue;
  const { dropReason } = classify(job);
  if (dropReason) rows.push(`${dropReason.padEnd(8)} | ${job.roleType.padEnd(7)} | ${job.title.slice(0, 60).padEnd(60)} | ${job.location.slice(0, 30)} | ${raw.source.name}`);
}
console.log(rows.sort().join("\n"));
console.log(`${rows.length} intern/trainee postings dropped`);
await prisma.$disconnect();
