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
  PASS: "border-rule-soft bg-paper-2 text-pass",
  CONDITIONAL: "border-rule-soft bg-paper-2 text-conditional",
  FAIL: "border-rule-soft bg-paper-2 text-fail",
};
