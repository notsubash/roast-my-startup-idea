"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";

import type { CompetitorIntelItem } from "@/lib/api/workspaces";
import { cn } from "@/lib/utils";

type CompetitorIntelCardsProps = {
  title?: string;
  rows: CompetitorIntelItem[];
  overallGap?: string;
  className?: string;
  compact?: boolean;
};

/** Scan packet: overall gap first, then per-competitor rows with inline sources. */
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
      {title ? <p className="font-sans text-sm font-semibold text-ink">{title}</p> : null}

      {overallGap ? (
        <div className="rounded-ui border border-cta/30 bg-cta/5 px-4 py-3">
          <p className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-cta">
            Overall gap
          </p>
          <p className="mt-1.5 font-sans text-sm font-medium leading-relaxed text-ink">
            {overallGap}
          </p>
        </div>
      ) : null}

      <ul className="space-y-2">
        {rows.map((row) => (
          <CompetitorRow key={row.competitor} row={row} compact={compact} />
        ))}
      </ul>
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
  const long = (row.positioning?.length ?? 0) > 220;
  const [open, setOpen] = useState(!compact || !long);
  const positioning = row.positioning?.trim() ?? "";
  const preview =
    compact && long && !open ? `${positioning.slice(0, 220).trimEnd()}…` : positioning;

  return (
    <li className="rounded-ui border border-rule-soft bg-card px-3 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {row.source_url ? (
          <a
            href={row.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1.5 font-sans text-sm font-semibold text-ink hover:text-cta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
          >
            <span className="truncate">{row.competitor}</span>
            <ExternalLink className="size-3.5 shrink-0 text-ink-subtle" aria-hidden />
            <span className="sr-only">(opens in new tab)</span>
          </a>
        ) : (
          <h3 className="font-sans text-sm font-semibold text-ink">{row.competitor}</h3>
        )}
        {row.source_title && row.source_url ? (
          <span className="max-w-[14rem] truncate font-sans text-xs text-ink-subtle">
            {row.source_title}
          </span>
        ) : null}
      </div>

      {row.gap_vs_us ? (
        <p className="mt-2 font-sans text-sm leading-relaxed text-ink">
          <span className="font-medium">Gap vs us:</span>{" "}
          <span className="text-ink-muted">{row.gap_vs_us}</span>
        </p>
      ) : null}

      {preview ? (
        <p className="mt-2 font-sans text-sm leading-relaxed text-ink-muted">{preview}</p>
      ) : null}

      {!row.source_url ? (
        <p className="mt-2 font-sans text-xs text-ink-muted">No source matched — verify manually.</p>
      ) : null}

      {compact && long ? (
        <button
          type="button"
          className="mt-2 inline-flex min-h-9 items-center gap-1 font-sans text-xs font-semibold text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Show less" : "Show more"}
          <ChevronDown
            className={cn("size-3.5 transition-transform", open && "rotate-180")}
            aria-hidden
          />
        </button>
      ) : null}
    </li>
  );
}
