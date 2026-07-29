"use client";

import { AlertCircle } from "lucide-react";

import { JUDGE_META } from "@/lib/sse/judges";
import type { JudgeView, JudgeId, Verdict } from "@/lib/sse/types";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/ui/skeleton";

import { ScoreDeltaBadge } from "../appeal/score-delta-badge";

import { JudgeProfileChip } from "./judge-profile-chip";
import { RUN_PAGE_COPY } from "./run-page-copy";
import { judgeLensNextCopy } from "./same-copy";
import { VerdictStamp } from "./verdict-stamp";

function JudgeLensTag({ meta }: { meta: (typeof JUDGE_META)[JudgeId] }) {
  return (
    <span
      className="mt-2 inline-flex items-center gap-2 font-sans text-xs text-ink-muted"
      title={meta.lensTag}
    >
      <span className={cn("size-1.5 rounded-full", meta.dotClass)} aria-hidden />
      {meta.lensTag}
    </span>
  );
}

export { JudgeLensTag };

export function JudgeColumnSkeleton({ judgeId }: { judgeId?: JudgeId } = {}) {
  const meta = judgeId ? JUDGE_META[judgeId] : null;

  return (
    <article
      className="flex min-h-[14rem] flex-col border border-rule-soft bg-card p-4"
      aria-busy="true"
      aria-label={meta ? `${meta.name} — ${meta.lensTag} — loading` : "Judge verdict loading"}
    >
      {meta ? (
        <header>
          <h3 className="inline-flex items-center gap-2 font-sans text-sm font-semibold text-ink">
            <span className={cn("size-2 rounded-full", meta.dotClass)} aria-hidden />
            {meta.name}
          </h3>
        </header>
      ) : (
        <>
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-2 h-3 w-full" />
        </>
      )}
      <Skeleton className="mt-4 h-4 w-full" />
      <Skeleton className="mt-3 h-4 w-4/5" />
      <Skeleton className="mt-4 h-10 w-full border-t border-transparent pt-3" />
      <Skeleton className="mt-4 h-4 w-24" />
    </article>
  );
}

function CompactJudgeColumnBody({
  judgeId,
  verdict,
  baseline,
  scoreDelta,
  scoreChangeReason,
  evidenceAskCollides,
  evidenceAsk,
}: {
  judgeId: JudgeId;
  verdict: NonNullable<JudgeView["verdict"]>;
  baseline?: Verdict;
  scoreDelta?: number | null;
  scoreChangeReason?: string | null;
  evidenceAskCollides: boolean;
  evidenceAsk: string | undefined;
}) {
  const scoreChanged = scoreDelta != null && scoreDelta !== 0 && baseline;
  const lensNext = judgeLensNextCopy({
    recommendedFix: verdict.recommended_fix,
    evidenceAsk: evidenceAsk,
    changeReason: scoreChangeReason,
  });
  const hasDetails =
    Boolean(lensNext.changeReason) ||
    Boolean(verdict.roast?.trim()) ||
    Boolean(scoreChanged);

  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <JudgeProfileChip judgeId={judgeId} verdict={verdict.verdict} showRole={false} />
        <div className="flex flex-col items-end gap-1">
          {scoreDelta != null && scoreDelta !== 0 && <ScoreDeltaBadge delta={scoreDelta} />}
          <p className="font-mono text-2xl font-semibold tabular-nums text-ink">
            {verdict.score}
            <span className="text-sm font-normal text-ink-muted">/10</span>
          </p>
        </div>
      </header>

      <p className="mt-4 font-sans text-sm font-medium leading-snug text-ink">
        {verdict.key_concern}
      </p>

      {lensNext.nextAction ? (
        <p className="mt-3 font-sans text-sm leading-relaxed text-ink-muted">
          <span className="font-semibold text-ink">{RUN_PAGE_COPY.judgeNextForLens}:</span>{" "}
          {lensNext.nextAction}
        </p>
      ) : null}
      {evidenceAskCollides ? (
        <p className="mt-1 font-sans text-xs text-ink-subtle" role="status">
          Same bar as another judge — use lens-specific proof when presenting evidence.
        </p>
      ) : null}

      {hasDetails ? (
        <details className="group mt-4">
          <summary className="cursor-pointer list-none font-sans text-xs font-semibold text-ink-muted underline decoration-rule-soft underline-offset-4 marker:content-none hover:text-ink">
            {RUN_PAGE_COPY.judgeFullRead}
          </summary>
          <div className="mt-3 space-y-3 border-t border-rule-soft pt-3">
            {lensNext.proofExtra ? (
              <p className="font-sans text-sm text-ink-muted">
                <span className="font-semibold text-ink">
                  {RUN_PAGE_COPY.judgeProofToChange}:
                </span>{" "}
                {lensNext.proofExtra}
              </p>
            ) : null}
            {lensNext.changeReason && scoreChanged ? (
              <p className="font-sans text-sm text-ink-muted">
                <span className="font-semibold text-ink">{RUN_PAGE_COPY.judgeWhyMoved}:</span>{" "}
                {lensNext.changeReason}
              </p>
            ) : null}
            {scoreChanged && baseline ? (
              <div>
                <p className="font-sans text-xs font-medium uppercase tracking-wide text-ink-subtle">
                  {RUN_PAGE_COPY.judgeBeforeDebate}
                </p>
                <p className="mt-1.5 font-sans text-sm text-ink-muted">
                  <span className="font-mono font-semibold text-ink">{baseline.score}/10</span>
                  {" · "}
                  {baseline.key_concern}
                </p>
              </div>
            ) : null}
            {verdict.roast?.trim() ? (
              <p className="font-sans text-sm italic leading-relaxed text-ink-muted">
                {verdict.roast}
              </p>
            ) : null}
          </div>
        </details>
      ) : null}
    </>
  );
}

