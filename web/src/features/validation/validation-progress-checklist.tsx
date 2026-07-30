"use client";

import Link from "next/link";
import { Check } from "lucide-react";

import type { ValidationOverview, ValidationStage } from "@/lib/api/workspaces";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { ErrorState } from "@/ui/error-state";
import { Skeleton } from "@/ui/skeleton";

type StageAction = {
  href?: string;
  onClick?: () => void;
  label: string;
};

function stageAction(
  workspaceId: string,
  stage: ValidationStage,
  label: string,
  handlers: {
    onLogInterview: () => void;
    onAddEvidence: () => void;
    onStartExperiment: () => void;
  },
): StageAction | null {
  const base = `/workspaces/${workspaceId}/validation`;
  const lower = label.toLowerCase();

  if (stage === "problem_clarity") {
    return { href: `/workspaces/${workspaceId}/worksheet`, label: "Open Pitch" };
  }
  if (stage === "problem_evidence") {
    if (lower.includes("interview")) {
      return { onClick: handlers.onLogInterview, label: "Log interview" };
    }
    return { onClick: handlers.onAddEvidence, label: "Add evidence" };
  }
  if (stage === "solution_evidence") {
    if (lower.includes("run your experiment")) {
      return { href: `${base}/experiments`, label: "Open experiments" };
    }
    if (lower.includes("experiment")) {
      return { onClick: handlers.onStartExperiment, label: "Start experiment" };
    }
    return { onClick: handlers.onAddEvidence, label: "Add evidence" };
  }
  if (stage === "willingness_to_pay" || stage === "channel") {
    return { onClick: handlers.onAddEvidence, label: "Add evidence" };
  }
  if (stage === "competition_moat") {
    return { href: `${base}/evidence`, label: "Open evidence" };
  }
  return { href: base, label: "Continue on Case" };
}

export function ValidationProgressChecklist({
  workspaceId,
  overview,
  isLoading,
  isError,
  onRetry,
  onLogInterview,
  onAddEvidence,
  onStartExperiment,
}: {
  workspaceId: string;
  overview: ValidationOverview | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onLogInterview: () => void;
  onAddEvidence: () => void;
  onStartExperiment: () => void;
}) {
  if (isLoading) {
    return (
      <section aria-labelledby="checklist-heading" aria-busy="true">
        <h2 id="checklist-heading" className="font-sans text-section font-semibold text-ink">
          Validation progress
        </h2>
        <Skeleton className="mt-3 h-40 w-full" />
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

  const nextStage = overview.checklist.next_stage;
  const handlers = { onLogInterview, onAddEvidence, onStartExperiment };

  return (
    <section aria-labelledby="checklist-heading">
      <h2 id="checklist-heading" className="font-sans text-section font-semibold text-ink">
        Validation progress
      </h2>
      <ol className="mt-4 space-y-2">
        {overview.checklist.items.map((item) => {
          const isCurrent = !item.completed && item.stage === nextStage;
          // ponytail: only Current focus gets a CTA — one next proof step, not a button per row
          const action = isCurrent
            ? stageAction(workspaceId, item.stage, item.label, handlers)
            : null;

          return (
            <li
              key={item.stage}
              id={`stage-${item.stage}`}
              className={cn(
                "scroll-mt-24 rounded-ui border px-4 py-3",
                item.completed && "border-rule-soft bg-card",
                isCurrent && "border-cta/35 bg-cta/5",
                !item.completed && !isCurrent && "border-rule-soft bg-paper-2/40",
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border",
                      item.completed
                        ? "border-pass bg-pass text-on-ink"
                        : isCurrent
                          ? "border-cta text-cta"
                          : "border-rule-soft text-ink-subtle",
                    )}
                    aria-hidden
                  >
                    {item.completed ? <Check className="size-3" strokeWidth={3} /> : null}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={cn(
                        "font-sans text-sm leading-snug",
                        item.completed ? "text-ink-muted" : "font-medium text-ink",
                      )}
                    >
                      {item.label}
                    </p>
                    {isCurrent ? (
                      <p className="mt-1 font-sans text-xs text-ink-muted">Current focus</p>
                    ) : null}
                  </div>
                </div>
                {action ? (
                  action.href ? (
                    <Button asChild size="sm" variant={isCurrent ? "default" : "outline"}>
                      <Link href={action.href}>{action.label}</Link>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant={isCurrent ? "default" : "outline"}
                      onClick={action.onClick}
                    >
                      {action.label}
                    </Button>
                  )
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 font-sans text-xs text-ink-muted">
        Gavel picks the next proof step from your case.
      </p>
    </section>
  );
}
