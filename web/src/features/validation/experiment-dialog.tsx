"use client";

import { useState } from "react";
import { Loader2, Sparkles, Target } from "lucide-react";

import { DIALOG_COPY } from "@/features/run/run-page-copy";
import type { Experiment, RankedAssumption } from "@/lib/api/workspaces";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Textarea } from "@/ui/textarea";

import type { ValidationMutations } from "./use-validation-mutations";

const EMPTY_DRAFT: Partial<Experiment> = {
  title: "",
  hypothesis: "",
  pass_fail_threshold: "",
};

export function ExperimentDialog({
  open,
  onOpenChange,
  mutations,
  experimentDraft,
  onDraftChange,
  onReset,
  aiAssisted = false,
  onAiAssistedChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mutations: ValidationMutations;
  experimentDraft: Partial<Experiment> | null;
  onDraftChange: (draft: Partial<Experiment>) => void;
  onReset: () => void;
  aiAssisted?: boolean;
  onAiAssistedChange?: (value: boolean) => void;
}) {
  const {
    saveExperimentMutation,
    suggestExperimentMutation,
    planFalsificationMutation,
  } = mutations;
  const [ranked, setRanked] = useState<RankedAssumption[]>([]);

  if (!experimentDraft) return null;

  const title = (experimentDraft.title ?? "").trim();
  const hypothesis = (experimentDraft.hypothesis ?? "").trim();
  const threshold = (experimentDraft.pass_fail_threshold ?? "").trim();
  const hasDraft = title.length > 0 || hypothesis.length > 0;
  const canCreate =
    title.length > 0 && hypothesis.length >= 10 && threshold.length >= 10;

  const handleClose = (next: boolean) => {
    if (!next) {
      onReset();
      setRanked([]);
    }
    onOpenChange(next);
  };

  const runSuggest = () =>
    suggestExperimentMutation.mutate(undefined, {
      onSuccess: (res) => {
        onDraftChange(res.experiment);
        onAiAssistedChange?.(true);
        setRanked([]);
      },
    });

  const runFalsificationPlan = () =>
    planFalsificationMutation.mutate(undefined, {
      onSuccess: (res) => {
        onDraftChange(res.experiment);
        onAiAssistedChange?.(true);
        setRanked(res.ranked);
      },
    });

  const planning =
    suggestExperimentMutation.isPending || planFalsificationMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle>New experiment</DialogTitle>
            {aiAssisted ? <Badge variant="heat">AI draft</Badge> : null}
          </div>
          <DialogDescription>
            Prefer the cheapest decisive test: rank risky assumptions, then
            pre-commit a pass/fail threshold before you start.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2 rounded-ui border border-rule-soft bg-paper-2/70 p-3">
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={runFalsificationPlan}
            disabled={planning}
          >
            {planFalsificationMutation.isPending ? (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
            ) : (
              <Target className="mr-2 size-4" aria-hidden />
            )}
            Plan cheapest decisive test
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={runSuggest}
            disabled={planning}
          >
            {suggestExperimentMutation.isPending ? (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="mr-2 size-4 text-info" aria-hidden />
            )}
            {hasDraft ? "Rewrite with AI" : "Suggest with AI"}
          </Button>
          <p className="w-full font-sans text-xs text-ink-muted">
            Planning ranks assumptions by consequence, uncertainty, and
            testability, then drafts one thresholded experiment.
          </p>
        </div>

        {ranked.length > 0 ? (
          <div className="space-y-2 rounded-ui border border-rule-soft bg-card p-3">
            <p className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Ranked risks
            </p>
            <ol className="list-decimal space-y-1 pl-5">
              {ranked.slice(0, 5).map((item) => (
                <li key={item.assumption_id} className="font-sans text-sm text-ink">
                  <span className="text-ink-muted">
                    {item.consequence}/{item.uncertainty}/{item.testability}
                  </span>
                  {" — "}
                  {item.rationale}
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="exp-title">Title</Label>
          <Input
            id="exp-title"
            value={experimentDraft.title ?? ""}
            onChange={(e) => onDraftChange({ ...experimentDraft, title: e.target.value })}
            placeholder="Short label, e.g. 5 buyer LOI calls"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="exp-hypothesis">Hypothesis</Label>
          <Textarea
            id="exp-hypothesis"
            rows={2}
            value={experimentDraft.hypothesis ?? ""}
            onChange={(e) => onDraftChange({ ...experimentDraft, hypothesis: e.target.value })}
            placeholder="If we do X with Y people, we expect Z"
            aria-invalid={hypothesis.length > 0 && hypothesis.length < 10 ? true : undefined}
          />
          {hypothesis.length > 0 && hypothesis.length < 10 ? (
            <p className="font-sans text-sm text-fail" role="alert">
              At least 10 characters
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="exp-threshold">Pass / fail threshold (required)</Label>
          <Textarea
            id="exp-threshold"
            rows={2}
            value={experimentDraft.pass_fail_threshold ?? ""}
            onChange={(e) =>
              onDraftChange({ ...experimentDraft, pass_fail_threshold: e.target.value })
            }
            placeholder="Pre-commit: what result means continue vs kill"
            aria-invalid={threshold.length > 0 && threshold.length < 10 ? true : undefined}
          />
          {threshold.length > 0 && threshold.length < 10 ? (
            <p className="font-sans text-sm text-fail" role="alert">
              Threshold needs at least 10 characters
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => handleClose(false)}>
            {DIALOG_COPY.cancel}
          </Button>
          <Button
            type="button"
            onClick={() =>
              saveExperimentMutation.mutate(
                { ...experimentDraft, aiAssisted },
                {
                  onSuccess: () => handleClose(false),
                },
              )
            }
            disabled={!canCreate || saveExperimentMutation.isPending}
          >
            {saveExperimentMutation.isPending && (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
            )}
            {DIALOG_COPY.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { EMPTY_DRAFT as EMPTY_EXPERIMENT_DRAFT };
