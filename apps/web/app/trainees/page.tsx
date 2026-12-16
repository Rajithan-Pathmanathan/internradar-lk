import { Suspense } from "react";
import { JobsView } from "@/components/JobsView";

export default function TraineesPage({ searchParams }: PageProps<"/trainees">) {
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Trainee roles</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <JobsView searchParams={searchParams} role="Trainee" />
      </Suspense>
    </>
  );
}
