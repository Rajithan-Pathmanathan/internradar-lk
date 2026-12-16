import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@internradar/db";
import { ClosingBadge, Tags } from "@/components/Badges";
import { STATUS } from "@/lib/labels";

async function Tracked() {
  await connection(); // always read fresh from the DB at request time
  const rows = await prisma.userTracking.findMany({ include: { job: true }, orderBy: { updatedAt: "desc" } });
  if (rows.length === 0) return <p className="text-sm text-zinc-500">Nothing tracked yet. Open a job and set a status.</p>;
  return (
    <div className="space-y-6">
      {Object.entries(STATUS).map(([status, label]) => {
        const group = rows.filter((r) => r.status === status);
        if (group.length === 0) return null;
        return (
          <section key={status}>
            <h2 className="mb-2 font-medium">{label} <span className="text-zinc-400">({group.length})</span></h2>
            <ul className="divide-y divide-zinc-100 rounded border border-zinc-200 bg-white">
              {group.map(({ job, notes, appliedAt }) => (
                <li key={job.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                  <Link href={`/jobs/${job.id}`} className="font-medium hover:underline">{job.title}</Link>
                  <span className="text-zinc-600">{job.company}</span>
                  <Tags job={job} />
                  <ClosingBadge {...job} />
                  {appliedAt && <span className="text-xs text-zinc-500">applied {appliedAt.toISOString().slice(0, 10)}</span>}
                  {notes && <span className="w-full truncate text-xs text-zinc-500">{notes}</span>}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export default function TrackedPage() {
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Tracked applications</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <Tracked />
      </Suspense>
    </>
  );
}
