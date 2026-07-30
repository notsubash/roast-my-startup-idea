/**
 * Display helpers for experiment title vs hypothesis.
 * Prefer one line when they restate each other (common AI draft failure).
 */

function norm(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** True when hypothesis adds nothing beyond the title (or vice versa). */
export function experimentHypothesisIsRedundant(title: string, hypothesis: string): boolean {
  const t = norm(title);
  const h = norm(hypothesis);
  if (!t || !h) return false;
  if (t === h) return true;
  // Truncated title that is a prefix of the fuller hypothesis (or the reverse).
  if (h.startsWith(t) || t.startsWith(h)) return true;
  if (t.length >= 24 && h.includes(t)) return true;
  if (h.length >= 24 && t.includes(h)) return true;
  return false;
}

/**
 * One headline (+ optional detail). When title/hypothesis collide, keep the longer text once.
 */
export function experimentDisplayCopy(
  title: string,
  hypothesis: string,
): { headline: string; detail: string | null } {
  const t = title.trim();
  const h = hypothesis.trim();
  if (!t) return { headline: h, detail: null };
  if (!h) return { headline: t, detail: null };
  if (!experimentHypothesisIsRedundant(t, h)) {
    return { headline: t, detail: h };
  }
  return { headline: h.length > t.length ? h : t, detail: null };
}
