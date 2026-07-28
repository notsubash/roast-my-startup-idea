"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";

import { EditorialContainer } from "@/components/app-shell";
import { resolveExportIdea } from "@/lib/format/run-idea";
import { appealBaselineVerdicts, deriveTargetJudgesForEvidence, findDuplicateEvidenceJudges } from "@/lib/appeal/coaching";
import { ApiError } from "@/lib/api/client";
import { getRunStatus } from "@/lib/api/runs";
import { heatCtaClass } from "@/lib/cta-classes";
import { parseConfidenceFromStructuredSynthesis } from "@/lib/confidence/confidence";
import { deriveExperiment, resolveExperimentStatus, type ExperimentStatus } from "@/lib/experiment/experiment";
import { JUDGE_ORDER } from "@/lib/sse/types";
import { useRunStream } from "@/lib/sse/use-run-stream";
import type { LensUniquenessAssessment } from "@/lib/lens/lens-quality";
import type { RunState, RunStatus, Verdict, AppealResult } from "@/lib/sse/types";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { ErrorState } from "@/ui/error-state";
import { Skeleton } from "@/ui/skeleton";

import { DebateConsequenceBlock } from "./debate-consequence-block";
import { DebateTranscript } from "./debate-transcript";
import { AppealSection, responseToAppeal } from "../appeal/appeal-section";
import { CompleteExperimentModal } from "../appeal/complete-experiment-modal";
import { VersionBadge, VersionComparison } from "../iteration/version-comparison";
import { ConfidenceBars } from "../iteration/confidence-bars";
import { JudgeColumn, JudgeColumnSkeleton } from "./judge-column";
import { PhaseRail } from "./phase-rail";
import { RunControls } from "./run-controls";
import { collapsibleSummaryClass, RunContextGroup } from "./run-context-group";
import { SseReconnectBanner } from "./sse-reconnect-banner";
import { DisclosureChevron } from "@/ui/disclosure-chevron";
import { LatestImprovement } from "./latest-improvement";
import { PanelQualityDebugBadge } from "./panel-quality-debug";
import { RUN_PAGE_COPY, VERSION_COPY } from "./run-page-copy";
import { deriveWorkflowBrief, parseDecisionVerdictProse, parseStructuredSynthesis } from "./structured-synthesis";
import { VerdictCard } from "./verdict-card";
import { WorkflowBrief } from "./workflow-brief";
import { RUN_FOLD_ORDERS, type RunFoldSection } from "./run-fold-layout";
import { useRunFoldVariant } from "./use-run-fold-variant";
import { assessRevoteOutputQuality, type RevoteOutputQuality } from "./verdict-quality";

function isTerminalStatus(status: RunStatus): boolean {
  return status === "completed" || status === "failed" || status === "cancelled";
}

/** Prefer stream status; fall back to REST when SSE missed a terminal event. */
function effectiveStatus(streamStatus: RunStatus, restStatus: RunStatus): RunStatus {
  if (streamStatus === "connecting") return restStatus;
  if (isTerminalStatus(restStatus) && !isTerminalStatus(streamStatus)) return restStatus;
  return streamStatus;
}
function headlineForStatus(status: RunStatus, phase: RunState["phase"]): string {
  if (status === "completed") return RUN_PAGE_COPY.reviewComplete;
  if (status === "failed") return "Run failed";
  if (status === "cancelled") return "Run cancelled";
  if (phase === "debate") return "The judges are debating";
  if (phase === "synthesis") return "The moderator is summing up";
  if (phase === "roast") return RUN_PAGE_COPY.phaseReviewing;
  return "The judges are convening";
}

