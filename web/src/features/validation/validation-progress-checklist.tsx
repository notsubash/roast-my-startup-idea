"use client";

import type { ValidationOverview } from "@/lib/api/workspaces";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { ErrorState } from "@/ui/error-state";
import { Skeleton } from "@/ui/skeleton";

export function ValidationProgressChecklist({
  overview,
  isLoading,
  isError,
  onRetry,
}: {
  overview: ValidationOverview | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  if (isLoading) {
    return (
      <section aria-labelledby="checklist-heading" aria-busy="true">
        <h2 id="checklist-heading" className="font-sans text-section font-semibold text-ink">
          Validation progress
        </h2>
        <Skeleton className="mt-3 h-32 w-full" />
      </section>
    );
  }

  if (isError) {
    return (
      <section aria-labelledby="checklist-heading">
        <h2 id="checklist-heading" className="font-sans text-section font-semibold text-ink">
          Validation progress
        </h2>
        <ErrorState
          className="mt-3"
          title="Could not load validation progress"
          description="Check your connection and try again."
          action={
            <Button type="button" variant="outline" onClick={onRetry}>
              Retry
            </Button>
          }
        />
      </section>
    );
  }

  if (!overview) return null;

  return (
    <section aria-labelledby="checklist-heading">
      <h2 id="checklist-heading" className="font-sans text-section font-semibold text-ink">
        Validation progress
      </h2>
      <Card className="mt-3 space-y-4 p-5">
        <div className="flex flex-wrap gap-2">
          {overview.checklist.items.map((item) => (
            <Badge
              key={item.stage}
              id={`stage-${item.stage}`}
              variant={item.completed ? "pass" : "default"}
              title={item.label}
              className="scroll-mt-24"
            >
              {item.completed ? "✓" : "○"} {item.label}
            </Badge>
          ))}
        </div>
      </Card>
    </section>
  );
}
