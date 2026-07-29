"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";

import {
  deriveDebateConsequence,
  summarizeDebateChanges,
  type DebateConsequence,
  type ScoreMovement,
} from "@/lib/debate/debate-consequence";
import { JUDGE_META } from "@/lib/sse/judges";
import type { JudgeId, Verdict } from "@/lib/sse/types";
import { cn } from "@/lib/utils";

import { RUN_PAGE_COPY } from "./run-page-copy";
import { sameCopy } from "./same-copy";

function MovementIcon({ delta }: { delta: number }) {
  if (delta > 0) return <ArrowUp className="size-3.5 shrink-0 text-pass" aria-hidden />;
  if (delta < 0)
    return <ArrowDown className="size-3.5 shrink-0 text-fail" aria-hidden />;
  return <Minus className="size-3.5 shrink-0 text-ink-subtle" aria-hidden />;
}

function JudgeDot({ judge }: { judge: JudgeId }) {
  return (
    <span
      className={cn("size-2.5 shrink-0 rounded-full", JUDGE_META[judge].dotClass)}
      aria-hidden
    />
  );
}

function ConsequenceSection({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-1.5", className)}>
      <h4 className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted">
        {label}
      </h4>
      <div className="font-sans text-sm leading-relaxed text-ink">{children}</div>
    </section>
  );
}

function formatDelta(delta: number): string {
  if (delta > 0) return `+${delta.toFixed(delta % 1 === 0 ? 0 : 1)}`;
  return delta.toFixed(delta % 1 === 0 ? 0 : 1);
}

function SplitPair({ left, right }: { left: ScoreMovement | null; right: ScoreMovement | null }) {
  if (!left && !right) return null;
  return (
    <div className="mt-2 flex items-center gap-2">
      {left ? <JudgeDot judge={left.judge} /> : null}
      {left && right ? (
        <span className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-subtle">
          vs
        </span>
      ) : null}
      {right ? <JudgeDot judge={right.judge} /> : null}
    </div>
  );
}

export function DebateConsequenceBlock({
  structuredSynthesis,
  synthesisProse,
  verdicts,
  revoteBaseline,
  revoteChangeReasons,
  topProblems,
  compact = false,
  className,
}: {
  structuredSynthesis: unknown;
  synthesisProse: string | null;
  verdicts: Verdict[];
  revoteBaseline: Partial<Record<JudgeId, Verdict>>;
  revoteChangeReasons: Partial<Record<JudgeId, string>>;
  topProblems?: string[];
  compact?: boolean;
  className?: string;
}) {
  const consequence = deriveDebateConsequence({
    structuredSynthesis,
    synthesisProse,
    verdicts,
    revoteBaseline,
    revoteChangeReasons,
    topProblems,
  });

  if (!consequence) return null;

  return (
    <DebateConsequenceView
      consequence={consequence}
      compact={compact}
      className={className}
    />
  );
}

