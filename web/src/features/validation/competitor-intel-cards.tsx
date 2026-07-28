"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

import type { CompetitorIntelItem } from "@/lib/api/workspaces";
import { Badge } from "@/ui/badge";
import { cn } from "@/lib/utils";

function signalBadgeVariant(
  strength: CompetitorIntelItem["signal_strength"],
): "pass" | "conditional" | "default" {
  if (strength === "strong") return "pass";
  if (strength === "weak") return "conditional";
  return "default";
}

type CompetitorIntelCardsProps = {
  title?: string;
  rows: CompetitorIntelItem[];
  overallGap?: string;
  className?: string;
  compact?: boolean;
};

export function CompetitorIntelCards({
  title,
  rows,
  overallGap,
  className,
  compact = false,
}: CompetitorIntelCardsProps) {
  if (!rows.length) return null;

  return (
    <div className={cn("space-y-3", className)}>
      {title ? (
        <p className="font-sans text-sm font-semibold text-ink">{title}</p>
      ) : null}
      <ul className="divide-y divide-rule-soft border-y border-rule-soft">
        {rows.map((row) => (
          <CompetitorRow key={row.competitor} row={row} compact={compact} />
        ))}
      </ul>
      {overallGap ? (
        <div className="rounded-ui border border-rule-soft bg-paper-2 px-4 py-3">
          <p className="font-sans text-xs font-medium uppercase tracking-wide text-ink-subtle">
            Overall gap
          </p>
          <p className="mt-1 font-sans text-sm leading-relaxed text-ink">{overallGap}</p>
        </div>
      ) : null}
    </div>
  );
}

function CompetitorRow({
  row,
  compact,
}: {
  row: CompetitorIntelItem;
  compact: boolean;
}) {
  const long = (row.positioning?.length ?? 0) + (row.gap_vs_us?.length ?? 0) > 220;
  const [open, setOpen] = useState(!compact || !long);

  return (
    <li className={cn(compact ? "py-3" : "py-4")}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-sans text-sm font-semibold text-ink">{row.competitor}</h3>
        <Badge variant={signalBadgeVariant(row.signal_strength)}>{row.signal_strength}</Badge>
      </div>
      {open ? (
        <div className="mt-2 space-y-2">
          <p className="font-sans text-sm leading-relaxed text-ink-muted">{row.positioning}</p>
          {row.gap_vs_us ? (
            <p className="font-sans text-sm leading-relaxed text-ink-muted">
              <span className="font-medium text-ink">Gap vs us:</span> {row.gap_vs_us}
            </p>
          ) : null}
          {row.source_url ? (
            <a
              href={row.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block font-sans text-sm font-medium text-cta hover:underline"
            >
              {row.source_title ?? row.source_url}
            </a>
          ) : (
            <p className="font-sans text-xs text-ink-muted">No source matched — verify manually.</p>
          )}
        </div>
      ) : (
        <p className="mt-2 line-clamp-2 font-sans text-sm leading-relaxed text-ink-muted">
          {row.positioning}
        </p>
      )}
      {long ? (
        <button
          type="button"
          className="mt-2 inline-flex min-h-9 items-center gap-1 font-sans text-xs font-semibold text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Collapse" : "Expand"}
          <ChevronDown
            className={cn("size-3.5 transition-transform", open && "rotate-180")}
            aria-hidden
          />
        </button>
      ) : null}
    </li>
  );
}
