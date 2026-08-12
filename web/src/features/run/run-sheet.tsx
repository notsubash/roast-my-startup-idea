"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import { EditorialContainer } from "@/components/app-shell";
import { resolveExportIdea } from "@/lib/format/run-idea";
import {
  appealBaselineVerdicts,
  deriveTargetJudgesForEvidence,
  findDuplicateEvidenceJudges,
} from "@/lib/appeal/coaching";
import { ApiError } from "@/lib/api/client";
import { getRunStatus, resynthesizeRun, runPanelQueryKey } from "@/lib/api/runs";
import { heatCtaClass } from "@/lib/cta-classes";
import { parseConfidenceFromStructuredSynthesis } from "@/lib/confidence/confidence";
import {
  deriveExperiment,
  resolveExperimentStatus,
  type ExperimentStatus,
} from "@/lib/experiment/experiment";
import { JUDGE_ORDER } from "@/lib/sse/types";
import { useRunStream } from "@/lib/sse/use-run-stream";
import type { LensUniquenessAssessment } from "@/lib/lens/lens-quality";
import type { RunStatus, Verdict, AppealResult } from "@/lib/sse/types";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { ErrorState } from "@/ui/error-state";
import { Skeleton } from "@/ui/skeleton";
import { DisclosureChevron } from "@/ui/disclosure-chevron";

import { DebateConsequenceBlock } from "./debate-consequence-block";
import { DebateTimeline } from "./debate-timeline";
import { DebateTranscript } from "./debate-transcript";
import { AppealSection, responseToAppeal } from "../appeal/appeal-section";
import { CompleteExperimentModal } from "../appeal/complete-experiment-modal";
import { PostRoastHandoff } from "@/features/judges/post-roast-handoff";
import { getRunHandoff } from "@/lib/api/workspaces";
import { VersionBadge, VersionComparison } from "../iteration/version-comparison";
import { ConfidenceBars } from "../iteration/confidence-bars";
import { JudgeColumn, JudgeColumnSkeleton } from "./judge-column";
import { JudgeEvidencePanel } from "./judge-evidence-panel";
import { JudgeScoreStrip } from "./judge-score-strip";
import { PhaseRail } from "./phase-rail";
import { RunControls } from "./run-controls";
import { collapsibleSummaryClass, RunContextBody, RunContextGroup } from "./run-context-group";
import { RunStatePanel } from "./run-state-panel";
import { SseReconnectBanner } from "./sse-reconnect-banner";
import { LatestImprovement } from "./latest-improvement";
import { PanelQualityDebugBadge } from "./panel-quality-debug";
import { RUN_PAGE_COPY, VERSION_COPY } from "./run-page-copy";
import {
  deriveWorkflowBrief,
  parseDecisionVerdictProse,
  parseStructuredSynthesis,
} from "./structured-synthesis";
import { VerdictCard } from "./verdict-card";
import { WorkflowBrief } from "./workflow-brief";
import { assessRevoteOutputQuality, type RevoteOutputQuality } from "./verdict-quality";

function RunHandoffMount({
  runId,
  workspaceId,
}: {
  runId: string;
  workspaceId: string;
}) {
  const handoffQuery = useQuery({
    queryKey: ["run", runId, "handoff"],
    queryFn: () => getRunHandoff(runId),
  });

  if (handoffQuery.isLoading) {
    return <Skeleton className="h-32 w-full" aria-label="Loading Case handoff" />;
  }
  if (!handoffQuery.data?.items.length) return null;

  return (
    <PostRoastHandoff
      key={runId}
      workspaceId={workspaceId}
      runId={runId}
      items={handoffQuery.data.items}
      compact
    />
  );
}

function isTerminalStatus(status: RunStatus): boolean {
  return status === "completed" || status === "failed" || status === "cancelled";
}

/** Prefer stream status; fall back to REST when SSE missed a terminal event. */
function effectiveStatus(streamStatus: RunStatus, restStatus: RunStatus): RunStatus {
  if (streamStatus === "connecting") return restStatus;
  if (isTerminalStatus(restStatus) && !isTerminalStatus(streamStatus))
    return restStatus;
  return streamStatus;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-10 w-full max-w-xl" />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-28" />
      </div>
      <Skeleton className="h-28 w-full" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  );
}

