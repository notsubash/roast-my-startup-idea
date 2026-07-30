/** Match post-roast handoff rows to Case assumptions/experiments (reload-safe). */

export function normalizeHandoffText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isHandoffItemOnCase(
  item: { kind: string; title: string; detail: string },
  assumptions: { statement: string; disconfirming_criteria?: string | null }[],
  experiments: { title: string }[],
): boolean {
  const key = normalizeHandoffText(item.title);
  if (!key) return false;
  if (item.kind === "assumption") {
    return assumptions.some((a) => normalizeHandoffText(a.statement) === key);
  }
  if (item.kind === "evidence_target") {
    const criterion = normalizeHandoffText(item.detail);
    return (
      (criterion.length > 0 &&
        assumptions.some(
          (a) => normalizeHandoffText(a.disconfirming_criteria ?? "") === criterion,
        )) ||
      experiments.some((e) => normalizeHandoffText(e.title) === key)
    );
  }
  return experiments.some((e) => normalizeHandoffText(e.title) === key);
}
