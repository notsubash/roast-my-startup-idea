/** Shared copy-dedup for the review dashboard (hero owns the sentence once). */
export function sameReviewCopy(a: string, b: string): boolean {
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
  // Overlap on long shared stems (common when risk restates priority).
  const leftWords = new Set(left.split(" ").filter((w) => w.length > 4));
  const rightWords = right.split(" ").filter((w) => w.length > 4);
  if (leftWords.size < 6) return false;
  const hits = rightWords.filter((w) => leftWords.has(w)).length;
  return hits / leftWords.size >= 0.55;
}

/** Drop list items that restate a sentence already shown elsewhere. */
export function withoutRestatedCopy(items: string[], alreadyShown: string[]): string[] {
  return items.filter(
    (item) => !alreadyShown.some((shown) => sameReviewCopy(item, shown)),
  );
}
