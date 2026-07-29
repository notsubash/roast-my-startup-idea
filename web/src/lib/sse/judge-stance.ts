import type { VerdictLabel } from "./types";

const STANCE_LABEL: Record<VerdictLabel, string> = {
  PASS: "Bullish",
  CONDITIONAL: "Cautious",
  FAIL: "Skeptical",
};

export function judgeStanceLabel(verdict: VerdictLabel): string {
  return STANCE_LABEL[verdict];
}

/** Quiet stance chips — status tokens, not loud colored theater. */
export const STANCE_CLASS: Record<VerdictLabel, string> = {
  PASS: "border-pass/40 bg-paper-2 text-ink",
  CONDITIONAL: "border-conditional/40 bg-paper-2 text-ink",
  FAIL: "border-fail/40 bg-paper-2 text-ink",
};