function TerminalBanner({ state }: { state: RunState }) {
  if (state.status === "completed") {
    return (
      <div className="flex items-start gap-3 border border-pass/40 bg-card p-4">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-pass" aria-hidden />
        <div>
          <p className="font-sans text-sm font-semibold text-ink">Run complete</p>
          <p className="mt-1 font-sans text-sm text-ink-muted">
            Five judges, a full debate, and a final synthesis — saved at this URL.
          </p>
        </div>
      </div>
    );
  }

  if (state.status === "failed") {
    return (
      <div className="flex items-start gap-3 border border-fail/40 bg-card p-4">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-fail" aria-hidden />
        <div>
          <p className="font-sans text-sm font-semibold text-ink">Run failed</p>
          <p className="mt-1 font-sans text-sm text-ink-muted">
            {state.error?.message ?? "Something went wrong during the run."}
          </p>
          {state.error?.recoverable && (
            <Link href="/workspaces/new" className={`mt-4 inline-flex ${heatCtaClass}`}>
              Try again
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (state.status === "cancelled") {
    return (
      <div className="flex items-start gap-3 border border-conditional/40 bg-card p-4">
        <XCircle className="mt-0.5 size-5 shrink-0 text-conditional" aria-hidden />
        <div>
          <p className="font-sans text-sm font-semibold text-ink">Run cancelled</p>
          <p className="mt-1 font-sans text-sm text-ink-muted">
            {state.cancelMessage ?? RUN_PAGE_COPY.reviewCancelled}
          </p>
        </div>
      </div>
    );
  }

  return null;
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
  initialFold,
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
  initialFold?: string | null;
}) {
  const { variant } = useRunFoldVariant(initialFold);
  const searchParams = useSearchParams();
  const showQualityDebug = searchParams.get("debug") === "1";
  const stream = useRunStream(runId, {
    initialStatus:
      restStatus === "completed" ||
      restStatus === "failed" ||
      restStatus === "cancelled"
        ? restStatus
        : "connecting",
  });

  const streamStatus =
    stream.status === "connecting" ? restStatus : stream.status;
  const status = effectiveStatus(streamStatus, restStatus);
  const hasAnyVerdict = JUDGE_ORDER.some((id) => stream.judges[id].status === "revealed");
  const awaitingReplay =
    restStatus === "completed" && !hasAnyVerdict && !stream.roastPanelComplete;
  const initialLoad = !stream.connected && !isTerminalStatus(restStatus);
  const showJudgeSkeletons = awaitingReplay || initialLoad;
  const revealedVerdicts = JUDGE_ORDER.map((id) => stream.judges[id].verdict).filter(
    (verdict): verdict is Verdict => verdict !== undefined,
  );
  const hasRevote = Object.keys(stream.revoteBaseline).length > 0;
  const revoteQuality = hasRevote
    ? assessRevoteOutputQuality(
        stream.revoteBaseline,
        revealedVerdicts,
      )
    : null;
  const showDecisionCard = Boolean(stream.synthesis || stream.structuredSynthesis);
  const liveDebate = status === "running" && stream.phase === "debate";
  const [localAppeal, setLocalAppeal] = useState<AppealResult | null>(null);
  const [experimentModalOpen, setExperimentModalOpen] = useState(false);
  const [storedExperimentStatus, setStoredExperimentStatus] = useState<ExperimentStatus | null>(
    null,
  );
  const [settledAtSeq, setSettledAtSeq] = useState<number | null>(null);
  const scrollToAppealOnSubmit = useRef(false);

  const appeal = stream.appeal ?? localAppeal;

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
        document.getElementById("evidence-progress-heading")?.focus({ preventScroll: true });
        document.getElementById("appeal-result-heading")?.scrollIntoView({ behavior: "smooth" });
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
        stream.synthesis,
        stream.structuredSynthesis,
        revealedVerdicts,
      ),
    [stream.synthesis, stream.structuredSynthesis, revealedVerdicts],
  );
  const experiment = useMemo(() => {
    const base = deriveExperiment(
      runId,
      stream.synthesis,
      stream.structuredSynthesis,
      revealedVerdicts,
    );
    return resolveExperimentStatus(base, {
      hasAppeal: Boolean(appeal),
      storedStatus: storedExperimentStatus,
    });
  }, [
    runId,
    stream.synthesis,
    stream.structuredSynthesis,
    revealedVerdicts,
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
    status === "completed" && appealBaseline.length > 0 && !appeal && !postRunReplaySettled;

  const evidenceLink = useMemo(() => {
    if (status !== "completed") return null;
    if (appeal) {
      return { href: "#appeal-result-heading", label: RUN_PAGE_COPY.viewEvidenceResult };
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

  const shellV2 = true;
  const sectionHeadingClass = shellV2
    ? "font-sans text-section font-semibold text-ink"
    : "font-sans text-2xl font-semibold text-ink";
  const pageTitleClass = shellV2
    ? "mt-2 font-sans text-section font-semibold text-ink"
    : "mt-2 font-sans text-title font-semibold text-ink md:text-display-md";

  const judgeGrid = (
    <div className="mt-6 grid min-h-[14rem] gap-4 sm:grid-cols-2 xl:grid-cols-3">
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

  const foldSections: Record<RunFoldSection, ReactNode> = {
    decision: showDecisionCard ? (
      <section className="mt-8" aria-labelledby="decision-heading">
        <h2 id="decision-heading" className={sectionHeadingClass}>
          {RUN_PAGE_COPY.overallDecision}
        </h2>
        <div className="mt-5">
          <VerdictCard
            synthesisProse={stream.synthesis}
            structuredSynthesis={stream.structuredSynthesis}
            verdicts={revealedVerdicts}
          />
          <WorkflowBrief
            synthesisProse={stream.synthesis}
            structuredSynthesis={stream.structuredSynthesis}
            verdicts={revealedVerdicts}
            experiment={experiment}
            completed={status === "completed"}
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
          {/* Live run: show debate consequence in-flow. Completed: quieter nested detail under Judges. */}
          {status !== "completed" ? (
            <>
              <DebateConsequenceBlock
                structuredSynthesis={stream.structuredSynthesis}
                synthesisProse={stream.synthesis}
                verdicts={revealedVerdicts}
                revoteBaseline={stream.revoteBaseline}
                revoteChangeReasons={stream.revoteChangeReasons}
                topProblems={workflowBrief.problems}
                className="mt-6"
              />
              <ConfidenceBars
                verdicts={revealedVerdicts}
                structuredSynthesis={stream.structuredSynthesis}
                className="mt-6"
              />
            </>
          ) : null}
        </div>
      </section>
    ) : null,
    judges: (
      <section className="mt-8" aria-labelledby="judge-panel-heading">
        <h2 id="judge-panel-heading" className={sectionHeadingClass}>
          {RUN_PAGE_COPY.judgePanel}
        </h2>
        {status === "completed" && !showJudgeSkeletons ? (
          <div className="mt-5 space-y-8">
            {judgeGrid}
            <JudgePanelFootnotes
              hasRevote={hasRevote}
              revoteQuality={revoteQuality}
              showQualityDebug={showQualityDebug && status === "completed"}
              panelQuality={stream.panelQuality}
              verdicts={revealedVerdicts}
            />
            <details className="group border-t border-rule-soft pt-6">
              <summary className={collapsibleSummaryClass}>
                <DisclosureChevron />
                <span id="inspect-debate-heading">{RUN_PAGE_COPY.inspectDebate}</span>
              </summary>
              <div className="mt-5 space-y-6">
                <DebateConsequenceBlock
                  structuredSynthesis={stream.structuredSynthesis}
                  synthesisProse={stream.synthesis}
                  verdicts={revealedVerdicts}
                  revoteBaseline={stream.revoteBaseline}
                  revoteChangeReasons={stream.revoteChangeReasons}
                  topProblems={workflowBrief.problems}
                />
                <ConfidenceBars
                  verdicts={revealedVerdicts}
                  structuredSynthesis={stream.structuredSynthesis}
                />
              </div>
            </details>
            <details className="group border-t border-rule-soft pt-6">
              <summary className={collapsibleSummaryClass}>
                <DisclosureChevron />
                <span id="debate-transcript-heading">{RUN_PAGE_COPY.debateTranscript}</span>
              </summary>
              <div className="mt-5">
                <DebateTranscript turns={stream.debateTurns} currentRound={stream.currentRound} />
              </div>
            </details>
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
          </>
        )}
      </section>
    ),
    version:
      status === "completed" && parentRunId && version > 1 ? (
        <section className="mt-8 space-y-4 border-t border-rule-soft pt-8">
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
      ) : null,
    appeal: (
      <AppealSection
        completed={status === "completed"}
        appeal={appeal}
        confidenceBefore={confidenceBefore}
        confidenceSnapshotBefore={confidenceSnapshotBefore}
      />
    ),
    // Completed: transcript nests under Judges. Live: open while debating.
    transcript:
      status === "completed" ? null : (
        <details
          className="group mt-8 border-t border-rule-soft pt-8"
          aria-labelledby="debate-transcript-heading"
          {...(liveDebate ? { open: true } : {})}
        >
          <summary className={collapsibleSummaryClass}>
            <DisclosureChevron />
            <span id="debate-transcript-heading">{RUN_PAGE_COPY.debateTranscript}</span>
            {liveDebate && (
              <span className="font-sans text-sm font-normal text-cta">(live)</span>
            )}
          </summary>
          <div className="mt-5">
            <DebateTranscript turns={stream.debateTurns} currentRound={stream.currentRound} />
          </div>
        </details>
      ),
    context: (
      <RunContextGroup
        runId={runId}
        researchFindings={stream.researchFindings}
        metrics={stream.metrics}
        status={status}
      />
    ),
  };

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
          <nav className="mt-4 font-sans text-sm text-ink-muted" aria-label="Breadcrumb">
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
        <h1 className={pageTitleClass}>
          {headlineForStatus(status, stream.phase)}
        </h1>
        <p className="mt-3 max-w-prose font-sans text-body text-ink-muted">
          <span className="font-semibold text-ink">Idea:</span> {ideaPreview}
        </p>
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
        className="mt-10"
        aria-live="polite"
        aria-busy={status === "running" || status === "created"}
      >
        <TerminalBanner state={{ ...stream, status }} />
        <SseReconnectBanner reconnecting={stream.sseReconnecting} status={status} />

        <div className="mt-8">
          <PhaseRail phase={stream.phase} />
        </div>

        {RUN_FOLD_ORDERS[variant].map((section) => {
          const node = foldSections[section];
          if (!node) return null;
          return <Fragment key={section}>{node}</Fragment>;
        })}
      </div>

      <CompleteExperimentModal
        runId={runId}
        open={experimentModalOpen}
        onOpenChange={setExperimentModalOpen}
        targetJudges={autoTargetJudges}
        baselineVerdicts={revealedVerdicts}
        experiment={experiment}
        onSuccess={(result) => {
          scrollToAppealOnSubmit.current = true;
          setStoredExperimentStatus("submitted");
          setLocalAppeal(responseToAppeal(result));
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
        <p className="mt-4 max-w-prose font-sans text-sm text-ink-muted">
          Delta badges compare each judge&apos;s current score to their initial verdict after the
          post-debate re-vote.
        </p>
      )}
      {revoteQuality?.convergenceNote && !revoteQuality.lowConfidence && (
        <p className="mt-3 max-w-prose rounded-md border border-rule-soft bg-paper-2 px-4 py-3 font-sans text-sm text-ink-muted">
          {revoteQuality.convergenceNote}
        </p>
      )}
      {revoteQuality?.lowConfidence && (
        <p className="mt-3 max-w-prose rounded-md border border-conditional/40 bg-conditional/5 px-4 py-3 font-sans text-sm text-ink">
          {revoteQuality.reasons.join(" ")}
        </p>
      )}
      {showQualityDebug && (
        <PanelQualityDebugBadge panelQuality={panelQuality} verdicts={verdicts} />
      )}
    </>
  );
}

export function RunSheet({
  runId,
  initialFold,
}: {
  runId: string;
  initialFold?: string | null;
}) {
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
        <div className="space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-12 w-full max-w-xl" />
          <Skeleton className="h-24 w-full" />
        </div>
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
            notFound ? RUN_PAGE_COPY.reviewNotFound : "Check your connection and try refreshing."
          }
          action={
            notFound ? (
              <Link href="/workspaces/new" className={cn("inline-flex", heatCtaClass)}>
                {RUN_PAGE_COPY.submitIdea}
              </Link>
            ) : (
              <Button type="button" variant="outline" onClick={() => void statusQuery.refetch()}>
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
        initialFold={initialFold}
      />
    </EditorialContainer>
  );
}
