// A filtered job list: filter form (plain GET form → URL params), table, export links.
import Link from "next/link";
import { connection } from "next/server";
import type { RoleType } from "@internradar/db";
import { ClosingBadge, StatusBadge, Tags } from "@/components/Badges";
import { findJobs, queryOf, readFilters, type Params } from "@/lib/filters";
import { CATEGORY, STATUS, WORK_MODE } from "@/lib/labels";

const field = "rounded border border-zinc-300 bg-white px-2 py-1 text-sm";
const fmt = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "—");

export async function JobsView({ searchParams, role }: { searchParams: Promise<Params>; role: RoleType }) {
  await connection(); // request-time: "today" and the DB change between requests
  const params = await searchParams;
  const f = readFilters({ ...params, role });
  const jobs = await findJobs(f);
  const exportQuery = queryOf(params, { role });

  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-center gap-2" method="get">
        <input name="q" defaultValue={f.q} placeholder="Search title or company" className={`${field} w-56`} />
        <select name="category" defaultValue={f.category ?? ""} className={field}>
          <option value="">All categories</option>
          {Object.entries(CATEGORY).filter(([k]) => k !== "Other").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select name="workMode" defaultValue={f.workMode ?? ""} className={field}>
          <option value="">Any work mode</option>
          {Object.entries(WORK_MODE).filter(([k]) => k !== "Remote").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input name="company" defaultValue={f.company} placeholder="Company" className={`${field} w-36`} />
        <select name="status" defaultValue={f.status ?? ""} className={field}>
          <option value="">Any status</option>
          <option value="New">New (untracked)</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="closing" value="7d" defaultChecked={f.closing7d} /> Closing in 7 days</label>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="showExcluded" value="1" defaultChecked={f.showExcluded} /> Show excluded</label>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="showClosed" value="1" defaultChecked={f.showClosed} /> Show closed</label>
        <button className="rounded bg-zinc-900 px-3 py-1 text-sm text-white">Filter</button>
        <a href="?" className="text-sm text-zinc-500 hover:underline">Reset</a>
      </form>

      <div className="flex items-center justify-between text-sm text-zinc-600">
        <span>{jobs.length} jobs</span>
        <span className="space-x-3">
          <a className="hover:underline" href={`/export/csv?${exportQuery}`}>Export CSV</a>
          <a className="hover:underline" href={`/export/json?${exportQuery}`}>Export JSON</a>
        </span>
      </div>

      <div className="overflow-x-auto rounded border border-zinc-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-3 py-2">Job</th>
              <th className="px-3 py-2">Company</th>
              <th className="px-3 py-2">Location</th>
              <th className="px-3 py-2">Tags</th>
              <th className="px-3 py-2">Closes</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id} className="border-b border-zinc-100 align-top last:border-0 hover:bg-zinc-50">
                <td className="px-3 py-2">
                  <Link href={`/jobs/${j.id}`} className="font-medium text-zinc-900 hover:underline">{j.title}</Link>
                  {j.roleType === "Excluded" && <span className="ml-1 text-xs text-zinc-400">(excluded)</span>}
                  <div className="text-xs text-zinc-400">{j.sources.map((s) => s.source.name).filter((n, i, a) => a.indexOf(n) === i).join(", ")}</div>
                </td>
                <td className="px-3 py-2">{j.company}</td>
                <td className="px-3 py-2 text-zinc-600">{j.location || "—"}</td>
                <td className="px-3 py-2"><Tags job={j} /></td>
                <td className="px-3 py-2 whitespace-nowrap">{fmt(j.closingDate)} <ClosingBadge {...j} /></td>
                <td className="px-3 py-2"><StatusBadge job={j} /></td>
              </tr>
            ))}
            {jobs.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-zinc-500">No jobs match these filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
