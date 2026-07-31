"use client";

import Link from "next/link";

import { Card } from "@/ui/card";
import { cn } from "@/lib/utils";

import { useCase } from "./case-shell";
import { CaseLatestReview } from "./case-latest-review";
import { BeliefUpdatesPanel } from "./belief-updates-panel";
import { FounderConstraintsPanel } from "./founder-constraints-panel";
import { ValidationProgressChecklist } from "./validation-progress-checklist";

function clip(text: string, max = 110): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max - 1).trimEnd()}…`;
}

export function CaseOverview() {
  const {
    workspaceId,
    data,
    overview,
    overviewLoading,
    overviewError,
    refetchOverview,
    openLogInterview,
    openAddEvidence,
    openStartExperiment,
  } = useCase();

  const base = `/workspaces/${workspaceId}/validation`;
  const { assumptions, experiments, evidence, interviews } = data;

  const untested = assumptions.filter((a) => a.status === "untested" || a.status === "testing");
  const activeExperiment = experiments.find((e) => e.status === "active" || e.status === "planned");
  const latestEvidence = evidence[0];
  const latestInterview = interviews[0];

  return (
    <div className="space-y-8">
      <ValidationProgressChecklist
        workspaceId={workspaceId}
        overview={overview}
        isLoading={overviewLoading}
        isError={overviewError}
        onRetry={refetchOverview}
        onLogInterview={openLogInterview}
        onAddEvidence={openAddEvidence}
        onStartExperiment={openStartExperiment}
      />

      <CaseLatestReview workspaceId={workspaceId} />

      <BeliefUpdatesPanel workspaceId={workspaceId} assumptions={assumptions} />

      <FounderConstraintsPanel workspaceId={workspaceId} />

      <section aria-labelledby="case-summary-heading" className="space-y-3">
        <h2 id="case-summary-heading" className="font-sans text-section font-semibold text-ink">
          Case ledger
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          <LedgerLink
            href={`${base}/assumptions`}
            title="Assumptions"
            count={assumptions.length}
            preview={
              untested[0]
                ? clip(untested[0].statement)
                : assumptions[0]
                  ? clip(assumptions[0].statement)
                  : "Map what must be true before a review."
            }
            meta={
              assumptions.length
                ? `${untested.length} still untested`
                : "Nothing tracked yet"
            }
          />
          <LedgerLink
            href={`${base}/evidence`}
            title="Evidence"
            count={evidence.length}
            preview={
              latestEvidence
                ? clip(latestEvidence.content)
                : "Log interviews, research, and proof."
            }
            meta={
              latestEvidence
                ? latestEvidence.type.replaceAll("_", " ")
                : "Nothing logged yet"
            }
          />
          <LedgerLink
            href={`${base}/experiments`}
            title="Experiments"
            count={experiments.length}
            preview={
              activeExperiment
                ? clip(activeExperiment.title)
                : "Run one falsifiable proof step this week."
            }
            meta={
              activeExperiment
                ? activeExperiment.status === "active"
                  ? "In progress"
                  : "Planned"
                : "Nothing running"
            }
          />
          <LedgerLink
            href={`${base}/interviews`}
            title="Interviews"
            count={interviews.length}
            preview={
              latestInterview
                ? clip(latestInterview.notes || latestInterview.person_label)
                : "Capture conversations that test demand."
            }
            meta={
              latestInterview
                ? latestInterview.person_label
                : "No conversations yet"
            }
          />
        </ul>
      </section>
    </div>
  );
}

function LedgerLink({
  href,
  title,
  count,
  preview,
  meta,
}: {
  href: string;
  title: string;
  count: number;
  preview: string;
  meta: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className={cn(
          "block rounded-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta",
        )}
      >
        <Card className="h-full p-4 transition-colors hover:bg-paper-2/60">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-sans text-sm font-semibold text-ink">{title}</h3>
            <span className="font-mono text-xs tabular-nums text-ink-subtle">{count}</span>
          </div>
          <p className="mt-2 line-clamp-2 font-sans text-sm text-ink">{preview}</p>
          <p className="mt-2 font-sans text-xs text-ink-muted">{meta}</p>
        </Card>
      </Link>
    </li>
  );
}
