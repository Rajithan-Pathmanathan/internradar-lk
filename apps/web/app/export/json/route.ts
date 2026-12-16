// GET /export/json?<same params as the page> → the same rows as JSON.
import { findJobs, readFilters } from "@/lib/filters";

export async function GET(request: Request) {
  const jobs = await findJobs(readFilters(Object.fromEntries(new URL(request.url).searchParams)));
  return Response.json(jobs, { headers: { "Content-Disposition": 'attachment; filename="internradar-jobs.json"' } });
}
