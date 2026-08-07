"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

import {
  EVIDENCE_TYPE_LABEL,
  EVIDENCE_TYPE_STYLE,
  isCompetitorEvidenceType,
  parseCompetitorEvidenceContent,
} from "@/features/validation/competitor-evidence";
import { CompetitorIntelCards } from "@/features/validation/competitor-intel-cards";
import { EMPTY_COPY } from "@/features/run/run-page-copy";
import type {
  Assumption,
  Evidence,
  Experiment,
  InterviewNote,
} from "@/lib/api/workspaces";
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
  assumptions = [],
  interviews = [],
  experiments = [],
  workspaceId,
  showHeading = true,
  focusEvidenceId,
  filterAssumptionId,
  filterInterviewId,
  filterExperimentId,
}: {
  evidence: Evidence[];
  assumptions?: Assumption[];
  interviews?: InterviewNote[];
  experiments?: Experiment[];
  workspaceId?: string;
  showHeading?: boolean;
  focusEvidenceId?: string | null;
  filterAssumptionId?: string | null;
  filterInterviewId?: string | null;
  filterExperimentId?: string | null;
}) {
  const filtered = useMemo(() => {
    return evidence.filter((item) => {
      if (filterAssumptionId && !item.assumption_ids.includes(filterAssumptionId)) {
        return false;
      }
      if (filterInterviewId && item.interview_id !== filterInterviewId) return false;
      if (filterExperimentId && item.experiment_id !== filterExperimentId) return false;
      return true;
    });
  }, [evidence, filterAssumptionId, filterInterviewId, filterExperimentId]);

  const grouped = useMemo(() => {
    const buckets = new Map<EvidenceFamily, Evidence[]>();
    for (const item of filtered) {
      const family = evidenceFamily(item.type);
      const list = buckets.get(family) ?? [];
      list.push(item);
      buckets.set(family, list);
    }
    return FAMILY_ORDER.filter((family) => (buckets.get(family)?.length ?? 0) > 0).map(
      (family) => ({ family, items: buckets.get(family)! }),
    );
  }, [filtered]);

  const assumptionById = useMemo(
    () => new Map(assumptions.map((a) => [a.id, a])),
    [assumptions],
  );
  const interviewById = useMemo(
    () => new Map(interviews.map((i) => [i.id, i])),
    [interviews],
  );
  const experimentById = useMemo(
    () => new Map(experiments.map((e) => [e.id, e])),
    [experiments],
  );

  return (
    <section aria-labelledby={showHeading ? "evidence-heading" : undefined}>
      {showHeading ? (
        <h2 id="evidence-heading" className="font-sans text-section font-semibold text-ink">
          Evidence log
        </h2>
      ) : null}
      {filtered.length === 0 ? (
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
                  const interview = item.interview_id
                    ? interviewById.get(item.interview_id)
                    : null;
                  const experiment = item.experiment_id
                    ? experimentById.get(item.experiment_id)
                    : null;

                  return (
                    <li
                      key={item.id}
                      id={`evidence-${item.id}`}
                      className={cn(
                        "rounded-ui border border-rule-soft bg-card px-4 py-4",
                        focusEvidenceId === item.id && "ring-2 ring-accent/40",
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex rounded-ui border px-2 py-0.5 font-sans text-xs font-medium",
                            EVIDENCE_TYPE_STYLE[item.type] ??
                              "bg-paper-2 text-ink-muted border-rule-soft",
                          )}
                        >
                          {EVIDENCE_TYPE_LABEL[item.type] ?? item.type.replaceAll("_", " ")}
                        </span>
                        <Badge variant="default">{item.strength}</Badge>
                        {item.source ? (
                          <span className="font-sans text-xs text-ink-muted">
                            {item.source}
                          </span>
                        ) : null}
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
                      {workspaceId ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {item.assumption_ids.map((id) => {
                            const assumption = assumptionById.get(id);
                            if (!assumption) return null;
                            return (
                              <Link
                                key={id}
                                href={`/workspaces/${workspaceId}/validation/assumptions?assumption=${encodeURIComponent(id)}`}
                                className="rounded-ui border border-rule-soft bg-paper-2 px-2 py-1 font-sans text-xs text-ink-muted hover:text-ink"
                              >
                                {assumption.statement.length > 40
                                  ? `${assumption.statement.slice(0, 37)}…`
                                  : assumption.statement}
                              </Link>
                            );
                          })}
                          {interview ? (
                            <Link
                              href={`/workspaces/${workspaceId}/validation/interviews?interview=${encodeURIComponent(interview.id)}`}
                              className="rounded-ui border border-rule-soft bg-paper-2 px-2 py-1 font-sans text-xs text-ink-muted hover:text-ink"
                            >
                              Interview · {interview.person_label}
                            </Link>
                          ) : null}
                          {experiment ? (
                            <Link
                              href={`/workspaces/${workspaceId}/validation/experiments?experiment=${encodeURIComponent(experiment.id)}`}
                              className="rounded-ui border border-rule-soft bg-paper-2 px-2 py-1 font-sans text-xs text-ink-muted hover:text-ink"
                            >
                              Experiment · {experiment.title.slice(0, 32)}
                            </Link>
                          ) : null}
                        </div>
                      ) : null}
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
