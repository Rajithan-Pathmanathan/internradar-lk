import type { JobRow } from "@/lib/filters";
import { daysLeft } from "@/lib/filters";
import { CATEGORY, STATUS, WORK_MODE } from "@/lib/labels";

const pill = "inline-block rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap";

export function StatusBadge({ job }: { job: Pick<JobRow, "tracking"> }) {
  return job.tracking ? (
    <span className={`${pill} bg-indigo-100 text-indigo-800`}>{STATUS[job.tracking.status]}</span>
  ) : (
    <span className={`${pill} bg-emerald-100 text-emerald-800`}>New</span>
  );
}

export function ClosingBadge({ closingDate, isActive }: Pick<JobRow, "closingDate" | "isActive">) {
  const left = daysLeft(closingDate);
  if (!isActive) return <span className={`${pill} bg-zinc-200 text-zinc-600`}>Closed</span>;
  if (left !== null && left >= 0 && left <= 7)
    return <span className={`${pill} bg-amber-100 text-amber-800`}>{left === 0 ? "Closes today" : `Closing soon · ${left}d`}</span>;
  return null;
}

export function Tags({ job }: { job: Pick<JobRow, "category" | "workMode"> }) {
  return (
    <span className="flex gap-1">
      <span className={`${pill} bg-sky-100 text-sky-800`}>{CATEGORY[job.category]}</span>
      {job.workMode !== "Unknown" && <span className={`${pill} bg-zinc-100 text-zinc-700`}>{WORK_MODE[job.workMode]}</span>}
    </span>
  );
}
