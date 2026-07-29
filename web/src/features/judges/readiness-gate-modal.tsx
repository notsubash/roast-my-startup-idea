"use client";

import { useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";

import type { ReadinessResponse } from "@/lib/api/workspaces";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";
import { ErrorState } from "@/ui/error-state";
import { Skeleton } from "@/ui/skeleton";
import { cn } from "@/lib/utils";

const LEVEL_LABEL: Record<string, string> = {
  too_vague: "Too vague",
  speculative: "Speculative",
  ready: "Ready for judges",
};

const LEVEL_VARIANT: Record<string, "pass" | "conditional" | "fail"> = {
  too_vague: "fail",
  speculative: "conditional",
  ready: "pass",
};

const LEVEL_HINT: Record<string, string> = {
  too_vague: "Pitch fields are too thin for a useful panel.",
  speculative: "Checks can pass while evidence is still thin — override only if you accept a noisy review.",
  ready: "Worksheet and evidence checks cleared. Start the panel when you are ready.",
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  readiness: ReadinessResponse | null;
  readinessLoading: boolean;
  readinessError: boolean;
  onRetryReadiness: () => void;
  briefing: string | null;
  briefingLoading: boolean;
  onFetchBriefing: () => void;
  onLaunch: (override: boolean) => void;
  launching: boolean;
};

function checkAriaLabel(check: ReadinessResponse["checks"][number]): string {
  const detail = check.detail ?? check.name;
  return check.passed ? `Passed: ${detail}` : `Failed: ${detail}`;
}

export function ReadinessGateModal({
  open,
  onOpenChange,
  readiness,
  readinessLoading,
  readinessError,
  onRetryReadiness,
  briefing,
  briefingLoading,
  onFetchBriefing,
  onLaunch,
  launching,
}: Props) {
  const [overrideAck, setOverrideAck] = useState(false);

  const blocked = readiness != null && !readiness.can_run_judges;
  const needsOverride = blocked || readinessError;
  const level = readiness?.level ?? null;
  const passedCount = readiness?.checks.filter((c) => c.passed).length ?? 0;
  const totalChecks = readiness?.checks.length ?? 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setOverrideAck(false);
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Readiness gate</DialogTitle>
          <DialogDescription>
            Rule-based checks decide whether the pitch is specific enough. AI only explains the
            result — it does not override the gate.
          </DialogDescription>
        </DialogHeader>

        {readinessLoading ? (
          <div
            className="space-y-3"
            aria-busy="true"
            aria-label="Loading readiness checks"
          >
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : readinessError ? (
          <ErrorState
            title="Could not load readiness checks"
            description="Check your connection and try again."
            action={
              <Button type="button" variant="outline" onClick={onRetryReadiness}>
                Retry
              </Button>
            }
          />
        ) : readiness && level ? (
          <div className="space-y-4">
            <div
              className={cn(
                "rounded-ui border px-4 py-3",
                level === "ready" && "border-pass/40 bg-pass/5",
                level === "speculative" && "border-conditional/40 bg-conditional/5",
                level === "too_vague" && "border-fail/40 bg-fail/5",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant={LEVEL_VARIANT[level] ?? "default"}>
                  {LEVEL_LABEL[level] ?? level}
                </Badge>
                <span className="font-mono text-xs tabular-nums text-ink-muted">
                  {passedCount}/{totalChecks} checks
                </span>
              </div>
              <p className="mt-2 font-sans text-sm leading-relaxed text-ink">
                {LEVEL_HINT[level] ?? "Review the checks below before launching judges."}
              </p>
            </div>

            <ul className="divide-y divide-rule-soft border border-rule-soft">
              {readiness.checks.map((check) => (
                <li
                  key={check.name}
                  aria-label={checkAriaLabel(check)}
                  className="flex items-start gap-3 px-3 py-2.5"
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm",
                      check.passed ? "bg-pass/15 text-pass" : "bg-fail/15 text-fail",
                    )}
                    aria-hidden
                  >
                    {check.passed ? <Check className="size-3.5" strokeWidth={2.5} /> : <X className="size-3.5" strokeWidth={2.5} />}
                  </span>
                  <span
                    className={cn(
                      "font-sans text-sm leading-snug",
                      check.passed ? "text-ink-muted" : "font-medium text-ink",
                    )}
                  >
                    {check.detail ?? check.name}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {briefing ? (
          <div className="rounded-ui border border-rule-soft bg-paper-2/60 px-4 py-3">
            <p className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-subtle">
              Why this status
            </p>
            <p className="mt-1.5 font-sans text-sm leading-relaxed text-ink">{briefing}</p>
          </div>
        ) : (
          <Button type="button" variant="secondary" disabled={briefingLoading} onClick={onFetchBriefing}>
            {briefingLoading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            Explain readiness
          </Button>
        )}

        {needsOverride ? (
          <label className="flex items-start gap-2 font-sans text-sm text-ink-muted">
            <input
              type="checkbox"
              checked={overrideAck}
              onChange={(event) => setOverrideAck(event.target.checked)}
              className="mt-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
            />
            {readinessError
              ? "Launch without readiness check"
              : "Run judges anyway (override readiness gate)"}
          </label>
        ) : null}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={
              launching ||
              readinessLoading ||
              (!readiness && !readinessError) ||
              (needsOverride && !overrideAck)
            }
            onClick={() => onLaunch(needsOverride && overrideAck)}
          >
            {launching ? <Loader2 className="size-4 animate-spin" /> : null}
            Start review
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
