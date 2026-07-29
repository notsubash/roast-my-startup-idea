/** Normalize prose for equality / containment checks across dashboard regions. */
export function sameCopy(a: string, b: string): boolean {
  const norm = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const left = norm(a);
  const right = norm(b);
  if (!left || !right) return false;
  if (left === right) return true;
  if (left.length >= 40 && right.includes(left)) return true;
  if (right.length >= 40 && left.includes(right)) return true;
  return false;
}

/** First sentence only when it is meaningfully shorter than the full text. */
export function firstSentenceCut(text: string): string | null {
  const trimmed = text.trim();
  const match = trimmed.match(/^(.+?[.!?])(\s|$)/);
  if (
    match &&
    match[1].length >= 24 &&
    match[1].length <= Math.floor(trimmed.length * 0.65)
  ) {
    return match[1];
  }
  return null;
}

/**
 * Hero owns the core-reason paragraph. Blocker panel only leads with a true
 * distinct headline; never restates the same prose under a new label.
 */
export function blockerPanelCopy(opts: {
  heroReason: string | null;
  blocker: string | null;
  whyCandidate: string | null;
}): { headline: string | null; whyItMatters: string | null } {
  const { heroReason, blocker, whyCandidate } = opts;
  let headline: string | null = null;
  if (blocker) {
    if (heroReason && sameCopy(blocker, heroReason)) {
      headline = null;
    } else {
      headline = firstSentenceCut(blocker) ?? blocker;
    }
  }

  const whyItMatters =
    whyCandidate &&
    !sameCopy(whyCandidate, heroReason ?? "") &&
    !sameCopy(whyCandidate, blocker ?? "") &&
    !(headline && sameCopy(whyCandidate, headline))
      ? whyCandidate
      : null;

  return { headline, whyItMatters };
}

/**
 * One role-local next step. Prefer the recommended fix; fall back to the
 * evidence ask. Hide change-reason / extra proof when they restate that line.
 */
export function judgeLensNextCopy(opts: {
  recommendedFix: string | null | undefined;
  evidenceAsk: string | null | undefined;
  changeReason: string | null | undefined;
}): {
  nextAction: string | null;
  proofExtra: string | null;
  changeReason: string | null;
} {
  const fix = opts.recommendedFix?.trim() || null;
  const evidence = opts.evidenceAsk?.trim() || null;
  const reason = opts.changeReason?.trim() || null;

  const nextAction = fix || evidence;
  const proofExtra =
    evidence && nextAction && !sameCopy(evidence, nextAction) ? evidence : null;
  const changeReason =
    reason &&
    !(nextAction && sameCopy(reason, nextAction)) &&
    !(proofExtra && sameCopy(reason, proofExtra)) &&
    !(evidence && sameCopy(reason, evidence))
      ? reason
      : null;

  return { nextAction, proofExtra, changeReason };
}

/**
 * Split proof asks into checklist items.
 * Newlines / bullet glyphs only — never mid-sentence dashes (—, –, -).
 */
export function proofChecklist(ask: string): string[] {
  const trimmed = ask.trim();
  if (!trimmed) return [];

  const strip = (part: string) =>
    part
      .replace(/^[•□☐]\s*/, "")
      .replace(/^[-–—]\s+/, "")
      .replace(/^\d+[.)]\s*/, "")
      .trim();

  const lines = trimmed
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length >= 2) {
    return lines.map(strip).filter(Boolean).slice(0, 5);
  }

  if (/[•□☐]/.test(trimmed)) {
    return trimmed
      .split(/\s*[•□☐]\s+/)
      .map(strip)
      .filter(Boolean)
      .slice(0, 5);
  }

  return [trimmed];
}
