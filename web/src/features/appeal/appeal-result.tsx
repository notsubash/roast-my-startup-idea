"use client";

import { useMemo } from "react";

import { JUDGE_ORDER } from "@/lib/sse/types";
import type { AppealJudgeOutcome, AppealResult } from "@/lib/sse/types";
import type { JudgeId } from "@/lib/sse/types";
import { findDuplicateEvidenceJudges } from "@/lib/appeal/coaching";
import { Badge } from "@/ui/badge";

import { JudgeColumn } from "../run/judge-column";
import { EVIDENCE_COPY } from "../run/run-page-copy";
import { SynthesisBlock } from "../run/synthesis-block";

function scoreDelta(original: number, revised: number): number {
  return revised - original;
}

function outcomeVariant(outcome: string): "pass" | "fail" | "conditional" | "default" {
  if (outcome === "Judge changed") return "conditional";
  if (outcome === "Already passing") return "default";
  if (outcome === "Judge unchanged") return "default";
  // Legacy labels from older runs
  if (outcome === "Evidence met") return "conditional";
  return "default";
}

export function AppealResultView({
  appeal,
  embedded = false,
}: {
  appeal: AppealResult;
  embedded?: boolean;
}) {
  const outcomes = new Map(
    (appeal.evidenceOutcomes ?? []).map((item) => [item.judge, item]),
  );
  const duplicateEvidenceJudges = useMemo(
    () => findDuplicateEvidenceJudges(Object.values(appeal.originalByJudge)),
    [appeal.originalByJudge],
  );

  const Wrapper = embedded ? "div" : "section";

  return (
    <Wrapper
      className={embedded ? undefined : "mt-12 border-t-2 border-rule-soft pt-10"}
      aria-labelledby="appeal-result-heading"
    >
      <h2 id="appeal-result-heading" className="scroll-mt-28 font-sans text-2xl font-semibold text-ink">
        {EVIDENCE_COPY.resultTitle}
      </h2>
      <p className="mt-2 max-w-prose font-sans text-sm text-ink-muted">
        {EVIDENCE_COPY.resultLead}
      </p>

      <blockquote className="mt-6 border-l-2 border-heat pl-4 font-sans text-sm text-ink-muted">
        <span className="font-semibold text-ink">{EVIDENCE_COPY.yourEvidence}</span> {appeal.appealText}
      </blockquote>

      {appeal.targetJudges.length > 0 && (
        <p className="mt-4 font-sans text-sm text-ink-muted">
          <span className="font-semibold text-ink">You targeted:</span>{" "}
          {appeal.targetJudges.map((judge) => judge.toUpperCase()).join(", ")}
        </p>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {JUDGE_ORDER.map((judgeId) => (
          <AppealJudgeCard
            key={judgeId}
            judgeId={judgeId}
            appeal={appeal}
            outcome={outcomes.get(judgeId)}
            evidenceAskCollides={duplicateEvidenceJudges.has(judgeId)}
          />
        ))}
      </div>

      <div className="mt-10">
        <h3 className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted">
          Revised synthesis
        </h3>
        <div className="mt-3">
          <SynthesisBlock content={appeal.revisedSynthesis} variant="appeal" />
        </div>
      </div>
    </Wrapper>
  );
}

function AppealJudgeCard({
  judgeId,
  appeal,
  outcome,
  evidenceAskCollides,
}: {
  judgeId: JudgeId;
  appeal: AppealResult;
  outcome?: AppealJudgeOutcome;
  evidenceAskCollides?: boolean;
}) {
  const original = appeal.originalByJudge[judgeId];
  const revised = appeal.revisedByJudge[judgeId];
  if (!revised) return null;

  const delta = original ? scoreDelta(original.score, revised.score) : null;

  return (
    <div className="space-y-3">
      {outcome && (
        <div className="space-y-2 px-1">
          <Badge variant={outcomeVariant(outcome.outcome)} className="font-sans text-xs">
            {outcome.outcome}
          </Badge>
          {outcome.targeted && (
            <p className="font-sans text-xs text-ink-muted">You targeted this judge</p>
          )}
          <p className="font-sans text-xs text-ink-muted">
            <span className="font-semibold text-ink">Evidence ask:</span> {outcome.evidenceAsk}
          </p>
        </div>
      )}
      <JudgeColumn
        judgeId={judgeId}
        view={{ status: "revealed", verdict: revised }}
        animateStamp={false}
        scoreDelta={delta}
        evidenceAskCollides={evidenceAskCollides}
      />
    </div>
  );
}
