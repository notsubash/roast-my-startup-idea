"use client";

import Link from "next/link";
import { AlertTriangle, Loader2, XCircle } from "lucide-react";

import { heatCtaClass } from "@/lib/cta-classes";
import type { RunError, RunPhase, RunStatus } from "@/lib/sse/types";
import { cn } from "@/lib/utils";

import { RUN_PAGE_COPY } from "./run-page-copy";

export type RunStatePanelProps = {
  status: RunStatus;
  phase: RunPhase;
  error: RunError | null;
  cancelMessage: string | null;
  recoveryHref?: string;
  restoring?: boolean;
  className?: string;
};

function phaseLead(phase: RunPhase): string {
  if (phase === "debate") return "The judges are debating.";
  if (phase === "synthesis") return "The moderator is summing up.";
  if (phase === "roast") return RUN_PAGE_COPY.phaseReviewing;
  return "The judges are convening.";
}

export function RunStatePanel({
  status,
  phase,
  error,
  cancelMessage,
  recoveryHref,
  restoring = false,
  className,
}: RunStatePanelProps) {
  if (status === "completed") return null;

  if (status === "failed") {
    return (
      <section
        role="region"
        aria-label={RUN_PAGE_COPY.reviewFailed}
        className={cn(
          "flex items-start gap-3 border border-fail/40 bg-card p-4",
          className,
        )}
      >
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-fail" aria-hidden />
        <div>
          <p className="font-sans text-sm font-semibold text-ink">
            {RUN_PAGE_COPY.reviewFailed}
          </p>
          <p className="mt-1 font-sans text-sm text-ink-muted">
            {error?.message ?? "Something went wrong during the run."}
          </p>
          {error?.recoverable && recoveryHref ? (
            <Link href={recoveryHref} className={cn("mt-4 inline-flex", heatCtaClass)}>
              {RUN_PAGE_COPY.submitIdea}
            </Link>
          ) : null}
        </div>
      </section>
    );
  }

  if (status === "cancelled") {
    return (
      <section
        role="region"
        aria-label={RUN_PAGE_COPY.reviewCancelledRegion}
        className={cn(
          "flex items-start gap-3 border border-conditional/40 bg-card p-4",
          className,
        )}
      >
        <XCircle className="mt-0.5 size-5 shrink-0 text-conditional" aria-hidden />
        <div>
          <p className="font-sans text-sm font-semibold text-ink">
            {RUN_PAGE_COPY.reviewCancelled}
          </p>
          <p className="mt-1 font-sans text-sm text-ink-muted">
            {cancelMessage ?? RUN_PAGE_COPY.reviewCancelled}
          </p>
          {recoveryHref ? (
            <Link
              href={recoveryHref}
              className="mt-4 inline-flex min-h-11 items-center font-sans text-sm font-medium text-ink underline decoration-rule-soft underline-offset-4"
            >
              {RUN_PAGE_COPY.backToCase}
            </Link>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section
      role="region"
      aria-label={RUN_PAGE_COPY.reviewInProgress}
      className={cn(
        "flex items-start gap-3 border border-rule-soft bg-card p-4",
        className,
      )}
      aria-live="polite"
    >
      <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-cta" aria-hidden />
      <div>
        <p className="font-sans text-sm font-semibold text-ink">
          {restoring ? RUN_PAGE_COPY.restoringReview : RUN_PAGE_COPY.reviewInProgress}
        </p>
        <p className="mt-1 font-sans text-sm text-ink-muted">
          {restoring
            ? "Replaying the saved panel so you can pick up where you left off."
            : phaseLead(phase)}
        </p>
      </div>
    </section>
  );
}
