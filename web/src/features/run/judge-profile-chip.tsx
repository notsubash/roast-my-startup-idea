import { JUDGE_META } from "@/lib/sse/judges";
import { judgeStanceLabel, STANCE_CLASS } from "@/lib/sse/judge-stance";
import type { JudgeId, VerdictLabel } from "@/lib/sse/types";
import { cn } from "@/lib/utils";

export { judgeStanceLabel } from "@/lib/sse/judge-stance";

export function JudgeProfileChip({
  judgeId,
  verdict,
  showStance = true,
  showRole = false,
  className,
}: {
  judgeId: JudgeId;
  verdict?: VerdictLabel;
  /** Hide stance until a real verdict exists (loading/failed). */
  showStance?: boolean;
  /** Show role prose under the chip row. */
  showRole?: boolean;
  className?: string;
}) {
  const meta = JUDGE_META[judgeId];

  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 font-sans text-sm font-semibold text-ink">
          <span className={cn("size-2 shrink-0 rounded-full", meta.dotClass)} aria-hidden />
          <span>{meta.name}</span>
          <span className="font-normal text-ink-subtle" aria-hidden>
            ·
          </span>
          <span className="font-normal text-ink-muted">{meta.lensTag}</span>
        </span>
        {showStance && verdict ? (
          <span
            className={cn(
              "inline-block rounded-ui border px-2 py-0.5 font-sans text-xs font-medium uppercase tracking-wide",
              STANCE_CLASS[verdict],
            )}
          >
            {judgeStanceLabel(verdict)}
          </span>
        ) : null}
      </div>
      {showRole ? (
        <p className="font-sans text-xs leading-snug text-ink-muted">{meta.role}</p>
      ) : null}
    </div>
  );
}
