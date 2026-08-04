"use client";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { DIALOG_COPY } from "@/features/run/run-page-copy";
import {
  createEvidence,
  createInterview,
  updateAssumption,
  type Assumption,
  type AssumptionLinkProposal,
} from "@/lib/api/workspaces";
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

import {
  AssumptionLinkReview,
  type ReviewableAssumptionLink,
} from "./assumption-link-review";
import { confirmProvenance, toastUndoDelete } from "./assist-writeback";
import type { ValidationMutations } from "./use-validation-mutations";

export function InterviewDialog({
  workspaceId,
  open,
  onOpenChange,
  mutations,
  questions,
  personLabel,
  interviewNotes,
  aiSummary,
  extractedQuotes,
  assumptions,
  linkProposals,
  onPersonLabelChange,
  onNotesChange,
  onDismissQuestions,
  onSummarizeSuccess,
  onLinkProposalsChange,
  onReset,
  onSaved,
}: {
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mutations: ValidationMutations;
  questions: { question: string; rationale: string }[];
  personLabel: string;
  interviewNotes: string;
  aiSummary: string | null;
  extractedQuotes: string[];
  assumptions: Assumption[];
  linkProposals: ReviewableAssumptionLink[];
  onPersonLabelChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  onDismissQuestions?: () => void;
  onSummarizeSuccess: (res: {
    summary: string;
    extracted_quotes: string[];
    suggested_assumption_ids: string[];
    link_proposals: AssumptionLinkProposal[];
  }) => void;
  onLinkProposalsChange: (links: ReviewableAssumptionLink[]) => void;
  onReset: () => void;
  onSaved?: () => void;
}) {
  const { summarizeMutation, saveInterviewMutation } = mutations;

  const handleClose = (next: boolean) => {
    if (!next) onReset();
    onOpenChange(next);
  };

  const appendQuestion = (question: string) => {
    const prefix = interviewNotes.trim() ? `${interviewNotes.trim()}\n\n` : "";
    onNotesChange(`${prefix}Q: ${question}\nA: `);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Interview note</DialogTitle>
          <DialogDescription>
            Log who you spoke with and what you learned. Suggested questions stay
            available for the next person until you dismiss them.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="person-label">Person</Label>
          <Input
            id="person-label"
            value={personLabel}
            onChange={(e) => onPersonLabelChange(e.target.value)}
            placeholder="e.g. Solo SaaS founder, design partner"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="interview-notes">Notes</Label>
          <Textarea
            id="interview-notes"
            rows={6}
            value={interviewNotes}
            onChange={(e) => onNotesChange(e.target.value)}
            placeholder="Past behavior, workarounds, quotes..."
          />
        </div>

        {questions.length > 0 ? (
          <div className="rounded-ui border border-rule-soft bg-paper-2/80 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-sans text-sm font-semibold text-ink">
                  Suggested questions
                </p>
                <p className="mt-0.5 font-sans text-xs text-ink-muted">
                  Reuse these across interviews. Add one into notes when you want an
                  answer slot.
                </p>
              </div>
              {onDismissQuestions ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onDismissQuestions}
                >
                  Dismiss
                </Button>
              ) : null}
            </div>
            <ol className="mt-3 space-y-3">
              {questions.map((q, index) => (
                <li
                  key={q.question}
                  className="rounded-ui border border-rule-soft bg-card px-3 py-3"
                >
                  <div className="flex gap-3">
                    <span
                      className="mt-0.5 w-5 shrink-0 font-mono text-xs font-semibold text-ink-subtle"
                      aria-hidden
                    >
                      {index + 1}.
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-sans text-sm font-medium leading-snug text-ink">
                        {q.question}
                      </p>
                      <p className="mt-1 font-sans text-xs leading-relaxed text-ink-muted">
                        {q.rationale}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="mt-2 -ml-2"
                        onClick={() => appendQuestion(q.question)}
                      >
                        Add to notes
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() =>
                createInterview(workspaceId, {
                  person_label: "Question plan",
                  notes: "Saved question set for upcoming interviews.",
                  planned_questions: questions,
                  ai_provenance: confirmProvenance({
                    assist_type: "suggest_interview_questions",
                  }),
                  segment: null,
                  occurred_at: null,
                  context: null,
                  quotes: [],
                  workaround: null,
                  pain_cost: null,
                  objections: null,
                  assumption_ids: [],
                  ai_summary: null,
                })
                  .then(() => {
                    mutations.invalidate();
                    toast.success("Question plan saved to Case");
                  })
                  .catch(() => toast.error("Could not save question plan"))
              }
            >
              Save question plan to Case
            </Button>
          </div>
        ) : null}

        {aiSummary && (
          <div className="rounded-ui border border-cta/20 bg-cta/5 p-4">
            <Badge variant="heat" className="mb-2">
              AI summary
            </Badge>
            <p className="font-sans text-sm text-ink">{aiSummary}</p>
          </div>
        )}

        {extractedQuotes.length > 0 && (
          <div className="rounded-ui border border-rule-soft bg-paper-2 p-4">
            <p className="font-sans text-meta font-semibold uppercase tracking-wide text-ink-subtle">
              Extracted quotes
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 font-sans text-sm text-ink">
              {extractedQuotes.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
        )}

        <AssumptionLinkReview
          assumptions={assumptions}
          links={linkProposals}
          onChange={onLinkProposalsChange}
        />

        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() =>
            summarizeMutation.mutate(
              { notes: interviewNotes, person_label: personLabel || undefined },
              {
                onSuccess: (res) => {
                  onSummarizeSuccess(res);
                  if (res.extracted_quotes.length) {
                    toast.message(`${res.extracted_quotes.length} quote(s) extracted`);
                  }
                },
              },
            )
          }
          disabled={interviewNotes.length < 20 || summarizeMutation.isPending}
        >
          {summarizeMutation.isPending && (
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
          )}
          Summarize notes
        </Button>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => handleClose(false)}>
            {DIALOG_COPY.cancel}
          </Button>
          <Button
            type="button"
            onClick={() => {
              const acceptedLinks = linkProposals.filter((link) => link.accepted);
              saveInterviewMutation.mutate(
                {
                  person_label: personLabel,
                  notes: interviewNotes,
                  quotes: extractedQuotes,
                  assumption_ids: acceptedLinks.map((link) => link.assumption_id),
                  segment: null,
                  occurred_at: null,
                  context: null,
                  workaround: null,
                  pain_cost: null,
                  objections: null,
                  ai_summary: aiSummary,
                  planned_questions: questions,
                  ai_provenance: aiSummary
                    ? confirmProvenance({ assist_type: "summarize_interview" })
                    : null,
                },
                {
                  onSuccess: async () => {
                    const directed = acceptedLinks.filter(
                      (link) =>
                        link.direction === "supports" ||
                        link.direction === "contradicts",
                    );
                    // ponytail: quote evidence carries assumption_links → server emits BeliefUpdates.
                    if (acceptedLinks.length > 0) {
                      const quoteBody =
                        extractedQuotes[0]?.trim() ||
                        aiSummary?.trim() ||
                        interviewNotes.trim().slice(0, 2000);
                      try {
                        await createEvidence(workspaceId, {
                          type: "interview_quote",
                          content: quoteBody,
                          strength: "moderate",
                          source: personLabel,
                          occurred_at: null,
                          assumption_ids: acceptedLinks.map((l) => l.assumption_id),
                          assumption_links: acceptedLinks.map((link) => ({
                            assumption_id: link.assumption_id,
                            direction: link.direction,
                            rationale: link.rationale ?? null,
                          })),
                          experiment_id: null,
                          ai_provenance: confirmProvenance({
                            assist_type: "summarize_interview",
                          }),
                        });
                      } catch {
                        toast.error(
                          "Interview saved, but belief-linked evidence could not be created",
                        );
                      }
                    }
                    const priorStatuses = new Map(
                      directed.map((link) => {
                        const match = assumptions.find((a) => a.id === link.assumption_id);
                        return [link.assumption_id, match?.status ?? "untested"] as const;
                      }),
                    );
                    try {
                      await Promise.all(
                        directed.map((link) =>
                          updateAssumption(workspaceId, link.assumption_id, {
                            status:
                              link.direction === "supports"
                                ? "supported"
                                : "contradicted",
                            ai_provenance: confirmProvenance({
                              assist_type: "summarize_interview",
                            }),
                          }),
                        ),
                      );
                      if (directed.length > 0) {
                        toastUndoDelete("Interview saved", async () => {
                          await Promise.all(
                            [...priorStatuses.entries()].map(([id, status]) =>
                              updateAssumption(workspaceId, id, { status }),
                            ),
                          );
                          mutations.invalidate();
                        });
                      }
                    } catch {
                      toast.error(
                        "Interview saved, but an assumption status could not update",
                      );
                    }
                    mutations.invalidate();
                    onSaved?.();
                    handleClose(false);
                  },
                },
              );
            }}
            disabled={
              !personLabel ||
              interviewNotes.length < 10 ||
              saveInterviewMutation.isPending
            }
          >
            {saveInterviewMutation.isPending && (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
            )}
            {DIALOG_COPY.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
