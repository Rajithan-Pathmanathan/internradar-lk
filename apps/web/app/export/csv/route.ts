// GET /export/csv?<same params as the page> → the same rows as a CSV file.
import { findJobs, readFilters } from "@/lib/filters";
import { CATEGORY, STATUS, WORK_MODE } from "@/lib/labels";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Quote everything. Scraped text is untrusted: a cell that starts (after any spaces/control chars)
  // with = + - @ or a tab/CR could run as a formula in Excel, so prefix it with '
  return `"${(/^[\s\x00-\x1f]*[=+\-@]|^[\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? "";

export async function GET(request: Request) {
  const jobs = await findJobs(readFilters(Object.fromEntries(new URL(request.url).searchParams)));
  const head = ["id", "title", "company", "role", "category", "workMode", "location", "postedDate", "closingDate", "status", "applyUrl", "seenOn"];
  const rows = jobs.map((j) => [
    j.id, j.title, j.company, j.roleType, CATEGORY[j.category], WORK_MODE[j.workMode], j.location, day(j.postedDate),
    day(j.closingDate), j.tracking ? STATUS[j.tracking.status] : "New", j.applyUrl, [...new Set(j.sources.map((s) => s.source.name))].join("; "),
  ]);
  const csv = [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(`﻿${csv}`, { // BOM so Excel reads UTF-8 (en dashes, Sinhala/Tamil names)
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="internradar-jobs.csv"' },
  });
}
