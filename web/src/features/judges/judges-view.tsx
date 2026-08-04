"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { PostRoastHandoff } from "@/features/judges/post-roast-handoff";
import { ReadinessGateModal } from "@/features/judges/readiness-gate-modal";
import { EMPTY_COPY } from "@/features/run/run-page-copy";
import { ApiError } from "@/lib/api/client";
import { createRun } from "@/lib/api/runs";
import { parseApiDetail } from "@/lib/api/types-helpers";
import { loadAdvancedSettings } from "@/lib/settings/advanced-settings";
import {
  getReadiness,
  getRunHandoff,
  getWorkspace,
  listWorkspaceRuns,
  readinessBriefing,
  workspaceQueryKey,
} from "@/lib/api/workspaces";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { EmptyState } from "@/ui/empty-state";
import { ErrorState } from "@/ui/error-state";
import { Skeleton } from "@/ui/skeleton";

export function JudgesView({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const [gateOpen, setGateOpen] = useState(false);
  const [briefing, setBriefing] = useState<string | null>(null);

  const workspaceQuery = useQuery({
    queryKey: workspaceQueryKey(workspaceId),
    queryFn: () => getWorkspace(workspaceId),
  });

  const runsQuery = useQuery({
    queryKey: ["workspace", workspaceId, "runs"],
    queryFn: () => listWorkspaceRuns(workspaceId),
  });

  const readinessQuery = useQuery({
    queryKey: ["workspace", workspaceId, "readiness"],
    queryFn: () => getReadiness(workspaceId),
    enabled: gateOpen,
  });

  const latestRunId = runsQuery.data?.runs.find((run) => run.status === "completed")
    ?.run_id;
  const handoffQuery = useQuery({
    queryKey: ["run", latestRunId, "handoff"],
    queryFn: () => getRunHandoff(latestRunId!),
    enabled: Boolean(latestRunId),
  });

  const briefingMutation = useMutation({
    mutationFn: () => readinessBriefing(workspaceId),
    onSuccess: (data) => setBriefing(data.briefing),
    onError: () => toast.error("Could not load readiness briefing"),
  });

  const launchMutation = useMutation({
    mutationFn: async (readinessOverride: boolean) => {
      const { model_runtime, max_debate_rounds, enable_web_search, enable_project_memory } =
        loadAdvancedSettings();
      // Always refetch — cached runs can miss a just-completed parent.
      const { runs } = await listWorkspaceRuns(workspaceId);
      const parent_run_id = runs.find((run) => run.status === "completed")?.run_id;
      return createRun({
        workspace_id: workspaceId,
        readiness_override: readinessOverride,
        model_runtime,
        max_debate_rounds,
        enable_web_search,
        enable_project_memory,
        ...(parent_run_id ? { parent_run_id } : {}),
      });
    },
    onSuccess: (data) => {
      setGateOpen(false);
      router.push(`/run/${data.run_id}`);
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? parseApiDetail(error.body) : "Could not start review";
      toast.error(message ?? "Could not start review");
    },
  });

  const workingName =
    workspaceQuery.data?.current_version.worksheet.working_name ?? "Workspace";

  if (workspaceQuery.isLoading) {
    return <Skeleton className="h-48 w-full" />;
  }

  if (workspaceQuery.isError || !workspaceQuery.data) {
    return (
      <ErrorState
        title="Could not load workspace"
        description="Check your connection and try again."
        action={
          <Button type="button" variant="outline" onClick={() => void workspaceQuery.refetch()}>
            Retry
          </Button>
        }
      />
    );
  }

  const readiness = readinessQuery.data ?? null;

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="font-sans text-meta font-semibold uppercase tracking-widest text-cta">
          Reviews
        </p>
        <h1 className="font-sans text-display-home font-semibold tracking-tight text-ink">{workingName}</h1>
        <p className="max-w-prose font-sans text-body text-ink-muted">
          Start a review when the case is ready. Recommended follow-ups land on Case evidence.
        </p>
      </header>

      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-sans text-sm font-semibold text-ink">Ready for review?</p>
          <p className="mt-1 font-sans text-sm text-ink-muted">
            We check pitch structure and evidence before the panel runs.
          </p>
        </div>
        <Button type="button" onClick={() => setGateOpen(true)}>
          Start review
        </Button>
      </Card>

      <section className="space-y-3">
        <h2 className="font-sans text-section font-semibold text-ink">Past reviews</h2>
        {runsQuery.isLoading ? <Skeleton className="h-24 w-full" /> : null}
        {runsQuery.isError ? (
          <ErrorState
            title="Could not load past reviews"
            description="Check your connection and try again."
            action={
              <Button type="button" variant="outline" onClick={() => void runsQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : null}
        {runsQuery.data && runsQuery.data.runs.length === 0 ? (
          <EmptyState
            title="No reviews yet"
            description={EMPTY_COPY.reviews}
          />
        ) : null}
        <ul className="space-y-2">
          {(runsQuery.data?.runs ?? []).map((run) => (
            <li key={run.run_id}>
              <Link
                href={`/run/${run.run_id}`}
                className="flex min-h-11 flex-wrap items-center justify-between gap-2 border border-rule-soft bg-card px-4 py-3 transition-colors hover:border-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
              >
                <div>
                  <p className="font-sans text-sm font-medium text-ink">{run.idea_preview}</p>
                  <p className="font-mono text-xs text-ink-subtle">
                    Run {run.run_id.slice(0, 8)} · v{run.version}
                  </p>
                </div>
                <Badge variant={run.status === "completed" ? "pass" : "default"}>
                  {run.status}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {handoffQuery.isLoading && latestRunId ? (
        <Skeleton className="h-32 w-full" aria-label="Loading Case handoff" />
      ) : null}

      {handoffQuery.isError ? (
        <ErrorState
          title="Could not load Case handoff"
          description="Recommended follow-ups could not be loaded."
          action={
            <Button type="button" variant="outline" onClick={() => void handoffQuery.refetch()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {handoffQuery.data && latestRunId && handoffQuery.data.items.length > 0 ? (
        <PostRoastHandoff
          key={latestRunId}
          workspaceId={workspaceId}
          runId={latestRunId}
          items={handoffQuery.data.items}
        />
      ) : null}

      <ReadinessGateModal
        open={gateOpen}
        onOpenChange={(open) => {
          if (!open) setBriefing(null);
          setGateOpen(open);
        }}
        readiness={readiness}
        readinessLoading={gateOpen && readinessQuery.isLoading}
        readinessError={readinessQuery.isError}
        onRetryReadiness={() => void readinessQuery.refetch()}
        briefing={briefing}
        briefingLoading={briefingMutation.isPending}
        onFetchBriefing={() => briefingMutation.mutate()}
        onLaunch={(override) => launchMutation.mutate(override)}
        launching={launchMutation.isPending}
      />
    </div>
  );
}
