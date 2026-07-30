"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";

import {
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

type EvidenceFamily = "interviews" | "notes" | "research" | "other";

const FAMILY_ORDER: EvidenceFamily[] = ["research", "interviews", "notes", "other"];

const FAMILY_LABEL: Record<EvidenceFamily, string> = {
  research: "Research",
  interviews: "Interviews",
  notes: "Notes & metrics",
  other: "Other",
};

function evidenceFamily(type: string): EvidenceFamily {
  if (isCompetitorEvidenceType(type)) return "research";
  if (type === "interview_quote") return "interviews";
  if (type === "founder_note" || type === "experiment_metric" || type === "loi" || type === "payment") {
    return "notes";
  }
  return "other";
}

export function EvidenceLog({
  evidence,
  showHeading = true,
}: {
  evidence: Evidence[];
  showHeading?: boolean;
}) {
  const grouped = useMemo(() => {
    const buckets = new Map<EvidenceFamily, Evidence[]>();
    for (const item of evidence) {
      const family = evidenceFamily(item.type);
      const list = buckets.get(family) ?? [];
      list.push(item);
      buckets.set(family, list);
    }
    return FAMILY_ORDER.filter((family) => (buckets.get(family)?.length ?? 0) > 0).map(
      (family) => ({ family, items: buckets.get(family)! }),
    );
  }, [evidence]);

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
        <div className={cn("space-y-8", showHeading && "mt-4")}>
          {grouped.map(({ family, items }) => (
            <div key={family}>
              {grouped.length > 1 ? (
                <h3 className="mb-3 font-sans text-meta font-medium uppercase tracking-[0.12em] text-ink-subtle">
                  {FAMILY_LABEL[family]}
                </h3>
              ) : null}
              <ul className="space-y-3">
                {items.map((item) => {
                  const parsedCompetitor = isCompetitorEvidenceType(item.type)
                    ? parseCompetitorEvidenceContent(item.content)
                    : null;

                  return (
                    <li
                      key={item.id}
                      className="rounded-ui border border-rule-soft bg-card px-4 py-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="default">
                          {EVIDENCE_TYPE_LABEL[item.type] ?? item.type.replaceAll("_", " ")}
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
            </div>
          ))}
        </div>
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
