"use client";

import { AlertTriangle, CheckCircle, HelpCircle } from "lucide-react";

import type { VerdictLabel } from "@/lib/sse/types";
import { cn } from "@/lib/utils";

export type { VerdictLabel };

const STAMP_CONFIG: Record<
  VerdictLabel,
  { Icon: typeof CheckCircle; className: string; label: string }
> = {
  PASS: {
    Icon: CheckCircle,
    className: "border-rule-soft bg-paper-2 text-pass",
    label: "PASS",
  },
  FAIL: {
    Icon: AlertTriangle,
    className: "border-rule-soft bg-paper-2 text-fail",
    label: "FAIL",
  },
  CONDITIONAL: {
    Icon: HelpCircle,
    className: "border-rule-soft bg-paper-2 text-conditional",
    label: "CONDITIONAL",
  },
};

export function VerdictStamp({
  verdict,
  animate = false,
  className,
}: {
  verdict: VerdictLabel;
  animate?: boolean;
  className?: string;
}) {
  const { Icon, className: verdictClass, label } = STAMP_CONFIG[verdict];

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-ui border px-3 py-1.5 font-sans text-xs font-semibold uppercase tracking-wide",
        verdictClass,
        animate && "animate-stamp-slam",
        className,
      )}
      role="img"
      aria-label={`Verdict: ${label}`}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {label}
    </div>
  );
}
