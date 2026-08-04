"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Loader2 } from "lucide-react";

import type { Experiment } from "@/lib/api/workspaces";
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
import {
  EXPERIMENT_DECISION_LABEL,
  EXPERIMENT_STATUS_LABEL,
} from "./validation-labels";
import type { ValidationMutations } from "./use-validation-mutations";
import { experimentDisplayCopy } from "@/lib/experiment/experiment-display";

export { experimentHypothesisIsRedundant } from "@/lib/experiment/experiment-display";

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
            {Object.entries(EXPERIMENT_DECISION_LABEL).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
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
  const [detailsOpen, setDetailsOpen] = useState(false);
  const focused = focusExperimentId === experiment.id;
  const completing = completingExperimentId === experiment.id;
  const { headline, detail } = experimentDisplayCopy(experiment.title, experiment.hypothesis);

  return (
    <li
      id={`experiment-${experiment.id}`}
      className={cn(
        "scroll-mt-6 rounded-ui border border-rule-soft bg-card px-4 py-4",
        focused && "border-cta/40 ring-1 ring-cta/25",
      )}
      aria-current={focused ? "true" : undefined}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start gap-2">
            <h3 className="min-w-0 flex-1 whitespace-normal break-words font-sans text-body font-semibold text-ink">
              {headline}
            </h3>
            <Badge variant="default" className="shrink-0">
              {EXPERIMENT_STATUS_LABEL[experiment.status] ?? experiment.status}
            </Badge>
          </div>
          {detail ? (
            <p className="mt-2 font-sans text-sm leading-relaxed text-ink-muted">{detail}</p>
          ) : null}
          <AiProvenanceNote provenance={experiment.ai_provenance} />
        </div>
        <div className="flex flex-wrap gap-2">
          {experiment.status === "planned" ? (
            <Button
              type="button"
              size="sm"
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
            <Button type="button" size="sm" onClick={() => onStartComplete(experiment.id)}>
              Complete
            </Button>
          ) : null}
        </div>
      </div>

      {experiment.pass_fail_threshold || experiment.result ? (
        <div className="mt-3">
          <button
            type="button"
            className="inline-flex min-h-9 items-center gap-1 font-sans text-xs font-semibold text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((value) => !value)}
          >
            Details
            <ChevronDown
              className={cn("size-3.5 transition-transform", detailsOpen && "rotate-180")}
              aria-hidden
            />
          </button>
          {detailsOpen ? (
            <div className="mt-2 space-y-2 border-t border-rule-soft pt-3">
              {experiment.pass_fail_threshold ? (
                <p className="font-sans text-sm text-ink-muted">
                  <span className="font-medium text-ink">Threshold:</span>{" "}
                  {experiment.pass_fail_threshold}
                </p>
              ) : null}
              {experiment.result ? (
                <p className="font-sans text-sm text-ink-muted">
                  <span className="font-medium text-ink">Result:</span> {experiment.result}
                </p>
              ) : null}
              {experiment.decision ? (
                <p className="font-sans text-sm text-ink-muted">
                  <span className="font-medium text-ink">Decision:</span>{" "}
                  {EXPERIMENT_DECISION_LABEL[experiment.decision] ?? experiment.decision}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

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
                onSuccess: () => onExperimentCompleted(experimentDecision, experiment.id),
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
  mutations,
  completingExperimentId,
  experimentResult,
  experimentDecision,
  revisePromptExperimentId,
  focusExperimentId = null,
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
  mutations: ValidationMutations;
  completingExperimentId: string | null;
  experimentResult: string;
  experimentDecision: string;
  revisePromptExperimentId: string | null;
  focusExperimentId?: string | null;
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
        <div className="mb-4 rounded-ui border border-cta/30 bg-cta/5 px-4 py-4">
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
          title="No experiments yet"
          description={EMPTY_COPY.experiments}
        />
      ) : (
        <ul className={cn("space-y-3", showHeading && "mt-4")}>
          {experiments.map((experiment) => (
            <ExperimentRow
              key={experiment.id}
              experiment={experiment}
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
