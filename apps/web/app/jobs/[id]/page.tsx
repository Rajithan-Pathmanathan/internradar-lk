import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { prisma } from "@internradar/db";
import { saveTracking } from "@/app/actions";
import { ClosingBadge, StatusBadge, Tags } from "@/components/Badges";
import { ROLE, STATUS } from "@/lib/labels";

const fmt = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "—");

async function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const job = await prisma.job.findUnique({
    where: { id },
    include: { tracking: true, sources: { include: { source: { select: { name: true, kind: true } } }, orderBy: { firstSeenAt: "asc" } } },
  });
  if (!job) notFound();
  const save = saveTracking.bind(null, job.id);

  return (
    <div className="grid gap-6 md:grid-cols-[2fr_1fr]">
      <section className="space-y-4 rounded border border-zinc-200 bg-white p-4">
        <div>
          <h1 className="text-xl font-semibold">{job.title}</h1>
          <p className="text-zinc-600">{job.company} · {job.location || "location not given"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge job={job} /> <Tags job={job} /> <ClosingBadge {...job} />
        </div>
        <dl className="grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
          <dt className="text-zinc-500">Role type</dt><dd>{ROLE[job.roleType]}</dd>
          <dt className="text-zinc-500">Posted</dt><dd>{fmt(job.postedDate)}</dd>
          <dt className="text-zinc-500">Closes</dt><dd>{fmt(job.closingDate)}</dd>
          <dt className="text-zinc-500">First seen</dt><dd>{fmt(job.firstSeenAt)}</dd>
          <dt className="text-zinc-500">Last seen</dt><dd>{fmt(job.lastSeenAt)}</dd>
          <dt className="text-zinc-500">Skills</dt><dd>{job.skills.join(", ") || "—"}</dd>
        </dl>
        <a href={job.applyUrl} target="_blank" rel="noopener noreferrer" className="inline-block rounded bg-zinc-900 px-3 py-1.5 text-sm text-white">
          Apply ↗
        </a>
        <div>
          <h2 className="mb-1 text-sm font-medium">Seen on</h2>
          <ul className="space-y-1 text-sm">
            {job.sources.map((s) => (
              <li key={s.id}>
                <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-sky-700 hover:underline">{s.source.name}</a>
                <span className="text-zinc-400"> · {s.source.kind === "COMPANY" ? "company page" : "job portal"} · last seen {fmt(s.lastSeenAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <form action={save} className="space-y-3 self-start rounded border border-zinc-200 bg-white p-4">
        <h2 className="font-medium">My tracking</h2>
        <select name="status" defaultValue={job.tracking?.status ?? ""} className="w-full rounded border border-zinc-300 px-2 py-1 text-sm">
          <option value="">Not tracked (New)</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <textarea name="notes" defaultValue={job.tracking?.notes ?? ""} rows={5} placeholder="Notes (contact, interview date …)"
          className="w-full rounded border border-zinc-300 px-2 py-1 text-sm" />
        <button className="rounded bg-zinc-900 px-3 py-1.5 text-sm text-white">Save</button>
        {job.tracking?.appliedAt && <p className="text-xs text-zinc-500">Applied on {fmt(job.tracking.appliedAt)}</p>}
      </form>
    </div>
  );
}

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <JobDetail params={params} />
    </Suspense>
  );
}