function RunSheetContent({
  runId,
  ideaPreview,
  idea,
  restStatus,
  refetchStatus,
  version,
  parentRunId,
  workspaceId,
  workingName,
}: {
  runId: string;
  ideaPreview: string;
  idea: string;
  restStatus: RunStatus;
  refetchStatus: () => void;
  version: number;
  parentRunId?: string | null;
  workspaceId?: string | null;
  workingName?: string | null;
}) {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const showQualityDebug = searchParams.get("debug") === "1";
  // Always start connecting so SSE replays persisted events on completed-run hydration.
  const stream = useRunStream(runId);

  const streamStatus = stream.status === "connecting" ? restStatus : stream.status;
  const status = effectiveStatus(streamStatus, restStatus);
  const hasAnyVerdict = JUDGE_ORDER.some(
    (id) => stream.judges[id].status === "revealed",
  );
  const awaitingReplay =
    restStatus === "completed" && !hasAnyVerdict && !stream.roastPanelComplete;
  const initialLoad = !stream.connected && !isTerminalStatus(restStatus);
  const showJudgeSkeletons = awaitingReplay || initialLoad;
  const revealedVerdicts = JUDGE_ORDER.map((id) => stream.judges[id].verdict).filter(
    (verdict): verdict is Verdict => verdict !== undefined,
  );
  const hasRevote = Object.keys(stream.revoteBaseline).length > 0;
  const revoteQuality = hasRevote
    ? assessRevoteOutputQuality(stream.revoteBaseline, revealedVerdicts)
    : null;
  const liveDebate = status === "running" && stream.phase === "debate";
  const [localAppeal, setLocalAppeal] = useState<AppealResult | null>(null);
  const [localResynth, setLocalResynth] = useState<{
    synthesis: string;
    structured: Record<string, unknown>;
  } | null>(null);
  const [resynthesizing, setResynthesizing] = useState(false);
  const [resynthesizeError, setResynthesizeError] = useState<string | null>(null);
  const [experimentModalOpen, setExperimentModalOpen] = useState(false);
  const [storedExperimentStatus, setStoredExperimentStatus] =
    useState<ExperimentStatus | null>(null);
  const [settledAtSeq, setSettledAtSeq] = useState<number | null>(null);
  const scrollToAppealOnSubmit = useRef(false);

  const appeal = stream.appeal ?? localAppeal;

  const decisionProse =
    appeal?.revisedSynthesis ?? localResynth?.synthesis ?? stream.synthesis;
  const decisionStructured =
    appeal?.revisedStructuredSynthesis ??
    localResynth?.structured ??
    stream.structuredSynthesis;
  const decisionVerdicts = appeal
    ? JUDGE_ORDER.map((id) => appeal.revisedByJudge[id]).filter(
        (verdict): verdict is Verdict => verdict !== undefined,
      )
    : revealedVerdicts;
  const showDecisionCard = Boolean(decisionProse || decisionStructured);
  const canResynthesize =
    status === "completed" &&
    !appeal &&
    Boolean(decisionProse) &&
    !parseStructuredSynthesis(decisionStructured);

  async function handleResynthesize() {
    if (resynthesizing) return;
    setResynthesizing(true);
    setResynthesizeError(null);
    try {
      const result = await resynthesizeRun(runId);
      setLocalResynth({
        synthesis: result.final_synthesis,
        structured: result.structured_synthesis,
      });
      void queryClient.invalidateQueries({ queryKey: ["run", runId, "handoff"] });
      void queryClient.invalidateQueries({ queryKey: runPanelQueryKey(runId) });
      toast.success("Structured verdict rebuilt");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? (() => {
              try {
                const parsed = JSON.parse(err.body) as { detail?: string };
                return parsed.detail || err.body;
              } catch {
                return err.body || "Rebuild failed";
              }
            })()
          : "Rebuild failed";
      setResynthesizeError(message);
    } finally {
      setResynthesizing(false);
    }
  }

  const replayDelayActive =
    status === "completed" && Boolean(stream.synthesis) && !appeal;
  useEffect(() => {
    if (!replayDelayActive) return;
    const seq = stream.lastSequence;
    const timer = window.setTimeout(() => setSettledAtSeq(seq), 400);
    return () => window.clearTimeout(timer);
  }, [replayDelayActive, stream.lastSequence]);
  const postRunReplaySettled =
    (status === "completed" && Boolean(stream.synthesis) && Boolean(appeal)) ||
    (replayDelayActive && settledAtSeq === stream.lastSequence);

  useEffect(() => {
    if (!scrollToAppealOnSubmit.current || !appeal) return;
    scrollToAppealOnSubmit.current = false;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document
          .getElementById("evidence-progress-heading")
          ?.focus({ preventScroll: true });
        document
          .getElementById("appeal-result-heading")
          ?.scrollIntoView({ behavior: "smooth" });
      });
    });
  }, [appeal]);

  const appealBaseline = useMemo(
    () => appealBaselineVerdicts(revealedVerdicts),
    [revealedVerdicts],
  );
  const duplicateEvidenceJudges = useMemo(
    () => findDuplicateEvidenceJudges(revealedVerdicts),
    [revealedVerdicts],
  );
  const workflowBrief = useMemo(
    () =>
      deriveWorkflowBrief(
        decisionProse,
        decisionStructured,
        decisionVerdicts,
      ),
    [decisionProse, decisionStructured, decisionVerdicts],
  );
  const experiment = useMemo(() => {
    const base = deriveExperiment(
      runId,
      decisionProse,
      decisionStructured,
      decisionVerdicts,
    );
    return resolveExperimentStatus(base, {
      hasAppeal: Boolean(appeal),
      storedStatus: storedExperimentStatus,
    });
  }, [
    runId,
    decisionProse,
    decisionStructured,
    decisionVerdicts,
    appeal,
    storedExperimentStatus,
  ]);
  const confidenceBefore = useMemo(() => {
    const structured =
      parseStructuredSynthesis(stream.structuredSynthesis) ??
      (stream.synthesis ? parseDecisionVerdictProse(stream.synthesis) : null);
    return structured?.confidence ?? null;
  }, [stream.structuredSynthesis, stream.synthesis]);
  const confidenceSnapshotBefore = useMemo(
    () => parseConfidenceFromStructuredSynthesis(stream.structuredSynthesis),
    [stream.structuredSynthesis],
  );
  const autoTargetJudges = useMemo(() => {
    if (experiment.sourceJudge) return [experiment.sourceJudge];
    return deriveTargetJudgesForEvidence(
      revealedVerdicts,
      workflowBrief.blocker ?? workflowBrief.problems[0] ?? null,
    );
  }, [
    experiment.sourceJudge,
    revealedVerdicts,
    workflowBrief.blocker,
    workflowBrief.problems,
  ]);
  const canSubmitEvidence =
    appealBaseline.length > 0 && !appeal && postRunReplaySettled;
  const evidenceReplayPending =
    status === "completed" &&
    appealBaseline.length > 0 &&
    !appeal &&
    !postRunReplaySettled;

  const evidenceLink = useMemo(() => {
    if (status !== "completed") return null;
    if (appeal) {
      return {
        href: "#appeal-result-heading",
        label: RUN_PAGE_COPY.viewEvidenceResult,
      };
    }
    if (appealBaseline.length > 0) {
      return {
        href: "#appeal-result-heading",
        label: RUN_PAGE_COPY.presentEvidence,
        useModal: true,
      };
    }
    return null;
  }, [status, appeal, appealBaseline.length]);

  const recoveryHref =
    workspaceId != null
      ? `/workspaces/${workspaceId}/validation`
      : status === "failed"
        ? "/workspaces/new"
        : undefined;

  const pageTitle = workingName?.trim() || ideaPreview;

  const judgeGrid = (
    <div className="grid min-h-[14rem] gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {showJudgeSkeletons
        ? JUDGE_ORDER.map((id) => <JudgeColumnSkeleton key={id} judgeId={id} />)
        : JUDGE_ORDER.map((id) => {
            const baseline = stream.revoteBaseline[id];
            const current = stream.judges[id].verdict;
            const scoreDelta =
              baseline && current ? current.score - baseline.score : undefined;
            return (
              <JudgeColumn
                key={id}
                judgeId={id}
                view={stream.judges[id]}
                animateStamp={stream.judges[id].status === "revealed"}
                scoreDelta={scoreDelta}
                scoreChangeReason={stream.revoteChangeReasons[id]}
                evidenceAskCollides={duplicateEvidenceJudges.has(id)}
                baselineVerdict={baseline}
              />
            );
          })}
    </div>
  );

  return (
    <>
      <header>
        {workspaceId ? (
          <Link
            href={`/workspaces/${workspaceId}/validation`}
            className="inline-flex min-h-9 items-center font-sans text-sm font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
          >
            ← {RUN_PAGE_COPY.backToCase}
          </Link>
        ) : (
          <Link
            href="/workspaces"
            className="inline-flex min-h-9 items-center font-sans text-sm font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
          >
            ← Ideas
          </Link>
        )}
        {workspaceId ? (
          <nav
            className="mt-4 font-sans text-sm text-ink-muted"
            aria-label="Breadcrumb"
          >
            <Link href={`/workspaces/${workspaceId}`} className="hover:text-ink">
              {workingName ?? "Workspace"}
            </Link>
            <span className="mx-2 text-ink-subtle">/</span>
            <Link href={`/workspaces/${workspaceId}/judges`} className="hover:text-ink">
              Judges
            </Link>
            <span className="mx-2 text-ink-subtle">/</span>
            <span className="text-ink">Run</span>
          </nav>
        ) : null}
        <p className="mt-4 font-sans text-meta font-semibold uppercase tracking-widest text-cta">
          {RUN_PAGE_COPY.reviewEyebrow}
        </p>
        <h1 className="mt-2 font-sans text-section font-semibold text-ink">
          {pageTitle}
        </h1>
        <p className="mt-2 font-mono text-xs text-ink-subtle">
          Run {runId}
          <VersionBadge version={version} parentRunId={parentRunId} className="ml-2" />
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <RunControls
            runId={runId}
            status={status}
            onCancelSettled={refetchStatus}
            exportInput={{
              idea: resolveExportIdea(runId, ideaPreview, idea),
              runId,
              judges: stream.judges,
              debateTurns: stream.debateTurns,
              synthesis: stream.synthesis,
              metrics: stream.metrics,
            }}
          />
        </div>
      </header>

      <div
        className="mt-8 space-y-6"
        aria-live="polite"
        aria-busy={status === "running" || status === "created"}
      >
        <PhaseRail phase={stream.phase} status={status} />
        <SseReconnectBanner reconnecting={stream.sseReconnecting} status={status} />
        <RunStatePanel
          status={status}
          phase={stream.phase}
          error={stream.error}
          cancelMessage={stream.cancelMessage}
          recoveryHref={recoveryHref}
          restoring={awaitingReplay}
        />

        {showDecisionCard ? (
          <div className="space-y-5">
            <VerdictCard
              synthesisProse={decisionProse}
              structuredSynthesis={decisionStructured}
              verdicts={decisionVerdicts}
              onResynthesize={canResynthesize ? handleResynthesize : undefined}
              resynthesizing={resynthesizing}
              resynthesizeError={resynthesizeError}
            />
          </div>
        ) : null}

        {status === "completed" ? (
          <WorkflowBrief
            synthesisProse={decisionProse}
            structuredSynthesis={decisionStructured}
            verdicts={decisionVerdicts}
            experiment={experiment}
            completed
            evidenceLink={evidenceLink}
            evidenceReplayPending={evidenceReplayPending}
            onCompleteExperiment={
              canSubmitEvidence
                ? () => {
                    setStoredExperimentStatus("in_progress");
                    setExperimentModalOpen(true);
                  }
                : undefined
            }
            runId={runId}
            workspaceId={workspaceId}
          />
        ) : showDecisionCard ? (
          <WorkflowBrief
            synthesisProse={stream.synthesis}
            structuredSynthesis={stream.structuredSynthesis}
            verdicts={revealedVerdicts}
            experiment={experiment}
            completed={false}
            runId={runId}
            workspaceId={workspaceId}
          />
        ) : null}

        {status === "completed" && workspaceId ? (
          <RunHandoffMount runId={runId} workspaceId={workspaceId} />
        ) : null}

        {status === "running" || status === "created" ? (
          <JudgeScoreStrip
            judges={stream.judges}
            revoteBaseline={stream.revoteBaseline}
          />
        ) : (
          <details className="group">
            <summary className={collapsibleSummaryClass}>
              <DisclosureChevron />
              <span>{RUN_PAGE_COPY.advancedModelOutput}</span>
            </summary>
            <div className="mt-4 space-y-4">
              <JudgeScoreStrip
                judges={stream.judges}
                revoteBaseline={stream.revoteBaseline}
              />
              <p className="font-sans text-xs text-ink-muted">
                Numeric scores stay for evaluation. Proof step and experiment above are the
                product decision.
              </p>
            </div>
          </details>
        )}

        {status !== "completed" && (stream.synthesis || hasRevote) ? (
          <>
            <DebateConsequenceBlock
              structuredSynthesis={stream.structuredSynthesis}
              synthesisProse={stream.synthesis}
              verdicts={revealedVerdicts}
              revoteBaseline={stream.revoteBaseline}
              revoteChangeReasons={stream.revoteChangeReasons}
              topProblems={workflowBrief.problems}
              compact
            />
            <ConfidenceBars
              verdicts={revealedVerdicts}
              structuredSynthesis={stream.structuredSynthesis}
            />
          </>
        ) : null}

        {status === "completed" && parentRunId && version > 1 ? (
          <section className="space-y-4 border-t border-rule-soft pt-6">
            <LatestImprovement
              completed
              version={version}
              parentRunId={parentRunId}
              currentVerdicts={revealedVerdicts}
            />
            <details className="group">
              <summary className={collapsibleSummaryClass}>
                <DisclosureChevron />
                <span>{VERSION_COPY.fullComparison}</span>
              </summary>
              <div className="mt-5">
                <VersionComparison
                  version={version}
                  parentRunId={parentRunId}
                  currentVerdicts={revealedVerdicts}
                  structuredSynthesis={stream.structuredSynthesis}
                  completed
                  embedded
                />
              </div>
            </details>
          </section>
        ) : null}

        <AppealSection
          completed={status === "completed"}
          appeal={appeal}
          confidenceBefore={confidenceBefore}
          confidenceSnapshotBefore={confidenceSnapshotBefore}
        />

        <section aria-labelledby="judge-panel-heading" className="space-y-5">
          <h2
            id="judge-panel-heading"
            className="font-sans text-section font-semibold text-ink"
          >
            {RUN_PAGE_COPY.judgePanel}
          </h2>

          {status === "completed" && !showJudgeSkeletons ? (
            <div className="space-y-5">
              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,1fr)]">
                <JudgeEvidencePanel
                  judges={stream.judges}
                  revoteBaseline={stream.revoteBaseline}
                  revoteChangeReasons={stream.revoteChangeReasons}
                  duplicateEvidenceJudges={duplicateEvidenceJudges}
                  className="self-start"
                />
                <DebateTimeline
                  turns={stream.debateTurns}
                  currentRound={stream.currentRound ?? 0}
                  allowEmpty={false}
                  transcriptHref="#deep-dive-heading"
                  className="self-start"
                />
              </div>
              <JudgePanelFootnotes
                hasRevote={hasRevote}
                revoteQuality={revoteQuality}
                showQualityDebug={showQualityDebug}
                panelQuality={stream.panelQuality}
                verdicts={revealedVerdicts}
              />
              <DebateConsequenceBlock
                structuredSynthesis={stream.structuredSynthesis}
                synthesisProse={stream.synthesis}
                verdicts={revealedVerdicts}
                revoteBaseline={stream.revoteBaseline}
                revoteChangeReasons={stream.revoteChangeReasons}
                topProblems={workflowBrief.problems}
                compact
              />
            </div>
          ) : (
            <>
              {judgeGrid}
              <JudgePanelFootnotes
                hasRevote={hasRevote}
                revoteQuality={revoteQuality}
                showQualityDebug={showQualityDebug && status === "completed"}
                panelQuality={stream.panelQuality}
                verdicts={revealedVerdicts}
              />
              {(status === "running" || status === "created" || liveDebate) &&
              (stream.debateTurns.length > 0 || stream.currentRound != null) ? (
                <DebateTimeline
                  turns={stream.debateTurns}
                  currentRound={stream.currentRound ?? 0}
                />
              ) : null}
            </>
          )}

          {status === "completed" ? (
            <details
              className="group border-t border-rule-soft pt-6"
              aria-labelledby="deep-dive-heading"
            >
              <summary className={collapsibleSummaryClass}>
                <DisclosureChevron />
                <span id="deep-dive-heading">{RUN_PAGE_COPY.deepDive}</span>
                <span className="font-sans text-sm font-normal text-ink-muted">
                  {RUN_PAGE_COPY.deepDiveLead}
                </span>
              </summary>
              <div className="mt-6 space-y-10">
                <div id="debate-transcript-heading">
                  <h3 className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted">
                    {RUN_PAGE_COPY.debateTranscript}
                  </h3>
                  <div className="mt-4">
                    <DebateTranscript
                      turns={stream.debateTurns}
                      currentRound={stream.currentRound}
                    />
                  </div>
                </div>
                <RunContextBody
                  runId={runId}
                  researchFindings={stream.researchFindings}
                  metrics={stream.metrics}
                  status={status}
                />
              </div>
            </details>
          ) : (
            <>
              <details
                className="group border-t border-rule-soft pt-6"
                aria-labelledby="debate-transcript-heading"
                {...(liveDebate ? { open: true } : {})}
              >
                <summary className={collapsibleSummaryClass}>
                  <DisclosureChevron />
                  <span id="debate-transcript-heading">
                    {RUN_PAGE_COPY.debateTranscript}
                  </span>
                  {liveDebate && (
                    <span className="font-sans text-sm font-normal text-cta">(live)</span>
                  )}
                </summary>
                <div className="mt-5">
                  <DebateTranscript
                    turns={stream.debateTurns}
                    currentRound={stream.currentRound}
                  />
                </div>
              </details>
              <RunContextGroup
                runId={runId}
                researchFindings={stream.researchFindings}
                metrics={stream.metrics}
                status={status}
              />
            </>
          )}
        </section>
      </div>

      <CompleteExperimentModal
        runId={runId}
        workspaceId={workspaceId}
        open={experimentModalOpen}
        onOpenChange={setExperimentModalOpen}
        targetJudges={autoTargetJudges}
        baselineVerdicts={revealedVerdicts}
        experiment={experiment}
        onSuccess={(result) => {
          scrollToAppealOnSubmit.current = true;
          setStoredExperimentStatus("submitted");
          setLocalAppeal(responseToAppeal(result));
          void queryClient.invalidateQueries({
            queryKey: ["run", runId, "handoff"],
          });
        }}
      />
    </>
  );
}

