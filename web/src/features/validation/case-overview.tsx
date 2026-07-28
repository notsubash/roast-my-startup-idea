"use client";

import Link from "next/link";

import { Button } from "@/ui/button";
import { Card } from "@/ui/card";

import { useCase } from "./case-shell";
import { ValidationProgressChecklist } from "./validation-progress-checklist";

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

  const activeExperiment = experiments.find((e) => e.status === "active" || e.status === "planned");
  const recentEvidence = evidence.slice(0, 2);
  const topAssumptions = assumptions.slice(0, 3);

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
              topAssumptions.length
                ? topAssumptions.map((a) => a.statement).join(" · ")
                : "Map what must be true before a review."
            }
          />
          <LedgerLink
            href={`${base}/evidence`}
            title="Evidence"
            count={evidence.length}
            preview={
              recentEvidence.length
                ? recentEvidence.map((e) => e.type.replaceAll("_", " ")).join(" · ")
                : "Log interviews, research, and proof."
            }
          />
          <LedgerLink
            href={`${base}/experiments`}
            title="Experiments"
            count={experiments.length}
            preview={
              activeExperiment
                ? activeExperiment.title
                : "Run one falsifiable proof step this week."
            }
          />
          <LedgerLink
            href={`${base}/interviews`}
            title="Interviews"
            count={interviews.length}
            preview={
              interviews.length
                ? `${interviews[0]?.person_label ?? "Recent notes"}`
                : "Capture conversations that test demand."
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
}: {
  href: string;
  title: string;
  count: number;
  preview: string;
}) {
  return (
    <li>
      <Card className="p-4 transition-colors hover:bg-paper-2/60">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-sans text-sm font-semibold text-ink">{title}</h3>
          <span className="font-mono text-xs tabular-nums text-ink-subtle">{count}</span>
        </div>
        <p className="mt-2 line-clamp-2 font-sans text-sm text-ink-muted">{preview}</p>
        <Button asChild variant="ghost" size="sm" className="mt-3 -ml-2">
          <Link href={href}>Open {title.toLowerCase()}</Link>
        </Button>
      </Card>
    </li>
  );
}
