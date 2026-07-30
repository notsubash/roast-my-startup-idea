import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Shared error-state shell (Phase 4). Title + optional lead + one recovery action.
 * Use for full-region query/load failures; prefer toasts for mutation failures.
 */
export function ErrorState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "border border-dashed border-fail/40 bg-paper-2 p-8 text-center md:p-10",
        className,
      )}
    >
      <p className="font-sans text-section font-semibold text-ink">{title}</p>
      {description ? (
        <p className="mt-2 font-sans text-meta text-ink-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-6 flex flex-col items-center gap-3">{action}</div> : null}
    </div>
  );
}
