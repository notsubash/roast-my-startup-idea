import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import type { RunPhase, RunStatus } from "@/lib/sse/types";

const STEPS: { id: RunPhase; label: string }[] = [
  { id: "roast", label: "Review" },
  { id: "debate", label: "Debate" },
  { id: "synthesis", label: "Synthesis" },
];

function stepIndex(phase: RunPhase): number {
  if (phase === "roast") return 0;
  if (phase === "debate") return 1;
  if (phase === "synthesis") return 2;
  return -1;
}

export function PhaseRail({
  phase,
  status,
  className,
}: {
  phase: RunPhase;
  status?: RunStatus;
  className?: string;
}) {
  const active = stepIndex(phase);
  const allDone = status === "completed";
  const interrupted = status === "failed" || status === "cancelled";

  return (
    <nav aria-label="Run progress" className={cn("flex flex-wrap gap-2", className)}>
      {STEPS.map((step, idx) => {
        const isDone = allDone || active > idx;
        const isActive = !allDone && !interrupted && idx === active;
        const isInterrupted = interrupted && idx === Math.max(active, 0);
        return (
          <div
            key={step.id}
            className={cn(
              "flex items-center gap-2 rounded-ui border px-3 py-1.5 font-sans text-xs font-semibold uppercase tracking-wide transition-colors duration-200 motion-reduce:transition-none",
              isActive && "border-cta bg-cta text-cta-fg",
              isDone && "border-rule-soft bg-card text-ink",
              isInterrupted && "border-conditional/50 bg-conditional/5 text-ink",
              !isActive &&
                !isDone &&
                !isInterrupted &&
                "border-rule-soft bg-paper-2 text-ink-subtle",
            )}
            aria-current={isActive ? "step" : undefined}
          >
            {isDone ? (
              <Check className="size-3.5 shrink-0" aria-hidden />
            ) : (
              <span className="font-mono text-xs opacity-70" aria-hidden>
                {idx + 1}
              </span>
            )}
            <span>{step.label}</span>
            {isDone && <span className="sr-only">completed</span>}
            {isInterrupted && <span className="sr-only">interrupted</span>}
          </div>
        );
      })}
    </nav>
  );
}
