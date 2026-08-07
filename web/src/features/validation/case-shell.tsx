"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  getReviewEligibility,
  getValidationOverview,
  getWorkspace,
  listAssumptions,
  listEvidence,
  listExperiments,
  listInterviews,
  validationDataQueryKey,
  validationOverviewQueryKey,
  workspaceQueryKey,
  type Assumption,
  type ValidationCoachResponse,
  type CompetitorIntelItem,
  type Evidence,
  type Experiment,
  type InterviewNote,
  type ValidationOverview,
  type WeeklyReviewResponse,
  type WorkspaceLifecycle,
} from "@/lib/api/workspaces";
import { WorkspaceActionBar } from "@/features/workspace/workspace-action-bar";
import { useWorkspaceOverviewMutations } from "@/features/workspace/use-workspace-overview-mutations";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { ErrorState } from "@/ui/error-state";
import { Skeleton } from "@/ui/skeleton";

import { AssumptionDialog } from "./assumption-dialog";
import { AssistActionProposals } from "./assist-action-proposals";
import type { ReviewableAssumptionLink } from "./assumption-link-review";
import { CaseNav } from "./case-nav";
import { caseChromeForPath } from "./case-tab";
import { EvidenceDialog } from "./evidence-dialog";
import { ExtractAssumptionsPanel } from "./extract-assumptions-panel";
import { EMPTY_EXPERIMENT_DRAFT, ExperimentDialog } from "./experiment-dialog";
import { MemoryInfluencePanel } from "./memory-influence-panel";
import { ReviewTriggerBanner } from "./review-trigger-banner";
import {
  InterviewDialog,
  EMPTY_INTERVIEW_FORM,
  interviewToFormState,
} from "./interview-dialog";
import {
  useValidationMutations,
  type ValidationMutations,
} from "./use-validation-mutations";
import { ValidationActionBar } from "./validation-action-bar";
import { ValidationPageChrome } from "./validation-page-chrome";

async function fetchValidationBundle(workspaceId: string) {
  const [assumptions, experiments, evidence, interviews] = await Promise.all([
    listAssumptions(workspaceId),
    listExperiments(workspaceId),
    listEvidence(workspaceId),
    listInterviews(workspaceId),
  ]);
  return { assumptions, experiments, evidence, interviews };
}

type CaseData = {
  assumptions: Assumption[];
  experiments: Experiment[];
  evidence: Evidence[];
  interviews: InterviewNote[];
};

type CaseContextValue = {
  workspaceId: string;
  workingName: string;
  lifecycle: WorkspaceLifecycle;
  data: CaseData;
  overview: ValidationOverview | undefined;
  overviewLoading: boolean;
  overviewError: boolean;
  refetchOverview: () => void;
  mutations: ValidationMutations;
  focusExperimentId: string | null;
  focusInterviewId: string | null;
  focusAssumptionId: string | null;
  focusEvidenceId: string | null;
  completingExperimentId: string | null;
  experimentResult: string;
  experimentDecision: string;
  revisePromptExperimentId: string | null;
  openLogInterview: () => void;
  openEditInterview: (interview: InterviewNote) => void;
  openAddEvidence: () => void;
  openStartExperiment: () => void;
  openAddAssumption: () => void;
  setCompletingExperimentId: (id: string | null) => void;
  setExperimentResult: (value: string) => void;
  setExperimentDecision: (value: string) => void;
  setRevisePromptExperimentId: (id: string | null) => void;
  onExperimentCompleted: (decision: string, id: string) => void;
};

const CaseContext = createContext<CaseContextValue | null>(null);

export function useCase(): CaseContextValue {
  const ctx = useContext(CaseContext);
  if (!ctx) throw new Error("useCase must be used within CaseShell");
  return ctx;
}