function JudgePanelFootnotes({
  hasRevote,
  revoteQuality,
  showQualityDebug,
  panelQuality,
  verdicts,
}: {
  hasRevote: boolean;
  revoteQuality: RevoteOutputQuality | null;
  showQualityDebug: boolean;
  panelQuality: LensUniquenessAssessment | null;
  verdicts: Verdict[];
}) {
  return (
    <>
      {hasRevote && (
        <p className="max-w-prose font-sans text-sm text-ink-muted">
          Delta badges compare each judge&apos;s current score to their initial verdict
          after the post-debate re-vote.
        </p>
      )}
      {revoteQuality?.convergenceNote && !revoteQuality.lowConfidence && (
        <p className="max-w-prose rounded-md border border-rule-soft bg-paper-2 px-4 py-3 font-sans text-sm text-ink-muted">
          {revoteQuality.convergenceNote}
        </p>
      )}
      {revoteQuality?.lowConfidence && (
        <p className="max-w-prose rounded-md border border-conditional/40 bg-conditional/5 px-4 py-3 font-sans text-sm text-ink">
          {revoteQuality.reasons.join(" ")}
        </p>
      )}
      {showQualityDebug && (
        <PanelQualityDebugBadge panelQuality={panelQuality} verdicts={verdicts} />
      )}
    </>
  );
}

