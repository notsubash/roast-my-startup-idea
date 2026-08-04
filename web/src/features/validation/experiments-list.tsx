"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  createEvidence,
  type Assumption,
  type Experiment,
} from "@/lib/api/workspaces";
import { EMPTY_COPY } from "@/features/run/run-page-copy";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Label } from "@/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/select";
import { Textarea } from "@/ui/textarea";

import { AiProvenanceNote } from "./ai-provenance-note";
import { confirmProvenance } from "./assist-writeback";
import {
  EXPERIMENT_DECISION_LABEL,
  EXPERIMENT_STATUS_LABEL,
  EXPERIMENT_STATUS_STYLE,
} from "./validation-labels";
import type { ValidationMutations } from "./use-validation-mutations";
import { experimentDisplayCopy } from "@/lib/experiment/experiment-display";

export { experimentHypothesisIsRedundant } from "@/lib/experiment/experiment-display";

const COMPLETE_DECISIONS = ["continue", "revise", "pivot", "kill", "retest"] as const;

function decisionDirection(
  decision: string,
): "supports" | "contradicts" | "mixed" {
  if (decision === "continue" || decision === "retest") return "supports";
  if (decision === "pivot" || decision === "kill") return "contradicts";
  return "mixed";
}

function completedBadgeClass(decision: string): string {
  if (decision === "kill") {
    return "bg-status-contradicted/15 text-status-contradicted border-status-contradicted/30";
  }
  if (decision === "revise" || decision === "retest" || decision === "pivot") {
    return "bg-conditional/15 text-conditional border-conditional/30";
  }
  return EXPERIMENT_STATUS_STYLE.completed.badge;
}