export function CaseShell({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: validationDataQueryKey(workspaceId),
    queryFn: () => fetchValidationBundle(workspaceId),
  });

  const overviewQuery = useQuery({
    queryKey: validationOverviewQueryKey(workspaceId),
    queryFn: () => getValidationOverview(workspaceId),
  });

  const workspaceQuery = useQuery({
    queryKey: workspaceQueryKey(workspaceId),
    queryFn: () => getWorkspace(workspaceId),
  });
  const workingName =
    workspaceQuery.data?.current_version.worksheet.working_name ?? "workspace";
  const overviewMutations = useWorkspaceOverviewMutations(workspaceId, workingName);
  const [coachResponse, setCoachResponse] = useState<ValidationCoachResponse | null>(
    null,
  );
  const [weeklyDigest, setWeeklyDigest] = useState<WeeklyReviewResponse | null>(null);
  const [dismissedEligibilityKey, setDismissedEligibilityKey] = useState<string | null>(
    null,
  );
  const mutations = useValidationMutations(workspaceId);

  const eligibilityQuery = useQuery({
    queryKey: ["review-eligibility", workspaceId],
    queryFn: () => getReviewEligibility(workspaceId),
  });
  const eligibilityKey = eligibilityQuery.data?.fingerprint ?? "";
  const showEligibilityBanner = Boolean(
    eligibilityQuery.data?.eligible && eligibilityKey !== dismissedEligibilityKey,
  );


  const [interviewOpen, setInterviewOpen] = useState(
    () => searchParams.get("log_interview") === "1",
  );
  const focusExperimentId = searchParams.get("experiment");
  const focusInterviewId = searchParams.get("interview");
  const focusAssumptionId = searchParams.get("assumption");
  const focusEvidenceId = searchParams.get("evidence");
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [experimentOpen, setExperimentOpen] = useState(false);
  const [assumptionOpen, setAssumptionOpen] = useState(false);
  const [extractedAssumptions, setExtractedAssumptions] = useState<Assumption[]>([]);
  const [questions, setQuestions] = useState<
    { question: string; rationale: string }[] | null
  >(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = sessionStorage.getItem(`gavel:interview-qs:${workspaceId}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { question: string; rationale: string }[];
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });
  const activeQuestions =
    questions ??
    data?.interviews.find((interview) => (interview.planned_questions?.length ?? 0) > 0)
      ?.planned_questions ??
    [];

  const [interviewForm, setInterviewForm] = useState(EMPTY_INTERVIEW_FORM);
  const [editingInterviewId, setEditingInterviewId] = useState<string | null>(null);
  const [interviewLinkProposals, setInterviewLinkProposals] = useState<
    ReviewableAssumptionLink[]
  >([]);

  const [evidenceType, setEvidenceType] = useState("interview_quote");
  const [evidenceContent, setEvidenceContent] = useState("");
  const [evidenceLinkProposals, setEvidenceLinkProposals] = useState<
    ReviewableAssumptionLink[]
  >([]);
  const [mapRationale, setMapRationale] = useState<string | null>(null);
  const [competitorScanResult, setCompetitorScanResult] = useState<string | null>(null);
  const [competitorIntel, setCompetitorIntel] = useState<CompetitorIntelItem[]>([]);
  const [competitorFindings, setCompetitorFindings] = useState<
    Array<{ title: string; url: string; snippet: string }>
  >([]);
  const [evidenceEditOpen, setEvidenceEditOpen] = useState(false);

  const [experimentDraft, setExperimentDraft] = useState<Partial<Experiment> | null>(
    null,
  );
  const [experimentAiAssisted, setExperimentAiAssisted] = useState(false);
  const [completingExperimentId, setCompletingExperimentId] = useState<string | null>(
    null,
  );
  const [experimentResult, setExperimentResult] = useState("");
  const [experimentDecision, setExperimentDecision] = useState("continue");
  const [revisePromptExperimentId, setRevisePromptExperimentId] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (searchParams.get("log_interview") !== "1") return;
    const interviewsPath = `/workspaces/${workspaceId}/validation/interviews`;
    router.replace(interviewsPath, { scroll: false });
  }, [searchParams, router, workspaceId]);

  // Legacy Continue-on-Case links used /validation?experiment=; send them to the experiments child.
  useEffect(() => {
    const experimentId = searchParams.get("experiment");
    if (!experimentId) return;
    const overviewPath = `/workspaces/${workspaceId}/validation`;
    if (pathname !== overviewPath) return;
    router.replace(
      `${overviewPath}/experiments?experiment=${encodeURIComponent(experimentId)}`,
    );
  }, [searchParams, router, workspaceId, pathname]);

  useEffect(() => {
    if (
      !focusExperimentId ||
      !data?.experiments.some((e) => e.id === focusExperimentId)
    ) {
      return;
    }
    document
      .getElementById(`experiment-${focusExperimentId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusExperimentId, data?.experiments]);

  useEffect(() => {
    if (
      !focusInterviewId ||
      !data?.interviews.some((i) => i.id === focusInterviewId)
    ) {
      return;
    }
    document
      .getElementById(`interview-${focusInterviewId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusInterviewId, data?.interviews]);

  useEffect(() => {
    if (
      !focusAssumptionId ||
      !data?.assumptions.some((a) => a.id === focusAssumptionId)
    ) {
      return;
    }
    document
      .getElementById(`assumption-${focusAssumptionId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusAssumptionId, data?.assumptions]);

  useEffect(() => {
    if (
      !focusEvidenceId ||
      !data?.evidence.some((e) => e.id === focusEvidenceId)
    ) {
      return;
    }
    document
      .getElementById(`evidence-${focusEvidenceId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusEvidenceId, data?.evidence]);

  /** Clear form fields on close; keep suggested questions for the next person. */
  const resetInterviewForm = () => {
    setInterviewForm(EMPTY_INTERVIEW_FORM);
    setEditingInterviewId(null);
    setInterviewLinkProposals([]);
  };

  const openEditInterview = useCallback((interview: InterviewNote) => {
    setInterviewForm(interviewToFormState(interview));
    setEditingInterviewId(interview.id);
    setInterviewLinkProposals([]);
    setInterviewOpen(true);
  }, []);

  const persistQuestions = useCallback(
    (next: { question: string; rationale: string }[]) => {
      setQuestions(next);
      try {
        if (next.length === 0) {
          sessionStorage.removeItem(`gavel:interview-qs:${workspaceId}`);
        } else {
          sessionStorage.setItem(
            `gavel:interview-qs:${workspaceId}`,
            JSON.stringify(next),
          );
        }
      } catch {
        /* quota / private mode */
      }
    },
    [workspaceId],
  );

  const clearInterviewSession = () => {
    resetInterviewForm();
    // Keep questions — same prompts can tag answers for different people.
  };

  const resetEvidence = () => {
    setEvidenceContent("");
    setEvidenceLinkProposals([]);
    setMapRationale(null);
    setCompetitorScanResult(null);
    setCompetitorIntel([]);
    setCompetitorFindings([]);
    setEvidenceEditOpen(false);
  };

  const resetExperiment = () => {
    setExperimentDraft(null);
    setExperimentAiAssisted(false);
  };

  const openStartExperiment = useCallback(() => {
    setExperimentDraft({ ...EMPTY_EXPERIMENT_DRAFT });
    setExperimentAiAssisted(false);
    setExperimentOpen(true);
  }, []);

  const openLogInterview = useCallback(() => {
    setEditingInterviewId(null);
    setInterviewForm(EMPTY_INTERVIEW_FORM);
    setInterviewLinkProposals([]);
    setInterviewOpen(true);
  }, []);
  // Don't clear here — Escape must not lose Map competitors drafts; Cancel/Save reset.
  const openAddEvidence = useCallback(() => setEvidenceOpen(true), []);
  const openAddAssumption = useCallback(() => setAssumptionOpen(true), []);

  const onExperimentCompleted = useCallback((decision: string, id: string) => {
    setCompletingExperimentId(null);
    setExperimentResult("");
    setExperimentDecision("continue");
    if (decision === "revise" || decision === "pivot") {
      setRevisePromptExperimentId(id);
    }
  }, []);

  const chrome = caseChromeForPath(pathname, workspaceId);

  if (isLoading) {
    return (
      <ValidationPageChrome title={chrome.label} lede={chrome.lede}>
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-64 w-full" />
        </div>
      </ValidationPageChrome>
    );
  }

  if (isError || !data) {
    return (
      <ValidationPageChrome title={chrome.label} lede={chrome.lede}>
        <ErrorState
          title="Could not load Case data"
          description="Check your connection and try again."
          action={
            <Button type="button" variant="outline" onClick={() => void refetch()}>
              Retry
            </Button>
          }
        />
      </ValidationPageChrome>
    );
  }

  const value: CaseContextValue = {
    workspaceId,
    workingName,
    lifecycle: workspaceQuery.data?.workspace.lifecycle ?? "draft",
    data,
    overview: overviewQuery.data,
    overviewLoading: overviewQuery.isLoading,
    overviewError: overviewQuery.isError,
    refetchOverview: () => void overviewQuery.refetch(),
    mutations,
    focusExperimentId,
    focusInterviewId,
    focusAssumptionId,
    focusEvidenceId,
    completingExperimentId,
    experimentResult,
    experimentDecision,
    revisePromptExperimentId,
    openLogInterview,
    openEditInterview,
    openAddEvidence,
    openStartExperiment,
    openAddAssumption,
    setCompletingExperimentId,
    setExperimentResult,
    setExperimentDecision,
    setRevisePromptExperimentId,
    onExperimentCompleted,
  };

  const hasEvidence =
    overviewQuery.data?.checklist.items.some(
      (item) => item.completed && item.stage === "problem_evidence",
    ) ?? false;

  return (
    <CaseContext.Provider value={value}>
      <ValidationPageChrome
        title={chrome.label}
        lede={chrome.lede}
        subtitle={workingName !== "workspace" ? workingName : undefined}
        nextStep={overviewQuery.data?.checklist.next_action ?? null}
        actions={
          <WorkspaceActionBar
            coachMutation={{
              mutate: () =>
                overviewMutations.coachMutation.mutate(undefined, {
                  onSuccess: setCoachResponse,
                }),
              isPending: overviewMutations.coachMutation.isPending,
            }}
            exportMarkdownMutation={overviewMutations.exportMarkdownMutation}
            exportBriefMutation={overviewMutations.exportBriefMutation}
            weeklyMutation={
              hasEvidence
                ? {
                    mutate: () =>
                      overviewMutations.weeklyMutation.mutate(undefined, {
                        onSuccess: (res) => setWeeklyDigest(res),
                      }),
                    isPending: overviewMutations.weeklyMutation.isPending,
                  }
                : null
            }
          />
        }
      >
        <CaseNav workspaceId={workspaceId} />

        {showEligibilityBanner && eligibilityQuery.data ? (
          <ReviewTriggerBanner
            eligibility={eligibilityQuery.data}
            isPending={
              overviewMutations.weeklyMutation.isPending ||
              overviewMutations.coachMutation.isPending
            }
            onReview={() =>
              overviewMutations.weeklyMutation.mutate(undefined, {
                onSuccess: async (res) => {
                  setWeeklyDigest(res);
                  const next = await eligibilityQuery.refetch();
                  setDismissedEligibilityKey(next.data?.fingerprint ?? eligibilityKey);
                },
              })
            }
            onCoach={() =>
              overviewMutations.coachMutation.mutate(undefined, {
                onSuccess: async (res) => {
                  setCoachResponse(res);
                  const next = await eligibilityQuery.refetch();
                  setDismissedEligibilityKey(next.data?.fingerprint ?? eligibilityKey);
                },
              })
            }
            onDismiss={() => setDismissedEligibilityKey(eligibilityKey)}
          />
        ) : null}

        {coachResponse ? (
          <section aria-labelledby="case-coach-heading" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="case-coach-heading"
                className="font-sans text-section font-semibold text-ink"
              >
                AI coach
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCoachResponse(null)}
              >
                Dismiss
              </Button>
            </div>
            <Card className="space-y-2 p-5 font-sans text-body text-ink">
              <Badge variant="heat">Coach</Badge>
              <p className="text-sm text-ink-muted">{coachResponse.narrative}</p>
              <AssistActionProposals
                workspaceId={workspaceId}
                assistType="validation_coach"
                proposals={coachResponse.action_proposals}
                mutations={mutations}
                onChange={(actionProposals) =>
                  setCoachResponse((current) =>
                    current
                      ? { ...current, action_proposals: actionProposals }
                      : current,
                  )
                }
              />
              <MemoryInfluencePanel
                workspaceId={workspaceId}
                influence={coachResponse.memory_influence}
              />
            </Card>
          </section>
        ) : null}

        {weeklyDigest ? (
          <section aria-labelledby="case-weekly-heading" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="case-weekly-heading"
                className="font-sans text-section font-semibold text-ink"
              >
                Weekly review
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setWeeklyDigest(null)}
              >
                Dismiss
              </Button>
            </div>
            <Card className="mt-1 space-y-3 p-5 font-sans text-body text-ink">
              {weeklyDigest.state_changes && weeklyDigest.state_changes.length > 0 ? (
                <div className="space-y-1">
                  <p className="font-sans text-label font-medium text-ink">
                    What changed
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">
                    {weeklyDigest.state_changes.map((line, i) => (
                      <li key={`${i}-${line.slice(0, 32)}`}>{line}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <p>{weeklyDigest.summary}</p>
              {weeklyDigest.highlights.length > 0 ? (
                <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">
                  {weeklyDigest.highlights.map((h, i) => (
                    <li key={`${i}-${h.slice(0, 32)}`}>{h}</li>
                  ))}
                </ul>
              ) : null}
              {weeklyDigest.open_questions.length > 0 ? (
                <p className="text-sm text-ink-muted">
                  <span className="font-medium text-ink">Open questions: </span>
                  {weeklyDigest.open_questions.join(" · ")}
                </p>
              ) : null}
              <p className="text-meta text-ink-subtle">
                {weeklyDigest.evidence_count} evidence item(s) in the last 7 days
              </p>
              <AssistActionProposals
                workspaceId={workspaceId}
                assistType="weekly_review"
                proposals={weeklyDigest.action_proposals}
                mutations={mutations}
                onChange={(actionProposals) =>
                  setWeeklyDigest((current) =>
                    current
                      ? { ...current, action_proposals: actionProposals }
                      : current,
                  )
                }
              />
              <MemoryInfluencePanel
                workspaceId={workspaceId}
                influence={weeklyDigest.memory_influence}
              />
            </Card>
          </section>
        ) : null}

        <ValidationActionBar
          workspaceId={workspaceId}
          lifecycle={value.lifecycle}
          overview={overviewQuery.data}
          mutations={mutations}
          onLogInterview={openLogInterview}
          onAddEvidence={openAddEvidence}
          onStartExperiment={openStartExperiment}
          onAddAssumption={openAddAssumption}
          onAssumptionsExtracted={setExtractedAssumptions}
          hasCompetitorEvidence={data.evidence.some(
            (item) =>
              item.type === "ai_research" || item.type === "competitor_research",
          )}
          hasSuggestedQuestions={activeQuestions.length > 0}
          onQuestionsReady={(nextQuestions) => {
            persistQuestions(nextQuestions);
            toast.success(
              "Questions ready — save the plan from Log interview when you want them on Case.",
            );
          }}
          onCompetitorScanSuccess={(res) => {
            setCompetitorScanResult(res.suggested_evidence);
            setCompetitorIntel(res.intel);
            setCompetitorFindings(res.findings);
            setEvidenceType("ai_research");
            setEvidenceContent(res.suggested_evidence);
            setEvidenceEditOpen(false);
            setEvidenceOpen(true);
            if (res.available) {
              toast.success(
                "Competitor research ready — save as evidence (Pitch keeps the short list)",
              );
            } else {
              toast.error(res.suggested_evidence);
            }
          }}
        />

        {extractedAssumptions.length > 0 ? (
          <ExtractAssumptionsPanel
            key={extractedAssumptions
              .map((assumption) => assumption.statement)
              .join("|")}
            workspaceId={workspaceId}
            drafts={extractedAssumptions}
            existingAssumptions={data.assumptions}
            mutations={mutations}
            onDone={() => setExtractedAssumptions([])}
          />
        ) : null}

        <InterviewDialog
          workspaceId={workspaceId}
          open={interviewOpen}
          onOpenChange={setInterviewOpen}
          mutations={mutations}
          questions={activeQuestions}
          form={interviewForm}
          editingInterviewId={editingInterviewId}
          existingEvidenceContents={
            editingInterviewId
              ? data.evidence
                  .filter((e) => e.interview_id === editingInterviewId)
                  .map((e) => e.content)
              : []
          }
          assumptions={data.assumptions}
          linkProposals={interviewLinkProposals}
          onFormChange={(patch) =>
            setInterviewForm((prev) => ({ ...prev, ...patch }))
          }
          onDismissQuestions={() => persistQuestions([])}
          onSummarizeSuccess={(res) => {
            setInterviewForm((prev) => ({
              ...prev,
              aiSummary: res.summary,
              extractedQuotes: res.extracted_quotes,
            }));
            setInterviewLinkProposals(
              res.link_proposals.map((proposal) => ({
                ...proposal,
                accepted: false,
              })),
            );
          }}
          onLinkProposalsChange={setInterviewLinkProposals}
          onReset={resetInterviewForm}
          onSaved={clearInterviewSession}
        />

        <AssumptionDialog
          open={assumptionOpen}
          onOpenChange={setAssumptionOpen}
          mutations={mutations}
        />

        <EvidenceDialog
          workspaceId={workspaceId}
          open={evidenceOpen}
          onOpenChange={setEvidenceOpen}
          mutations={mutations}
          evidenceType={evidenceType}
          evidenceContent={evidenceContent}
          assumptions={data.assumptions}
          interviews={data.interviews}
          experiments={data.experiments}
          linkProposals={evidenceLinkProposals}
          mapRationale={mapRationale}
          competitorIntel={competitorIntel}
          competitorScanResult={competitorScanResult}
          competitorFindings={competitorFindings}
          evidenceEditOpen={evidenceEditOpen}
          onEvidenceTypeChange={setEvidenceType}
          onEvidenceContentChange={(content) => {
            setEvidenceContent(content);
            setEvidenceLinkProposals([]);
            setMapRationale(null);
          }}
          onEvidenceEditToggle={() => setEvidenceEditOpen((open) => !open)}
          onMapSuccess={(res) => {
            setEvidenceLinkProposals(
              res.link_proposals.map((proposal) => ({
                ...proposal,
                accepted: false,
              })),
            );
            setMapRationale(res.rationale);
          }}
          onLinkProposalsChange={setEvidenceLinkProposals}
          onReset={resetEvidence}
        />

        <ExperimentDialog
          open={experimentOpen}
          onOpenChange={setExperimentOpen}
          mutations={mutations}
          experimentDraft={experimentDraft}
          onDraftChange={setExperimentDraft}
          onReset={resetExperiment}
          aiAssisted={experimentAiAssisted}
          onAiAssistedChange={setExperimentAiAssisted}
        />

        {children}
      </ValidationPageChrome>
    </CaseContext.Provider>
  );
}
