"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";

import { deriveValidationWorkbenchAction } from "@/features/workspace/derive-primary-action";
import type {
  Assumption,
  CompetitorScanResponse,
  ValidationOverview,
  WorkspaceLifecycle,
} from "@/lib/api/workspaces";
import { Button } from "@/ui/button";

import { caseChildSlug, type CaseTabSlug } from "./case-tab";
import type { ValidationMutations } from "./use-validation-mutations";

type ValidationActionBarProps = {
  workspaceId: string;
  lifecycle: WorkspaceLifecycle;
  overview: ValidationOverview | null | undefined;
  mutations: ValidationMutations;
  onLogInterview: () => void;
  onAddEvidence: () => void;
  onStartExperiment: () => void;
  onAddAssumption: () => void;
  onAssumptionsExtracted: (assumptions: Assumption[]) => void;
  /** True when Case already has competitor / AI research evidence. */
  hasCompetitorEvidence?: boolean;
  /** True when interview question suggestions are already loaded for reuse. */
  hasSuggestedQuestions?: boolean;
  onQuestionsReady: (questions: { question: string; rationale: string }[]) => void;
  onCompetitorScanSuccess: (result: CompetitorScanResponse) => void;
};

type ActionKind =
  | "log_interview"
  | "add_evidence"
  | "start_experiment"
  | "scan_competitors"
  | "suggest_questions"
  | "extract_assumptions"
  | "add_assumption"
  | "navigate";

type BarConfig = {
  primary: { kind: ActionKind; label: string; href?: string } | null;
  /** Visible secondary actions — never bury tab-defining work in a More menu. */
  secondary: Array<{ kind: ActionKind; label: string }>;
};

function barForTab(
  tab: CaseTabSlug,
  workspaceId: string,
  lifecycle: WorkspaceLifecycle,
  overview: ValidationOverview | null | undefined,
  hasSuggestedQuestions: boolean,
): BarConfig {
  const derived = deriveValidationWorkbenchAction(workspaceId, lifecycle, overview);

  if (tab === "") {
    // Overview: checklist + ledger own next steps. Only keep a navigate CTA (Start review / Revise).
    if (derived.kind === "navigate" && derived.href) {
      return { primary: derived, secondary: [] };
    }
    return { primary: null, secondary: [] };
  }

  if (tab === "interviews") {
    return {
      primary: { kind: "log_interview", label: "Log interview" },
      // Questions already loaded — Log interview reuses them until dismiss.
      secondary: hasSuggestedQuestions
        ? []
        : [{ kind: "suggest_questions", label: "Suggest questions" }],
    };
  }
  if (tab === "evidence") {
    return {
      primary: { kind: "add_evidence", label: "Add evidence" },
      secondary: [
        {
          kind: "scan_competitors",
          label: "Map competitors",
        },
      ],
    };
  }
  if (tab === "experiments") {
    const label =
      derived.kind === "start_experiment" ? derived.label : "Start experiment";
    return {
      primary: { kind: "start_experiment", label },
      secondary: [],
    };
  }
  if (tab === "assumptions") {
    return {
      primary: { kind: "add_assumption", label: "Add assumption" },
      secondary: [{ kind: "extract_assumptions", label: "Extract from worksheet" }],
    };
  }

  return { primary: null, secondary: [] };
}

export function ValidationActionBar({
  workspaceId,
  lifecycle,
  overview,
  mutations,
  onLogInterview,
  onAddEvidence,
  onStartExperiment,
  onAddAssumption,
  onAssumptionsExtracted,
  hasCompetitorEvidence = false,
  hasSuggestedQuestions = false,
  onQuestionsReady,
  onCompetitorScanSuccess,
}: ValidationActionBarProps) {
  const pathname = usePathname();
  const tab = caseChildSlug(pathname, workspaceId);
  const { questionsMutation, competitorScanMutation, extractAssumptionsMutation } =
    mutations;
  const { primary, secondary } = barForTab(
    tab,
    workspaceId,
    lifecycle,
    overview,
    hasSuggestedQuestions,
  );

  if (!primary && secondary.length === 0) return null;

  const runSuggestQuestions = () =>
    questionsMutation.mutate(undefined, {
      onSuccess: (res) => onQuestionsReady(res.questions),
    });

  const runCompetitorScan = () => {
    if (hasCompetitorEvidence) {
      const ok = window.confirm(
        "Competitors are already mapped on this Case. Run the scan again to refresh research and create a new evidence entry?",
      );
      if (!ok) return;
    }
    competitorScanMutation.mutate(undefined, {
      onSuccess: (res) => onCompetitorScanSuccess(res),
    });
  };

  const runAction = (kind: ActionKind) => {
    if (kind === "log_interview") onLogInterview();
    else if (kind === "add_evidence") onAddEvidence();
    else if (kind === "start_experiment") onStartExperiment();
    else if (kind === "add_assumption") onAddAssumption();
    else if (kind === "scan_competitors") runCompetitorScan();
    else if (kind === "suggest_questions") runSuggestQuestions();
    else if (kind === "extract_assumptions") {
      extractAssumptionsMutation.mutate(undefined, {
        onSuccess: (res) => onAssumptionsExtracted(res.assumptions),
      });
    }
  };

  const pendingFor = (kind: ActionKind) => {
    if (kind === "scan_competitors") return competitorScanMutation.isPending;
    if (kind === "suggest_questions") return questionsMutation.isPending;
    if (kind === "extract_assumptions") return extractAssumptionsMutation.isPending;
    return false;
  };

  const renderButton = (
    action: { kind: ActionKind; label: string; href?: string },
    variant: "default" | "outline",
  ) => {
    const pending = pendingFor(action.kind);
    if (action.kind === "navigate" && action.href) {
      return (
        <Button key={action.label} asChild variant={variant}>
          <Link href={action.href}>{action.label}</Link>
        </Button>
      );
    }
    return (
      <Button
        key={action.label}
        type="button"
        variant={variant}
        onClick={() => runAction(action.kind)}
        disabled={pending}
        aria-busy={pending || undefined}
      >
        {pending ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : null}
        {!pending &&
        (action.kind === "suggest_questions" ||
          action.kind === "scan_competitors" ||
          action.kind === "extract_assumptions") ? (
          <Sparkles className="mr-2 size-4 text-info" aria-hidden />
        ) : null}
        {action.label}
      </Button>
    );
  };

  return (
    <section
      aria-labelledby="actions-heading"
      className="flex flex-wrap items-center gap-3"
    >
      <h2 id="actions-heading" className="sr-only">
        Validation actions
      </h2>
      {primary ? renderButton(primary, "default") : null}
      {secondary.map((action) => {
        const label =
          action.kind === "scan_competitors" && hasCompetitorEvidence
            ? "Refresh competitor map"
            : action.label;
        return renderButton({ ...action, label }, "outline");
      })}
    </section>
  );
}