export function JudgeColumn({
  judgeId,
  view,
  animateStamp = false,
  scoreDelta,
  scoreChangeReason,
  evidenceAskCollides = false,
  baselineVerdict,
}: {
  judgeId: JudgeId;
  view: JudgeView;
  animateStamp?: boolean;
  scoreDelta?: number | null;
  scoreChangeReason?: string | null;
  evidenceAskCollides?: boolean;
  baselineVerdict?: Verdict;
}) {
  const meta = JUDGE_META[judgeId];

  if (view.status === "failed") {
    return (
      <article
        className="flex min-h-[14rem] flex-col border border-rule-soft bg-card p-4"
        aria-label={`${meta.name} — ${meta.lensTag} — unavailable`}
      >
        <JudgeProfileChip judgeId={judgeId} showStance={false} showRole />
        <div className="mt-6 flex items-center gap-2 font-sans text-sm text-ink-muted">
          <AlertCircle className="size-4 shrink-0" aria-hidden />
          Verdict unavailable — the run ended before this judge finished.
        </div>
      </article>
    );
  }

  if (view.status === "idle" || view.status === "thinking") {
    return (
      <article
        className="flex min-h-[14rem] flex-col border border-rule-soft bg-card p-4"
        aria-busy={view.status === "thinking"}
        aria-label={`${meta.name} — ${meta.lensTag}${view.status === "thinking" ? " — reading your pitch" : ""}`}
      >
        <JudgeProfileChip judgeId={judgeId} showStance={false} showRole />
        {view.status === "thinking" ? (
          <p className="mt-8 animate-pulse font-sans text-sm text-ink-muted">
            Reading your pitch…
          </p>
        ) : (
          <p className="mt-8 font-sans text-sm text-ink-subtle">Waiting for the panel…</p>
        )}
      </article>
    );
  }

  const { verdict } = view;
  if (!verdict) return <JudgeColumnSkeleton judgeId={judgeId} />;

  const evidenceAsk = verdict.evidence_to_change_verdict?.trim();

  return (
    <article
      className="flex min-h-[14rem] flex-col border border-rule-soft bg-card p-4"
      aria-label={`${meta.name} — ${meta.lensTag} — ${verdict.verdict}`}
    >
      <CompactJudgeColumnBody
        judgeId={judgeId}
        verdict={verdict}
        baseline={baselineVerdict}
        scoreDelta={scoreDelta}
        scoreChangeReason={scoreChangeReason}
        evidenceAskCollides={evidenceAskCollides}
        evidenceAsk={evidenceAsk}
      />

      <div className="mt-6">
        <VerdictStamp verdict={verdict.verdict} animate={animateStamp} />
      </div>
    </article>
  );
}
