import assert from "node:assert/strict";

/** Inline mirror of derivePrimaryAction / deriveValidationWorkbenchAction (Phase 3 labels). */
function stageHref(base, stage, nextAction) {
  if (stage === "problem_clarity") return `${base}/worksheet`;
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

function stageLabel(stage, nextAction) {
  const lower = nextAction.toLowerCase();
  if (stage === "problem_clarity") return "Revise pitch";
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
  return nextAction;
}

function derivePrimaryAction(workspaceId, lifecycle, overview) {
  const base = `/workspaces/${workspaceId}`;
  if (!overview) {
    if (lifecycle === "draft") return { label: "Revise pitch", href: `${base}/worksheet` };
    return { label: "Continue on Case", href: `${base}/validation` };
  }
  if (overview.active_experiment) {
    return {
      label: "Continue experiment",
      href: `${base}/validation/experiments?experiment=${encodeURIComponent(overview.active_experiment.id)}`,
    };
  }
  if (overview.readiness.can_run_judges) {
    return { label: "Start review", href: `${base}/judges` };
  }
  if (lifecycle === "judged" || lifecycle === "iterating") {
    return { label: "Revise pitch", href: `${base}/worksheet?revise=1` };
  }
  const nextStage = overview.checklist.next_stage;
  if (nextStage) {
    const nextAction = overview.checklist.next_action;
    return { label: stageLabel(nextStage, nextAction), href: stageHref(base, nextStage, nextAction) };
  }
  if (lifecycle === "draft") {
    return { label: "Revise pitch", href: `${base}/worksheet` };
  }
  return { label: "Continue on Case", href: `${base}/validation` };
}

function deriveValidationWorkbenchAction(workspaceId, lifecycle, overview) {
  const primary = derivePrimaryAction(workspaceId, lifecycle, overview);
  switch (primary.label) {
    case "Log interview":
      return { kind: "log_interview", label: primary.label };
    case "Add evidence":
      return { kind: "add_evidence", label: primary.label };
    case "Start experiment":
      return { kind: "start_experiment", label: primary.label };
    case "Continue experiment":
      return { kind: "navigate", label: primary.label, href: primary.href };
    case "Map competitors":
      return { kind: "scan_competitors", label: primary.label };
    default:
      return { kind: "navigate", label: primary.label, href: primary.href };
  }
}

assert.equal(derivePrimaryAction("abc", "testing", null).label, "Continue on Case");
assert.equal(derivePrimaryAction("abc", "draft", null).label, "Revise pitch");

const clarityOverview = {
  readiness: { can_run_judges: false },
  active_experiment: null,
  checklist: {
    next_stage: "problem_clarity",
    next_action: "Sharpen audience and problem until they stand without the solution",
  },
};
const clarity = derivePrimaryAction("abc", "discovery", clarityOverview);
assert.equal(clarity.label, "Revise pitch");
assert.equal(clarity.href, "/workspaces/abc/worksheet");
assert.equal(
  deriveValidationWorkbenchAction("abc", "discovery", clarityOverview).kind,
  "navigate",
);

const interviewOverview = {
  readiness: { can_run_judges: false },
  active_experiment: null,
  checklist: {
    next_stage: "problem_evidence",
    next_action: "Plan your first customer interview",
  },
};
const interview = derivePrimaryAction("abc", "discovery", interviewOverview);
assert.equal(interview.label, "Log interview");
assert.equal(interview.href, "/workspaces/abc/validation/interviews?log_interview=1");
assert.equal(
  deriveValidationWorkbenchAction("abc", "discovery", interviewOverview).kind,
  "log_interview",
);

const judgesOverview = {
  readiness: { can_run_judges: true },
  active_experiment: null,
  checklist: { next_stage: "problem_clarity", next_action: "ignored" },
};
assert.equal(derivePrimaryAction("abc", "testing", judgesOverview).label, "Start review");
assert.equal(
  deriveValidationWorkbenchAction("abc", "testing", judgesOverview).kind,
  "navigate",
);
assert.equal(
  deriveValidationWorkbenchAction("abc", "testing", judgesOverview).href,
  "/workspaces/abc/judges",
);

const activeExpOverview = {
  readiness: { can_run_judges: true },
  active_experiment: { id: "1" },
  checklist: { next_stage: null, next_action: "Run your experiment: Smoke test" },
};
assert.equal(derivePrimaryAction("abc", "testing", activeExpOverview).label, "Continue experiment");
assert.equal(
  derivePrimaryAction("abc", "testing", activeExpOverview).href,
  "/workspaces/abc/validation/experiments?experiment=1",
);
assert.equal(
  deriveValidationWorkbenchAction("abc", "testing", activeExpOverview).kind,
  "navigate",
);

assert.equal(
  deriveValidationWorkbenchAction("abc", "discovery", {
    readiness: { can_run_judges: false },
    active_experiment: null,
    checklist: { next_stage: "competition_moat", next_action: "Map competitors" },
  }).kind,
  "scan_competitors",
);
assert.equal(
  deriveValidationWorkbenchAction("abc", "discovery", {
    readiness: { can_run_judges: false },
    active_experiment: null,
    checklist: {
      next_stage: "solution_evidence",
      next_action: "Design an experiment to test: X",
    },
  }).label,
  "Start experiment",
);

assert.equal(
  derivePrimaryAction("abc", "judged", {
    readiness: { can_run_judges: false },
    active_experiment: null,
    checklist: { next_stage: null, next_action: "" },
  }).label,
  "Revise pitch",
);

console.log("derive-primary-action: ok");
