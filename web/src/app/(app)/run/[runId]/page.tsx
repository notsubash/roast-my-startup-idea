import { Suspense } from "react";

import { RunSheet } from "@/features/run/run-sheet";
import { EditorialContainer } from "@/components/app-shell";
import { Skeleton } from "@/ui/skeleton";

type RunPageProps = {
  params: Promise<{ runId: string }>;
};

function RunSheetFallback() {
  return (
    <EditorialContainer className="py-6 md:py-8">
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-10 w-full max-w-xl" />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-28" />
        </div>
        <Skeleton className="h-28 w-full" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    </EditorialContainer>
  );
}

export default async function RunPage({ params }: RunPageProps) {
  const { runId } = await params;

  return (
    <Suspense fallback={<RunSheetFallback />}>
      <RunSheet runId={runId} />
    </Suspense>
  );
}
