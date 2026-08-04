import { panelAverageScore } from "../appeal/coaching.ts";
import { JUDGE_ORDER } from "../sse/types.ts";
import type { JudgeId, Verdict, VerdictLabel } from "../sse/types.ts";

export type VersionDiffItem = {
  judge: JudgeId;
  text: string;
};

export type VersionDiffChange = {
  judge: JudgeId;
  before: string;
  after: string;
};

export type VersionDiff = {
  /** Kept for schema/eval compat — not used as founder progress. */
  scoreBefore: number;
  scoreAfter: number;
  scoreDelta: number;
  reasonSummary: string;
  removed: VersionDiffItem[];
  added: VersionDiffItem[];
  changed: VersionDiffChange[];
  evidenceAdded: VersionDiffItem[];
  /** Prior concerns no longer named that belief/evidence links resolved. */
  resolved: VersionDiffItem[];
  /** Same concern text still blocking (FAIL/CONDITIONAL both sides). */
  unchangedBlockers: VersionDiffItem[];
  decisionChanged: boolean;
  decisionBefore: string | null;
  decisionAfter: string | null;
};

export type VersionDiffOptions = {
  /** Judge ids whose removed concerns are treated as resolved via belief/evidence. */
  resolvedJudgeIds?: Iterable<JudgeId>;
  decisionBefore?: string | null;
  decisionAfter?: string | null;
};

function normalizeText(text: string): string {
  return text.trim().toLowerCase();
}

function isBlocking(label: VerdictLabel | undefined): boolean {
  return label === "FAIL" || label === "CONDITIONAL";
}

function summarizeVersionDiff(
  resolved: VersionDiffItem[],
  removed: VersionDiffItem[],
  added: VersionDiffItem[],
  changed: VersionDiffChange[],
  evidenceAdded: VersionDiffItem[],
  unchangedBlockers: VersionDiffItem[],
  decisionChanged: boolean,
): string {
  const parts: string[] = [];
  if (resolved.length > 0) {
    parts.push(
      `${resolved.length} risk${resolved.length === 1 ? "" : "s"} resolved`,
    );
  }
  const stillRemoved = removed.length - resolved.length;
  if (stillRemoved > 0) {
    parts.push(
      `${stillRemoved} prior concern${stillRemoved === 1 ? "" : "s"} no longer named`,
    );
  }
  if (added.length > 0) {
    parts.push(`${added.length} new risk${added.length === 1 ? "" : "s"}`);
  }
  if (changed.length > 0) {
    parts.push(
      `${changed.length} concern${changed.length === 1 ? "" : "s"} reframed`,
    );
  }
  if (unchangedBlockers.length > 0) {
    parts.push(
      `${unchangedBlockers.length} unchanged blocker${unchangedBlockers.length === 1 ? "" : "s"}`,
    );
  }
  if (evidenceAdded.length > 0) {
    parts.push(
      `${evidenceAdded.length} proof ask${evidenceAdded.length === 1 ? "" : "s"} updated`,
    );
  }
  if (decisionChanged) {
    parts.push("decision changed");
  }
  if (parts.length > 0) return `${parts.join("; ")}.`;
  return "Concerns look unchanged between versions (relationship unknown if wording drifted).";
}

export function computeVersionDiff(
  prior: Verdict[],
  current: Verdict[],
  options: VersionDiffOptions = {},
): VersionDiff | null {
  if (prior.length === 0 || current.length === 0) return null;

  const scoreBefore = panelAverageScore(prior);
  const scoreAfter = panelAverageScore(current);
  if (scoreBefore == null || scoreAfter == null) return null;

  const resolvedIds = new Set(options.resolvedJudgeIds ?? []);
  const removed: VersionDiffItem[] = [];
  const added: VersionDiffItem[] = [];
  const changed: VersionDiffChange[] = [];
  const evidenceAdded: VersionDiffItem[] = [];
  const resolved: VersionDiffItem[] = [];
  const unchangedBlockers: VersionDiffItem[] = [];

  for (const judgeId of JUDGE_ORDER) {
    const priorVerdict = prior.find((verdict) => verdict.judge === judgeId);
    const currentVerdict = current.find((verdict) => verdict.judge === judgeId);
    if (!priorVerdict || !currentVerdict) continue;

    const priorConcern = priorVerdict.key_concern.trim();
    const currentConcern = currentVerdict.key_concern.trim();
    const sameConcern =
      priorConcern &&
      currentConcern &&
      normalizeText(priorConcern) === normalizeText(currentConcern);

    if (priorConcern && !currentConcern) {
      const item = { judge: judgeId, text: priorConcern };
      removed.push(item);
      if (resolvedIds.has(judgeId)) resolved.push(item);
    } else if (!priorConcern && currentConcern) {
      added.push({ judge: judgeId, text: currentConcern });
    } else if (priorConcern && currentConcern && !sameConcern) {
      changed.push({ judge: judgeId, before: priorConcern, after: currentConcern });
    } else if (
      sameConcern &&
      isBlocking(priorVerdict.verdict) &&
      isBlocking(currentVerdict.verdict)
    ) {
      unchangedBlockers.push({ judge: judgeId, text: currentConcern });
    }

    const priorEvidence = (priorVerdict.evidence_to_change_verdict ?? "").trim();
    const currentEvidence = (currentVerdict.evidence_to_change_verdict ?? "").trim();
    if (
      currentEvidence &&
      normalizeText(currentEvidence) !== normalizeText(priorEvidence)
    ) {
      evidenceAdded.push({ judge: judgeId, text: currentEvidence });
    }
  }

  const decisionBefore = options.decisionBefore ?? null;
  const decisionAfter = options.decisionAfter ?? null;
  const decisionChanged =
    decisionBefore != null &&
    decisionAfter != null &&
    normalizeText(decisionBefore) !== normalizeText(decisionAfter);

  const scoreDelta = Math.round((scoreAfter - scoreBefore) * 10) / 10;

  return {
    scoreBefore,
    scoreAfter,
    scoreDelta,
    reasonSummary: summarizeVersionDiff(
      resolved,
      removed,
      added,
      changed,
      evidenceAdded,
      unchangedBlockers,
      decisionChanged,
    ),
    removed,
    added,
    changed,
    evidenceAdded,
    resolved,
    unchangedBlockers,
    decisionChanged,
    decisionBefore,
    decisionAfter,
  };
}