function ExperimentCompleteForm({
  experimentId,
  result,
  decision,
  onResultChange,
  onDecisionChange,
  onSave,
  onCancel,
  pending,
}: {
  experimentId: string;
  result: string;
  decision: string;
  onResultChange: (value: string) => void;
  onDecisionChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  pending: boolean;
}) {
  return (
    <div className="mt-4 space-y-3 border-t border-rule-soft pt-4">
      <div className="space-y-2">
        <Label htmlFor={`result-${experimentId}`}>Result</Label>
        <Textarea
          id={`result-${experimentId}`}
          rows={2}
          value={result}
          onChange={(e) => onResultChange(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`decision-${experimentId}`}>Decision</Label>
        <Select value={decision} onValueChange={onDecisionChange}>
          <SelectTrigger id={`decision-${experimentId}`} className="min-h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COMPLETE_DECISIONS.map((value) => (
              <SelectItem key={value} value={value}>
                {EXPERIMENT_DECISION_LABEL[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          onClick={onSave}
          disabled={pending || !result.trim()}
        >
          {pending && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />}
          Save decision
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function ExperimentRow({
  experiment,
  assumptions,
  workspaceId,
  mutations,
  completingExperimentId,
  experimentResult,
  experimentDecision,
  focusExperimentId,
  onStartComplete,
  onCancelComplete,
  onResultChange,
  onDecisionChange,
  onExperimentCompleted,
}: {
  experiment: Experiment;
  assumptions: Assumption[];
  workspaceId: string;
  mutations: ValidationMutations;
  completingExperimentId: string | null;
  experimentResult: string;
  experimentDecision: string;
  focusExperimentId?: string | null;
  onStartComplete: (id: string) => void;
  onCancelComplete: () => void;
  onResultChange: (value: string) => void;
  onDecisionChange: (value: string) => void;
  onExperimentCompleted: (decision: string, id: string) => void;
}) {
  const { experimentStatusMutation } = mutations;
  const pendingId = experimentStatusMutation.isPending
    ? (experimentStatusMutation.variables?.id ?? null)
    : null;
  const focused = focusExperimentId === experiment.id;
  const completing = completingExperimentId === experiment.id;
  const { headline, detail } = experimentDisplayCopy(
    experiment.title,
    experiment.hypothesis,
  );
  const linkedAssumption = assumptions.find((a) => a.id === experiment.assumption_id);
  const statusStyle = EXPERIMENT_STATUS_STYLE[experiment.status] ?? EXPERIMENT_STATUS_STYLE.planned;
  const badgeClass =
    experiment.status === "completed"
      ? completedBadgeClass(experiment.decision)
      : statusStyle.badge;
  const outcomeLine =
    experiment.status === "completed" && experiment.result
      ? experiment.result
      : detail;

  return (
    <li
      id={`experiment-${experiment.id}`}
      className={cn(
        "scroll-mt-6 rounded-ui border border-rule-soft bg-card px-4 py-4",
        focused && "border-accent/40 ring-1 ring-accent/25",
      )}
      aria-current={focused ? "true" : undefined}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start gap-2">
            <h3 className="min-w-0 flex-1 whitespace-normal break-words font-sans text-body font-semibold text-ink">
              {headline}
            </h3>
            <span
              className={cn(
                "inline-flex shrink-0 rounded-ui border px-2 py-0.5 font-sans text-xs font-medium",
                badgeClass,
              )}
            >
              {EXPERIMENT_STATUS_LABEL[experiment.status] ?? experiment.status}
            </span>
          </div>
          {outcomeLine ? (
            <p className="mt-2 font-sans text-sm leading-relaxed text-ink-muted">
              {outcomeLine}
            </p>
          ) : null}
          {experiment.status === "completed" ? (
            <p className="mt-2 font-sans text-xs uppercase tracking-[0.08em] text-ink-subtle">
              AI · experiment ·{" "}
              {EXPERIMENT_DECISION_LABEL[experiment.decision] ?? experiment.decision}
            </p>
          ) : (
            <AiProvenanceNote provenance={experiment.ai_provenance} />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {experiment.status === "planned" ? (
            <Button
              type="button"
              size="sm"
              className={statusStyle.button}
              disabled={pendingId === experiment.id}
              onClick={() =>
                experimentStatusMutation.mutate({ id: experiment.id, status: "active" })
              }
            >
              {pendingId === experiment.id ? (
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
              ) : null}
              Start
            </Button>
          ) : null}
          {experiment.status === "active" && !completing ? (
            <Button
              type="button"
              size="sm"
              className={statusStyle.button}
              onClick={() => onStartComplete(experiment.id)}
            >
              Complete
            </Button>
          ) : null}
        </div>
      </div>

      <dl className="mt-4 space-y-2 border-t border-rule-soft pt-3">
        {experiment.pass_fail_threshold ? (
          <div>
            <dt className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
              Threshold
            </dt>
            <dd className="mt-1 font-sans text-sm text-ink">
              {experiment.pass_fail_threshold}
            </dd>
          </div>
        ) : null}
        {experiment.result ? (
          <div>
            <dt className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
              Result
            </dt>
            <dd className="mt-1 font-sans text-sm text-ink">{experiment.result}</dd>
          </div>
        ) : null}
        {experiment.status === "completed" && experiment.decision ? (
          <div>
            <dt className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
              Decision
            </dt>
            <dd className="mt-1 font-sans text-sm text-ink">
              {EXPERIMENT_DECISION_LABEL[experiment.decision] ?? experiment.decision}
            </dd>
          </div>
        ) : null}
        {experiment.method ? (
          <div>
            <dt className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
              Method
            </dt>
            <dd className="mt-1 font-sans text-sm text-ink-muted">{experiment.method}</dd>
          </div>
        ) : null}
        {experiment.target ? (
          <div>
            <dt className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
              Target
            </dt>
            <dd className="mt-1 font-sans text-sm text-ink-muted">{experiment.target}</dd>
          </div>
        ) : null}
        {linkedAssumption ? (
          <div>
            <dt className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
              Assumption
            </dt>
            <dd className="mt-1">
              <Link
                href={`/workspaces/${workspaceId}/validation/assumptions?assumption=${encodeURIComponent(linkedAssumption.id)}`}
                className="font-sans text-sm text-accent hover:underline"
              >
                {linkedAssumption.statement}
              </Link>
            </dd>
          </div>
        ) : null}
      </dl>

      {completing ? (
        <ExperimentCompleteForm
          experimentId={experiment.id}
          result={experimentResult}
          decision={experimentDecision}
          onResultChange={onResultChange}
          onDecisionChange={onDecisionChange}
          onSave={() =>
            experimentStatusMutation.mutate(
              {
                id: experiment.id,
                status: "completed",
                result: experimentResult,
                decision: experimentDecision,
              },
              {
                onSuccess: async () => {
                  if (experiment.assumption_id) {
                    const direction = decisionDirection(experimentDecision);
                    const threshold = experiment.pass_fail_threshold
                      ? `Threshold: ${experiment.pass_fail_threshold}\n\n`
                      : "";
                    try {
                      await createEvidence(workspaceId, {
                        type: "experiment_metric",
                        content: `${threshold}${experimentResult.trim()}`,
                        strength: "moderate",
                        source: experiment.title,
                        occurred_at: null,
                        assumption_ids: [experiment.assumption_id],
                        assumption_links: [
                          {
                            assumption_id: experiment.assumption_id,
                            direction,
                            rationale: `Experiment decision: ${experimentDecision}`,
                          },
                        ],
                        experiment_id: experiment.id,
                        interview_id: null,
                        ai_provenance: confirmProvenance({
                          assist_type: "experiment_complete",
                        }),
                      });
                    } catch {
                      toast.error(
                        "Experiment completed, but evidence could not be logged",
                      );
                    }
                  } else {
                    toast.message(
                      "Experiment completed without a linked assumption — evidence was not auto-logged",
                    );
                  }
                  mutations.invalidate();
                  onExperimentCompleted(experimentDecision, experiment.id);
                },
              },
            )
          }
          onCancel={onCancelComplete}
          pending={pendingId === experiment.id}
        />
      ) : null}
    </li>
  );
}

export function ExperimentsList({
  workspaceId,
  experiments,
  assumptions = [],
  mutations,
  completingExperimentId,
  experimentResult,
  experimentDecision,
  revisePromptExperimentId,
  focusExperimentId = null,
  seeding = false,
  seedFailed = false,
  onSuggest,
  onStartComplete,
  onCancelComplete,
  onResultChange,
  onDecisionChange,
  onDismissRevisePrompt,
  onExperimentCompleted,
  showHeading = true,
}: {
  workspaceId: string;
  experiments: Experiment[];
  assumptions?: Assumption[];
  mutations: ValidationMutations;
  completingExperimentId: string | null;
  experimentResult: string;
  experimentDecision: string;
  revisePromptExperimentId: string | null;
  focusExperimentId?: string | null;
  seeding?: boolean;
  seedFailed?: boolean;
  onSuggest?: () => void;
  onStartComplete: (id: string) => void;
  onCancelComplete: () => void;
  onResultChange: (value: string) => void;
  onDecisionChange: (value: string) => void;
  onDismissRevisePrompt: () => void;
  onExperimentCompleted: (decision: string, id: string) => void;
  showHeading?: boolean;
}) {
  return (
    <section aria-labelledby={showHeading ? "experiments-heading" : undefined}>
      {showHeading ? (
        <h2 id="experiments-heading" className="font-sans text-section font-semibold text-ink">
          Experiments
        </h2>
      ) : null}
      {revisePromptExperimentId ? (
        <div className="mb-4 rounded-ui border border-accent/30 bg-accent/5 px-4 py-4">
          <p className="font-sans text-sm leading-relaxed text-ink">
            This experiment suggests revising your worksheet. Apply evidence-backed field updates
            before your next judge review.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link
                href={`/workspaces/${workspaceId}/worksheet?revise=1&revise_experiment=${revisePromptExperimentId}`}
              >
                Revise pitch
              </Link>
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onDismissRevisePrompt}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}
      {experiments.length === 0 ? (
        <EmptyState
          className="mt-3"
          title={seeding ? "Suggesting an experiment…" : "No experiments yet"}
          description={
            seeding
              ? "Picking the cheapest decisive test for your riskiest assumption."
              : seedFailed
                ? "AI could not suggest a test. Try again, or add one yourself."
                : EMPTY_COPY.experiments
          }
          action={
            !seeding && onSuggest ? (
              <Button type="button" onClick={onSuggest}>
                Suggest with AI
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className={cn("space-y-3", showHeading && "mt-4")}>
          {experiments.map((experiment) => (
            <ExperimentRow
              key={experiment.id}
              experiment={experiment}
              assumptions={assumptions}
              workspaceId={workspaceId}
              mutations={mutations}
              completingExperimentId={completingExperimentId}
              experimentResult={experimentResult}
              experimentDecision={experimentDecision}
              focusExperimentId={focusExperimentId}
              onStartComplete={onStartComplete}
              onCancelComplete={onCancelComplete}
              onResultChange={onResultChange}
              onDecisionChange={onDecisionChange}
              onExperimentCompleted={onExperimentCompleted}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
