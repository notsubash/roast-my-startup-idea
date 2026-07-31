import {
  panelAverageScore,
  summarizeEvidenceOutcomes,
} from "../appeal/coaching.ts";
import type { AppealResult } from "../sse/types.ts";
import type { VersionDiff } from "./version-diff.ts";

export type LatestImprovementKind = "version" | "evidence";

export type LatestImprovement = {
  kind: LatestImprovementKind;
  scoreBefore: number | null;
  scoreAfter: number | null;
  scoreDelta: number | null;
  summary: string;
};

export function deriveEvidenceProgress(appeal: AppealResult) {
  const originalVerdicts = Object.values(appeal.originalByJudge);
  const revisedVerdicts = Object.values(appeal.revisedByJudge);
  const scoreBefore = panelAverageScore(originalVerdicts);
  const scoreAfter = panelAverageScore(revisedVerdicts);
  const scoreDelta =
    scoreBefore != null && scoreAfter != null
      ? Math.round((scoreAfter - scoreBefore) * 10) / 10
      : null;

  return {
    scoreBefore,
    scoreAfter,
    scoreDelta,
    reasonSummary: summarizeEvidenceOutcomes(appeal.evidenceOutcomes ?? []),
  };
}

export function deriveLatestImprovementFromVersionDiff(
  diff: VersionDiff,
): LatestImprovement | null {
  // Phase 3: founder progress is concern/evidence/decision change, not score delta.
  // Unchanged blockers are noise here — they are not movement.
  const hasMovement =
    diff.removed.length > 0 ||
    diff.added.length > 0 ||
    diff.changed.length > 0 ||
    diff.evidenceAdded.length > 0 ||
    diff.resolved.length > 0 ||
    diff.decisionChanged;

  if (!hasMovement) return null;

  const parts = [diff.reasonSummary];
  if (diff.evidenceAdded.length > 0) {
    const n = diff.evidenceAdded.length;
    parts.push(`${n} proof ask${n === 1 ? "" : "s"} updated.`);
  }
  const topConcern =
    diff.resolved[0]?.text ??
    diff.changed[0]?.after ??
    diff.added[0]?.text ??
    (diff.removed[0] ? `No longer named: ${diff.removed[0].text}` : null);
  if (topConcern) {
    parts.push(`Top concern: ${topConcern}`);
  }

  return {
    kind: "version",
    scoreBefore: diff.scoreBefore,
    scoreAfter: diff.scoreAfter,
    scoreDelta: diff.scoreDelta,
    summary: parts.join(" "),
  };
}

export function hasAppealMovement(appeal: AppealResult): boolean {
  const outcomes = appeal.evidenceOutcomes ?? [];
  return outcomes.some(
    (item) =>
      item.outcome === "Ask matched" ||
      item.outcome === "Ask partially matched" ||
      item.outcome === "Ask unmatched" ||
      item.outcome === "Judge changed",
  );
}

export function deriveLatestImprovementFromAppeal(
  appeal: AppealResult,
): LatestImprovement | null {
  if (!hasAppealMovement(appeal)) return null;

  const progress = deriveEvidenceProgress(appeal);
  return {
    kind: "evidence",
    scoreBefore: progress.scoreBefore,
    scoreAfter: progress.scoreAfter,
    scoreDelta: progress.scoreDelta,
    summary: progress.reasonSummary,
  };
}
