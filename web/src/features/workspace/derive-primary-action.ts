import type { ValidationOverview, ValidationStage, WorkspaceLifecycle } from "@/lib/api/workspaces";
import { RUN_PAGE_COPY } from "@/features/run/run-page-copy";

export type PrimaryAction = {
  label: string;
  href: string;
};

const WORKSHEET_STAGES = new Set<ValidationStage>(["problem_clarity"]);

function stageHref(base: string, stage: ValidationStage, nextAction: string): string {
  if (WORKSHEET_STAGES.has(stage)) return `${base}/worksheet`;
  const lower = nextAction.toLowerCase();
  if (stage === "problem_evidence" && lower.includes("interview")) {
    return `${base}/validation/interviews?log_interview=1`;
  }
  if (stage === "problem_evidence") return `${base}/validation/evidence`;
  if (stage === "solution_evidence" && lower.includes("experiment")) {
    return `${base}/validation/experiments`;
  }
  if (stage === "competition_moat") return `${base}/validation/evidence`;
  return `${base}/validation#stage-${stage}`;
}

function stageLabel(stage: ValidationStage, nextAction: string): string {
  const lower = nextAction.toLowerCase();
  if (stage === "problem_clarity") return RUN_PAGE_COPY.revisePitch;
  if (stage === "problem_evidence") {
    return lower.includes("interview") ? "Log interview" : "Add evidence";
  }
  if (stage === "solution_evidence") {
    if (lower.includes("run your experiment")) return "Continue experiment";
    return lower.includes("experiment") ? "Start experiment" : "Add evidence";
  }
  if (stage === "willingness_to_pay") return "Add evidence";
  if (stage === "channel") return "Add evidence";
  if (stage === "competition_moat") return "Map competitors";
  return nextAction.length > 40 ? `${nextAction.slice(0, 37)}…` : nextAction;
}

/** ponytail: mirrors backend checklist._next_action routing; upgrade path is server-driven copy */
export function derivePrimaryAction(
  workspaceId: string,
  lifecycle: WorkspaceLifecycle,
  overview: ValidationOverview | null | undefined,
): PrimaryAction {
  const base = `/workspaces/${workspaceId}`;

  if (!overview) {
    if (lifecycle === "draft") {
      return { label: RUN_PAGE_COPY.revisePitch, href: `${base}/worksheet` };
    }
    return { label: RUN_PAGE_COPY.continueOnCase, href: `${base}/validation` };
  }

  // Match backend: active experiment wins over readiness/judges
  if (overview.active_experiment) {
    const experimentId = overview.active_experiment.id;
    return {
      label: "Continue experiment",
      href: `${base}/validation/experiments?experiment=${encodeURIComponent(experimentId)}`,
    };
  }

  if (overview.readiness.can_run_judges) {
    return { label: RUN_PAGE_COPY.startReview, href: `${base}/judges` };
  }

  if (lifecycle === "judged" || lifecycle === "iterating") {
    return { label: RUN_PAGE_COPY.revisePitch, href: `${base}/worksheet?revise=1` };
  }

  const nextStage = overview.checklist.next_stage;
  if (nextStage) {
    const nextAction = overview.checklist.next_action;
    return {
      label: stageLabel(nextStage, nextAction),
      href: stageHref(base, nextStage, nextAction),
    };
  }

  if (lifecycle === "draft") {
    return { label: RUN_PAGE_COPY.revisePitch, href: `${base}/worksheet` };
  }

  return { label: RUN_PAGE_COPY.continueOnCase, href: `${base}/validation` };
}

export type ValidationWorkbenchKind =
  | "log_interview"
  | "add_evidence"
  | "start_experiment"
  | "scan_competitors"
  | "navigate";

export type ValidationWorkbenchAction = {
  kind: ValidationWorkbenchKind;
  label: string;
  /** Set when kind is navigate (Start review, Revise pitch, etc.). */
  href?: string;
};

/** Map derivePrimaryAction onto Case toolbar: local dialogs vs navigate. */
export function deriveValidationWorkbenchAction(
  workspaceId: string,
  lifecycle: WorkspaceLifecycle,
  overview: ValidationOverview | null | undefined,
): ValidationWorkbenchAction {
  const primary = derivePrimaryAction(workspaceId, lifecycle, overview);

  switch (primary.label) {
    case "Log interview":
      return { kind: "log_interview", label: primary.label };
    case "Add evidence":
      return { kind: "add_evidence", label: primary.label };
    case "Start experiment":
      return { kind: "start_experiment", label: primary.label };
    case "Continue experiment":
      // Active/open experiment: navigate to the focused row, don't open create dialog.
      return { kind: "navigate", label: primary.label, href: primary.href };
    case "Map competitors":
      return { kind: "scan_competitors", label: primary.label };
    default:
      return { kind: "navigate", label: primary.label, href: primary.href };
  }
}
