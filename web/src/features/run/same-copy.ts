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
