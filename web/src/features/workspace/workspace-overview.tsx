"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { NextStepHero } from "@/features/workspace/next-step-hero";
import { ValidationProgressSection } from "@/features/workspace/validation-progress-section";
import { WorkspaceActionBar } from "@/features/workspace/workspace-action-bar";
import {
  CONFIDENCE_DISPLAY,
  getValidationOverview,
  getWorkspace,
  validationOverviewQueryKey,
  workspaceQueryKey,
} from "@/lib/api/workspaces";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { ErrorState } from "@/ui/error-state";
import { Skeleton } from "@/ui/skeleton";
import {
  LIFECYCLE_LABEL,
  READINESS_LABEL,
} from "@/features/workspace/workspace-overview-labels";
import { useWorkspaceOverviewMutations } from "@/features/workspace/use-workspace-overview-mutations";

export function WorkspaceOverview({ workspaceId }: { workspaceId: string }) {
  const [coachNarrative, setCoachNarrative] = useState<string | null>(null);
  const [weeklyDigest, setWeeklyDigest] = useState<{
    summary: string;
    highlights: string[];
    open_questions: string[];
    evidence_count: number;
  } | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: workspaceQueryKey(workspaceId),
    queryFn: () => getWorkspace(workspaceId),
  });

  const overviewQuery = useQuery({
    queryKey: validationOverviewQueryKey(workspaceId),
    queryFn: () => getValidationOverview(workspaceId),
  });

  const workingName = data?.current_version.worksheet.working_name ?? "workspace";

  const mutations = useWorkspaceOverviewMutations(workspaceId, workingName);

  const coachMutation = {
    ...mutations.coachMutation,
    mutate: () =>
      mutations.coachMutation.mutate(undefined, {
        onSuccess: (res) => {
          setCoachNarrative(res.narrative);
        },
      }),
  };

  const weeklyMutation = {
    ...mutations.weeklyMutation,
    mutate: () =>
      mutations.weeklyMutation.mutate(undefined, {
        onSuccess: (res) => setWeeklyDigest(res),
      }),
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Workspace unavailable"
        description="Workspace not found or the API is unavailable."
        action={
          <Button type="button" variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        }
      />
    );
  }

  const { workspace, current_version } = data;
  const ws = current_version.worksheet;
  const overview = overviewQuery.data;
  // problem_evidence needs interview/quote; competition_moat needs research or tested assumption
  const hasEvidence =
    overview?.checklist.items.some(
      (item) => item.completed && item.stage === "problem_evidence",
    ) ?? false;

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="font-sans text-meta font-semibold uppercase tracking-widest text-cta">Case</p>
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="default">
            {LIFECYCLE_LABEL[workspace.lifecycle] ?? workspace.lifecycle}
          </Badge>
          <span className="font-sans text-meta text-ink-muted">
            Version {current_version.version}
          </span>
          {overview && (
            <Badge
              variant={
                overview.readiness.level === "ready"
                  ? "pass"
                  : overview.readiness.level === "speculative"
                    ? "conditional"
                    : "fail"
              }
            >
              {READINESS_LABEL[overview.readiness.level] ?? overview.readiness.level}
            </Badge>
          )}
        </div>

        <h1 className="font-sans text-display-home font-semibold tracking-tight text-ink md:text-display-md">
          {ws.working_name}
        </h1>

        <NextStepHero
          workspaceId={workspaceId}
          lifecycle={workspace.lifecycle}
          overview={overview}
          overviewLoading={overviewQuery.isLoading}
          overviewError={overviewQuery.isError}
          coachNarrative={coachNarrative}
          onRetryOverview={() => void overviewQuery.refetch()}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-prose font-sans text-body text-ink-muted">{ws.audience}</p>
          <WorkspaceActionBar
            coachMutation={coachMutation}
            exportMarkdownMutation={mutations.exportMarkdownMutation}
            exportBriefMutation={mutations.exportBriefMutation}
            weeklyMutation={hasEvidence ? weeklyMutation : null}
          />
        </div>

        {overviewQuery.isLoading && (
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-6 w-24" />
          </div>
        )}
        {overview && (
          <div className="flex flex-wrap gap-2">
            {overview.confidence.chips.map((chip) => (
              <Badge key={chip.dimension} variant="default" title={chip.drivers.join("; ")}>
                {chip.dimension}: {CONFIDENCE_DISPLAY[chip.label] ?? chip.label}
              </Badge>
            ))}
          </div>
        )}
      </header>

      {overview && (
        <ValidationProgressSection workspaceId={workspaceId} items={overview.checklist.items} />
      )}

      {weeklyDigest && (
        <section aria-labelledby="weekly-review-heading">
          <h2 id="weekly-review-heading" className="font-sans text-section font-semibold text-ink">
            Weekly review
          </h2>
          <Card className="mt-3 space-y-3 p-5 font-sans text-body text-ink">
            <p>{weeklyDigest.summary}</p>
            {weeklyDigest.highlights.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">
                {weeklyDigest.highlights.map((h, i) => (
                  <li key={`${i}-${h.slice(0, 32)}`}>{h}</li>
                ))}
              </ul>
            )}
            {weeklyDigest.open_questions.length > 0 && (
              <p className="text-sm text-ink-muted">
                <span className="font-medium text-ink">Open questions: </span>
                {weeklyDigest.open_questions.join(" · ")}
              </p>
            )}
            <p className="text-meta text-ink-subtle">
              {weeklyDigest.evidence_count} evidence item(s) in the last 7 days
            </p>
          </Card>
        </section>
      )}

      <section aria-labelledby="case-summary-heading">
        <h2 id="case-summary-heading" className="font-sans text-section font-semibold text-ink">
          Case summary
        </h2>
        <Card className="mt-3 p-5">
          <dl className="space-y-4 font-sans text-body">
            <div>
              <dt className="text-meta font-semibold uppercase tracking-wide text-ink-subtle">
                Problem
              </dt>
              <dd className="mt-1 text-ink">{ws.problem_statement}</dd>
            </div>
            <div>
              <dt className="text-meta font-semibold uppercase tracking-wide text-ink-subtle">
                Solution
              </dt>
              <dd className="mt-1 text-ink">{ws.solution_statement}</dd>
            </div>
          </dl>
        </Card>
      </section>
    </div>
  );
}
