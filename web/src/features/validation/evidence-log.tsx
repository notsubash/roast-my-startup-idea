"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

import {
  EVIDENCE_STRENGTH_LABEL,
  EVIDENCE_TYPE_LABEL,
  isCompetitorEvidenceType,
  parseCompetitorEvidenceContent,
} from "@/features/validation/competitor-evidence";
import { CompetitorIntelCards } from "@/features/validation/competitor-intel-cards";
import { EMPTY_COPY } from "@/features/run/run-page-copy";
import type { Evidence } from "@/lib/api/workspaces";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { EmptyState } from "@/ui/empty-state";

function strengthTone(strength: string): "pass" | "conditional" | "default" {
  if (strength === "strong") return "pass";
  if (strength === "weak" || strength === "anecdotal") return "conditional";
  return "default";
}

export function EvidenceLog({
  evidence,
  showHeading = true,
}: {
  evidence: Evidence[];
  showHeading?: boolean;
}) {
  return (
    <section aria-labelledby={showHeading ? "evidence-heading" : undefined}>
      {showHeading ? (
        <h2 id="evidence-heading" className="font-sans text-section font-semibold text-ink">
          Evidence log
        </h2>
      ) : null}
      {evidence.length === 0 ? (
        <EmptyState
          className="mt-3"
          title="No evidence yet"
          description={EMPTY_COPY.evidence}
        />
      ) : (
        <ul className={cn("divide-y divide-rule-soft border-y border-rule-soft", showHeading && "mt-4")}>
          {evidence.map((item) => {
            const parsedCompetitor = isCompetitorEvidenceType(item.type)
              ? parseCompetitorEvidenceContent(item.content)
              : null;

            return (
              <li key={item.id} className="py-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="default">
                    {EVIDENCE_TYPE_LABEL[item.type] ?? item.type.replaceAll("_", " ")}
                  </Badge>
                  <Badge variant={strengthTone(item.strength)}>
                    {EVIDENCE_STRENGTH_LABEL[item.strength] ?? item.strength}
                  </Badge>
                </div>
                {parsedCompetitor ? (
                  <div className="mt-3">
                    <CompetitorIntelCards
                      title={parsedCompetitor.title}
                      rows={parsedCompetitor.rows}
                      overallGap={parsedCompetitor.overallGap}
                      compact
                    />
                  </div>
                ) : (
                  <EvidenceBody content={item.content} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function EvidenceBody({ content }: { content: string }) {
  const long = content.length > 280;
  const [open, setOpen] = useState(!long);
  const preview = long && !open ? `${content.slice(0, 280).trimEnd()}…` : content;

  return (
    <div className="mt-3">
      <p className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink">{preview}</p>
      {long ? (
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
    </div>
  );
}
