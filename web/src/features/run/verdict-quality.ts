import type { Verdict } from "@/lib/sse/types";
import { assessLensUniqueness } from "../../lib/lens/lens-quality.ts";

import type {
  ConfidenceLevel,
  RecommendedExperiment,
  StructuredSynthesis,
} from "./structured-synthesis";

function normalizeSentence(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function isDegenerateFixes(verdicts: Verdict[]): boolean {
  const fixes = verdicts
    .map((verdict) => verdict.recommended_fix?.trim())
    .filter((fix): fix is string => Boolean(fix))
    .map(normalizeSentence);
  if (fixes.length < 2) return false;
  const first = fixes[0];
  return fixes.every((fix) => fix === first);
}

/** Keep in sync with src/judges/synthesis.py threshold / generic / grounding helpers. */
const THRESHOLD_LANGUAGE =
  /\b(?:at least|at most|no more than|fewer than|threshold|pass\s*\/\s*fail)\b|[≥≤]|\b\d+\s*%|\b\d+\s*\/\s*\d+|\b(?:>=|<=|>|<)\s*\d+/i;

const GENERIC_EXPERIMENT =
  /\b(?:talk to users|get feedback|validate the (?:market|idea)|do more research|conduct customer discovery|show traction|gather more data)\b/i;

const GROUNDING_STOPWORDS = new Set([
  "that",
  "this",
  "with",
  "from",
  "have",
  "will",
  "must",
  "before",
  "after",
  "their",
  "there",
  "about",
  "would",
  "could",
  "should",
  "prove",
  "first",
  "next",
  "into",
  "over",
  "under",
  "when",
  "what",
  "which",
  "while",
  "where",
  "market",
  "idea",
  "ideas",
  "test",
  "tests",
  "user",
  "users",
  "buyer",
  "buyers",
  "product",
  "startup",
  "founders",
  "founder",
]);

function experimentBlob(experiment: RecommendedExperiment): string {
  return [experiment.hypothesis, experiment.title, ...experiment.questions].join(" ");
}

export function experimentHasThresholdLanguage(experiment: RecommendedExperiment): boolean {
  return THRESHOLD_LANGUAGE.test(experimentBlob(experiment));
}

export function experimentIsGeneric(experiment: RecommendedExperiment): boolean {
  const blob = experimentBlob(experiment);
  if (!GENERIC_EXPERIMENT.test(blob)) return false;
  return !experimentHasThresholdLanguage(experiment);
}

export function experimentGroundsHighestPriority(
  experiment: RecommendedExperiment,
  highestPriority: string | null | undefined,
): boolean {
  const priority = (highestPriority ?? "").trim().toLowerCase();
  if (priority.length < 8) return true;
  const priorityTokens = new Set(
    (priority.match(/[a-z0-9]{4,}/g) ?? []).filter((t) => !GROUNDING_STOPWORDS.has(t)),
  );
  if (priorityTokens.size < 2) return true;
  const blobTokens = new Set(
    experimentBlob(experiment)
      .toLowerCase()
      .match(/[a-z0-9]{4,}/g) ?? [],
  );
  let overlap = 0;
  for (const token of priorityTokens) {
    if (blobTokens.has(token)) overlap += 1;
    if (overlap >= 2) return true;
  }
  return false;
}

export interface RevoteOutputQuality {
  herdedDeltas: boolean;
  directionalPileOn: boolean;
  pileOnDirection: "up" | "down" | null;
  degeneratePanel: boolean;
  scoresMoved: boolean;
  /** Suspicious herding only — identical deltas or uniform revised panel. */
  lowConfidence: boolean;
  /** Debate shifted multiple judges the same direction with varied deltas. */
  panelConverged: boolean;
  /** Informational note when the panel converged coherently after debate. */
  convergenceNote: string | null;
  reasons: string[];
}

export function assessRevoteOutputQuality(
  baseline: Partial<Record<string, Verdict>>,
  current: Verdict[],
): RevoteOutputQuality {
  const deltas: number[] = [];
  for (const verdict of current) {
    const original = baseline[verdict.judge];
    if (!original) continue;
    deltas.push(verdict.score - original.score);
  }
  const nonZero = deltas.filter((delta) => delta !== 0);
  const herdedDeltas = nonZero.length >= 4 && new Set(nonZero).size === 1;
  const signs = new Set(nonZero.map((delta) => (delta > 0 ? 1 : -1)));
  const directionalPileOn = nonZero.length >= 3 && signs.size === 1;
  const pileOnDirection = directionalPileOn
    ? signs.has(1)
      ? "up"
      : "down"
    : null;
  const scores = current.map((verdict) => verdict.score);
  const verdictLabels = current.map((verdict) => verdict.verdict);
  const degeneratePanel =
    scores.length >= 2 &&
    scores.every((score) => score === scores[0]) &&
    verdictLabels.every((label) => label === verdictLabels[0]);

  const panelConverged = directionalPileOn && !herdedDeltas && !degeneratePanel;
  let convergenceNote: string | null = null;
  if (panelConverged && pileOnDirection) {
    const directionWord = pileOnDirection === "down" ? "lower" : "higher";
    convergenceNote = `${nonZero.length} judges scored ${directionWord} after the debate — the panel converged on shared concerns.`;
  }

  const reasons: string[] = [];
  if (herdedDeltas) {
    reasons.push("Four or more judges moved by the exact same score delta — scores may have herded.");
  }
  if (degeneratePanel) {
    reasons.push("Revised panel scores are suspiciously uniform.");
  }

  return {
    herdedDeltas,
    directionalPileOn,
    pileOnDirection,
    degeneratePanel,
    scoresMoved: nonZero.length > 0,
    lowConfidence: reasons.length > 0,
    panelConverged,
    convergenceNote,
    reasons,
  };
}

export interface VerdictOutputQuality {
  lowConfidence: boolean;
  reasons: string[];
  degenerateFixes: boolean;
}

export function assessVerdictOutputQuality(
  verdicts: Verdict[],
  synthesis: StructuredSynthesis | null,
  proseFallback: boolean,
): VerdictOutputQuality {
  const reasons: string[] = [];

  if (verdicts.length >= 2) {
    const scores = verdicts.map((verdict) => verdict.score);
    const labels = verdicts.map((verdict) => verdict.verdict);
    const degeneratePanel =
      scores.every((score) => score === scores[0]) &&
      labels.every((label) => label === labels[0]);
    if (degeneratePanel) {
      reasons.push("Initial panel scores are suspiciously uniform.");
    }
  }

  if (verdicts.length > 0 && isDegenerateFixes(verdicts)) {
    reasons.push("Judges returned near-identical recommended fixes.");
  }

  if (verdicts.length > 0) {
    const lens = assessLensUniqueness(verdicts);
    if (!lens.lensLegacy && !lens.lensUniquenessPassed) {
      reasons.push("Evidence asks or concerns overlap across lenses.");
    }
  }

  if (proseFallback) {
    reasons.push("Moderator fell back to free-text synthesis.");
  }

  if (synthesis?.confidence === ("LOW" satisfies ConfidenceLevel)) {
    reasons.push("Moderator reported low panel agreement on the recommendation.");
  }

  const experiment = synthesis?.recommended_experiment ?? null;
  if (experiment) {
    if (!experimentHasThresholdLanguage(experiment)) {
      reasons.push("Recommended experiment lacks pass/fail threshold language.");
    }
    if (experimentIsGeneric(experiment)) {
      reasons.push("Recommended experiment is too generic to seed Case work.");
    }
    if (!experimentGroundsHighestPriority(experiment, synthesis?.highest_priority)) {
      reasons.push("Recommended experiment is not grounded in highest_priority.");
    }
  }

  return {
    lowConfidence: reasons.length > 0,
    reasons,
    degenerateFixes: isDegenerateFixes(verdicts),
  };
}
