import { cn } from "@/lib/utils";

/** Phase 1: re-vote / appeal movement is argument change, not numeric progress. */
export function ScoreDeltaBadge({
  delta,
  animate = false,
}: {
  delta: number;
  animate?: boolean;
}) {
  if (delta === 0) {
    return (
      <span
        className="font-sans text-xs font-medium text-ink-muted"
        aria-label="Argument unchanged"
      >
        unchanged
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center border border-rule-soft bg-paper-2 px-1.5 py-0.5 font-sans text-xs font-semibold leading-none text-ink",
        animate && "animate-delta-pop",
      )}
      aria-label="Argument changed"
    >
      changed
    </span>
  );
}
