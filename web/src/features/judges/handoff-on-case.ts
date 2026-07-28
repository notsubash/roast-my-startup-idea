/** Match post-roast handoff rows to Case assumptions/experiments (reload-safe). */

export function normalizeHandoffText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isHandoffItemOnCase(
  item: { kind: string; title: string },
  assumptions: { statement: string }[],
  experiments: { title: string }[],
): boolean {
  const key = normalizeHandoffText(item.title);
  if (!key) return false;
  if (item.kind === "assumption") {
    return assumptions.some((a) => normalizeHandoffText(a.statement) === key);
  }
  // evidence_target + experiment both land as Case experiments
  return experiments.some((e) => normalizeHandoffText(e.title) === key);
}
