"use client";

import { JUDGE_META } from "@/lib/sse/judges";
import {
  JUDGE_ORDER,
  type JudgeId,
  type JudgeView,
  type Verdict,
} from "@/lib/sse/types";
import { cn } from "@/lib/utils";

import { ScoreDeltaBadge } from "../appeal/score-delta-badge";

import { JUDGE_ICON, JUDGE_SOFT } from "./judge-visual";
import { RUN_PAGE_COPY } from "./run-page-copy";

export type JudgeScoreStripProps = {
  judges: Record<JudgeId, JudgeView>;
  revoteBaseline: Partial<Record<JudgeId, Verdict>>;
  className?: string;
};

function statusLabel(view: JudgeView): string {
  if (view.status === "revealed" && view.verdict) return view.verdict.verdict;
  if (view.status === "thinking") return "Reading";
  if (view.status === "failed") return "Unavailable";
  return "Waiting";
}

export function JudgeScoreStrip({
  judges,
  revoteBaseline,
  className,
}: JudgeScoreStripProps) {
  return (
    <ul
      aria-label={RUN_PAGE_COPY.judgeScores}
      className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5", className)}
    >
      {JUDGE_ORDER.map((id) => {
        const view = judges[id];
        const meta = JUDGE_META[id];
        const verdict = view?.verdict;
        const baseline = revoteBaseline[id];
        const scoreDelta = baseline && verdict ? verdict.score - baseline.score : null;
        const revealed = view?.status === "revealed" && Boolean(verdict);
        const stance = verdict?.verdict;
        const Icon = JUDGE_ICON[id];
        const soft = JUDGE_SOFT[id];

        return (
          <li
            key={id}
            className="rounded-ui border border-rule-soft bg-card px-3 py-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2">
                <span
                  className={cn(
                    "inline-flex size-7 shrink-0 items-center justify-center rounded-full",
                    soft.icon,
                  )}
                  aria-hidden
                >
                  <Icon className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-sans text-xs font-semibold text-ink">
                    {meta.name.replace(/^The /, "")}
                  </p>
                  <p className="mt-0.5 truncate font-sans text-xs text-ink-muted">
                    {meta.lensTag}
                  </p>
                </div>
              </div>
              {scoreDelta != null && scoreDelta !== 0 ? (
                <ScoreDeltaBadge delta={scoreDelta} />
              ) : null}
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              {revealed && verdict ? (
                <p className="font-mono text-2xl font-semibold tabular-nums text-ink">
                  {verdict.score}
                  <span className="text-sm font-normal text-ink-muted">/10</span>
                </p>
              ) : (
                <p className="font-mono text-2xl font-semibold tabular-nums text-ink-subtle">
                  —
                </p>
              )}
              <span
                className={cn(
                  "rounded-sm px-1.5 py-0.5 font-sans text-[0.65rem] font-semibold uppercase tracking-wide",
                  stance === "PASS" && "bg-pass/15 text-pass",
                  stance === "FAIL" && "bg-fail/15 text-fail",
                  stance === "CONDITIONAL" && "bg-conditional/15 text-conditional",
                  !stance && "text-ink-subtle",
                )}
              >
                {statusLabel(view ?? { status: "idle" })}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
