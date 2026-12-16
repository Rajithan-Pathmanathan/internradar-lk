import { Suspense } from "react";
import { JobsView } from "@/components/JobsView";

export default function InternsPage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Internships</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <JobsView searchParams={searchParams} role="Intern" />
      </Suspense>
    </>
  );
}