export function RunSheet({ runId }: { runId: string }) {
  const statusQuery = useQuery({
    queryKey: ["run", runId, "status"],
    queryFn: () => getRunStatus(runId),
    retry: (count, error) => {
      if (error instanceof ApiError && error.status === 404) return false;
      return count < 1;
    },
  });

  if (statusQuery.isLoading) {
    return (
      <EditorialContainer className="py-6 md:py-8">
        <DashboardSkeleton />
      </EditorialContainer>
    );
  }

  if (statusQuery.isError) {
    const notFound =
      statusQuery.error instanceof ApiError && statusQuery.error.status === 404;
    return (
      <EditorialContainer className="py-6 md:py-8">
        <ErrorState
          title={notFound ? "Run not found" : "Could not load run"}
          description={
            notFound
              ? RUN_PAGE_COPY.reviewNotFound
              : "Check your connection and try refreshing."
          }
          action={
            notFound ? (
              <Link href="/workspaces/new" className={cn("inline-flex", heatCtaClass)}>
                {RUN_PAGE_COPY.submitIdea}
              </Link>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => void statusQuery.refetch()}
              >
                Retry
              </Button>
            )
          }
        />
      </EditorialContainer>
    );
  }

  if (!statusQuery.data) {
    return null;
  }

  const {
    idea_preview: ideaPreview,
    idea,
    status: restStatus,
    version = 1,
    parent_run_id: parentRunId,
    workspace_id: workspaceId,
    working_name: workingName,
  } = statusQuery.data;

  return (
    <EditorialContainer className="py-6 md:py-8">
      <RunSheetContent
        key={runId}
        runId={runId}
        ideaPreview={ideaPreview}
        idea={idea}
        restStatus={restStatus}
        refetchStatus={() => void statusQuery.refetch()}
        version={version}
        parentRunId={parentRunId}
        workspaceId={workspaceId}
        workingName={workingName}
      />
    </EditorialContainer>
  );
}