export function DebateConsequenceView({
  consequence,
  compact = false,
  className,
}: {
  consequence: DebateConsequence;
  compact?: boolean;
  className?: string;
}) {
  if (compact) {
    const stats = summarizeDebateChanges(consequence);
    const avg = stats.averageDelta;
    const common = stats.mostCommonDelta;

    return (
      <article
        className={cn(
          "rounded-ui border border-rule-soft bg-card px-4 py-4 sm:px-5",
          className,
        )}
        aria-labelledby="debate-consequence-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id="debate-consequence-heading"
            className="font-sans text-sm font-semibold uppercase tracking-widest text-ink-muted"
          >
            {RUN_PAGE_COPY.debateConsequence}
          </h3>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-ui border border-rule-soft bg-paper-2/80 px-3 py-3">
            <p className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {RUN_PAGE_COPY.debateSharpestSplit}
            </p>
            {stats.sharpestSplit ? (
              <>
                <SplitPair
                  left={stats.sharpestSplit.left}
                  right={stats.sharpestSplit.right}
                />
                <p className="mt-2 font-sans text-sm leading-snug text-ink">
                  {stats.sharpestSplit.label}
                </p>
              </>
            ) : (
              <p className="mt-2 font-sans text-sm text-ink-muted">
                {RUN_PAGE_COPY.debateNoMovement}
              </p>
            )}
          </div>

          <div className="rounded-ui border border-rule-soft bg-paper-2/80 px-3 py-3">
            <p className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {RUN_PAGE_COPY.debateAverageChange}
            </p>
            {avg != null ? (
              <>
                <p
                  className={cn(
                    "mt-2 font-mono text-3xl font-semibold tabular-nums",
                    avg < 0 && "text-fail",
                    avg > 0 && "text-pass",
                    avg === 0 && "text-ink",
                  )}
                >
                  {formatDelta(avg)}
                </p>
                <p className="mt-1 font-sans text-xs text-ink-muted">
                  {avg < 0
                    ? "Judges moved down on average"
                    : avg > 0
                      ? "Judges moved up on average"
                      : "Net score change was flat"}
                </p>
              </>
            ) : (
              <p className="mt-2 font-sans text-sm text-ink-muted">No score shifts</p>
            )}
          </div>

          <div className="rounded-ui border border-rule-soft bg-paper-2/80 px-3 py-3">
            <p className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {RUN_PAGE_COPY.debateMostCommonShift}
            </p>
            {common ? (
              <>
                <p
                  className={cn(
                    "mt-2 font-mono text-3xl font-semibold tabular-nums",
                    common.delta < 0 && "text-fail",
                    common.delta > 0 && "text-pass",
                    common.delta === 0 && "text-ink",
                  )}
                >
                  {formatDelta(common.delta)}
                </p>
                <p className="mt-1 font-sans text-xs text-ink-muted">
                  {common.count} of {common.total} judges
                </p>
              </>
            ) : (
              <p className="mt-2 font-sans text-sm text-ink-muted">No score shifts</p>
            )}
          </div>
        </div>

        <details className="group mt-4 border-t border-rule-soft pt-3">
          <summary className="cursor-pointer list-none font-sans text-xs font-semibold text-cta underline-offset-4 marker:content-none hover:underline">
            {RUN_PAGE_COPY.debateSeeScoreChanges}
          </summary>
          <div className="mt-3">
            <DebateConsequenceDetail
              consequence={consequence}
              hideDisagreementWhenMatches={stats.sharpestSplit?.label ?? null}
            />
          </div>
        </details>
      </article>
    );
  }

  return (
    <article
      className={cn("border border-rule-soft bg-paper-2 px-5 py-4", className)}
      aria-labelledby="debate-consequence-heading"
    >
      <h3
        id="debate-consequence-heading"
        className="font-sans text-lg font-semibold text-ink"
      >
        {RUN_PAGE_COPY.debateConsequence}
      </h3>
      <p className="mt-1 font-sans text-sm text-ink-muted">
        {RUN_PAGE_COPY.debateConsequenceLead}
      </p>
      <div className="mt-4">
        <DebateConsequenceDetail consequence={consequence} />
      </div>
    </article>
  );
}

function DebateConsequenceDetail({
  consequence,
  hideDisagreementWhenMatches = null,
}: {
  consequence: DebateConsequence;
  hideDisagreementWhenMatches?: string | null;
}) {
  const showDisagreement =
    Boolean(consequence.disagreement) &&
    !(
      hideDisagreementWhenMatches &&
      consequence.disagreement &&
      sameCopy(consequence.disagreement, hideDisagreementWhenMatches)
    );

  return (
    <div className="space-y-4">
      {showDisagreement && consequence.disagreement ? (
        <ConsequenceSection label={RUN_PAGE_COPY.debateDisagreement}>
          {consequence.disagreement}
        </ConsequenceSection>
      ) : null}

      <ConsequenceSection label={RUN_PAGE_COPY.debateWhatMoved}>
        {consequence.movements.length > 0 ? (
          <ul className="space-y-2">
            {consequence.movements.map((movement) => (
              <li
                key={movement.judge}
                className="flex gap-2 rounded-ui border border-rule-soft bg-card px-3 py-2"
              >
                <MovementIcon delta={movement.delta} />
                <div>
                  <p className="inline-flex flex-wrap items-center gap-1.5 font-medium text-ink">
                    <JudgeDot judge={movement.judge} />
                    <span>
                      {movement.alias}{" "}
                      <span className="font-mono text-ink-muted">
                        {movement.fromScore}→{movement.toScore}
                      </span>
                      <span className="ml-1 font-mono text-xs text-ink-subtle">
                        ({movement.lensTag})
                      </span>
                    </span>
                  </p>
                  {movement.reason && (
                    <p className="mt-0.5 text-ink-muted">{movement.reason}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-muted">{RUN_PAGE_COPY.debateNoMovement}</p>
        )}
      </ConsequenceSection>
    </div>
  );
}
