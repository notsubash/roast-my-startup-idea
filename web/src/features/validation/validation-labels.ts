import type { AssumptionStatus } from "@/lib/api/workspaces";

export const ASSUMPTION_STATUS_LABEL: Record<AssumptionStatus, string> = {
  untested: "Untested",
  testing: "Testing",
  supported: "Supported",
  contradicted: "Contradicted",
  retired: "Retired",
};

/** Per-status color roles for the kanban board and overview (token-driven). */
export const ASSUMPTION_STATUS_STYLE: Record<
  AssumptionStatus,
  { dot: string; text: string; accent: string; tint: string }
> = {
  untested: {
    dot: "bg-status-untested",
    text: "text-status-untested",
    accent: "border-l-status-untested",
    tint: "bg-status-untested/8",
  },
  testing: {
    dot: "bg-status-testing",
    text: "text-status-testing",
    accent: "border-l-status-testing",
    tint: "bg-status-testing/8",
  },
  supported: {
    dot: "bg-status-supported",
    text: "text-status-supported",
    accent: "border-l-status-supported",
    tint: "bg-status-supported/8",
  },
  contradicted: {
    dot: "bg-status-contradicted",
    text: "text-status-contradicted",
    accent: "border-l-status-contradicted",
    tint: "bg-status-contradicted/8",
  },
  retired: {
    dot: "bg-status-retired",
    text: "text-status-retired",
    accent: "border-l-status-retired",
    tint: "bg-status-retired/8",
  },
};

export const ASSUMPTION_TYPE_LABEL: Record<string, string> = {
  demand: "Demand",
  pricing: "Pricing",
  competition: "Competition",
  moat: "Moat",
  channel: "Channel",
  feasibility: "Feasibility",
};

/** Type chip colors — distinct from status tokens. */
export const ASSUMPTION_TYPE_STYLE: Record<string, string> = {
  demand: "bg-info/10 text-info border-info/30",
  pricing: "bg-conditional/10 text-conditional border-conditional/30",
  competition: "bg-judge-competitor/10 text-judge-competitor border-judge-competitor/30",
  moat: "bg-accent/10 text-accent border-accent/30",
  channel: "bg-judge-pm/10 text-judge-pm border-judge-pm/30",
  feasibility: "bg-judge-engineer/10 text-judge-engineer border-judge-engineer/30",
};

export const EXPERIMENT_STATUS_LABEL: Record<string, string> = {
  planned: "Not started",
  active: "Running",
  completed: "Completed",
};

export const EXPERIMENT_STATUS_STYLE: Record<
  string,
  { badge: string; button: string }
> = {
  planned: {
    badge: "bg-status-untested/15 text-status-untested border-status-untested/30",
    button: "bg-status-untested text-on-ink hover:bg-status-untested/90",
  },
  active: {
    badge: "bg-status-testing/15 text-status-testing border-status-testing/30",
    button: "bg-status-testing text-on-ink hover:bg-status-testing/90",
  },
  completed: {
    badge: "bg-status-supported/15 text-status-supported border-status-supported/30",
    button: "bg-status-supported text-on-ink hover:bg-status-supported/90",
  },
};

export const EXPERIMENT_DECISION_LABEL: Record<string, string> = {
  continue: "Continue",
  revise: "Revise",
  pivot: "Pivot",
  kill: "Kill",
  retest: "Retest",
  pending: "Pending",
};

/** Humanize enum strings when no explicit label exists. */
export function humanizeEnum(value: string): string {
  return (
    ASSUMPTION_TYPE_LABEL[value] ??
    value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}
