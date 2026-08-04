"use client";

import { useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { DIALOG_COPY } from "@/features/run/run-page-copy";
import {
  createEvidence,
  createInterview,
  updateAssumption,
  updateInterview,
  type Assumption,
  type AssumptionLinkProposal,
  type InterviewNote,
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
import { cn } from "@/lib/utils";

import {
  AssumptionLinkReview,
  type ReviewableAssumptionLink,
} from "./assumption-link-review";
import { confirmProvenance, toastUndoDelete } from "./assist-writeback";
import { InterviewSummaryView } from "./interview-summary";
import type { ValidationMutations } from "./use-validation-mutations";

export type InterviewFormState = {
  personLabel: string;
  segment: string;
  context: string;
  interviewNotes: string;
  painCost: string;
  workaround: string;
  objections: string;
  aiSummary: string | null;
  extractedQuotes: string[];
};

export const EMPTY_INTERVIEW_FORM: InterviewFormState = {
  personLabel: "",
  segment: "",
  context: "",
  interviewNotes: "",
  painCost: "",
  workaround: "",
  objections: "",
  aiSummary: null,
  extractedQuotes: [],
};

export function interviewToFormState(interview: InterviewNote): InterviewFormState {
  return {
    personLabel: interview.person_label,
    segment: interview.segment ?? "",
    context: interview.context ?? "",
    interviewNotes: interview.notes,
    painCost: interview.pain_cost ?? "",
    workaround: interview.workaround ?? "",
    objections: interview.objections ?? "",
    aiSummary: interview.ai_summary,
    extractedQuotes: interview.quotes ?? [],
  };
}

async function writeQuoteEvidence(opts: {
  workspaceId: string;
  interviewId: string;
  personLabel: string;
  quotes: string[];
  aiSummary: string | null;
  notes: string;
  acceptedLinks: ReviewableAssumptionLink[];
  /** Skip contents already on the ledger for this interview. */
  existingContents?: string[];
}) {
  const existing = new Set(
    (opts.existingContents ?? []).map((c) => c.trim().toLowerCase()),
  );
  const bodies =
    opts.quotes.length > 0
      ? opts.quotes.map((q) => q.trim()).filter(Boolean)
      : [
          opts.aiSummary?.trim() ||
            opts.notes.trim().slice(0, 2000),
        ].filter(Boolean);

  const novel = bodies.filter((b) => !existing.has(b.toLowerCase()));
  if (novel.length === 0) return;

  const links = opts.acceptedLinks.map((link) => ({
    assumption_id: link.assumption_id,
    direction: link.direction,
    rationale: link.rationale ?? null,
  }));
  const assumptionIds = opts.acceptedLinks.map((l) => l.assumption_id);

  // ponytail: links+belief only on first row; extra quotes are ledger-only.
  for (let i = 0; i < novel.length; i++) {
    await createEvidence(opts.workspaceId, {
      type: "interview_quote",
      content: novel[i],
      strength: "moderate",
      source: opts.personLabel,
      occurred_at: null,
      assumption_ids: i === 0 ? assumptionIds : [],
      assumption_links: i === 0 ? links : [],
      experiment_id: null,
      interview_id: opts.interviewId,
      ai_provenance: confirmProvenance({
        assist_type: "summarize_interview",
      }),
    });
  }
}

export function InterviewDialog({
  workspaceId,
  open,
  onOpenChange,
  mutations,
  questions,
  form,
  editingInterviewId,
  existingEvidenceContents = [],
  assumptions,
  linkProposals,
  onFormChange,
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
  form: InterviewFormState;
  editingInterviewId: string | null;
  /** Quote/summary contents already logged for this interview (edit path). */
  existingEvidenceContents?: string[];
  assumptions: Assumption[];
  linkProposals: ReviewableAssumptionLink[];
  onFormChange: (patch: Partial<InterviewFormState>) => void;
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
  const { summarizeMutation } = mutations;
  const [moreOpen, setMoreOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleClose = (next: boolean) => {
    if (!next) onReset();
    onOpenChange(next);
  };

  const appendQuestion = (question: string) => {
    const prefix = form.interviewNotes.trim() ? `${form.interviewNotes.trim()}\n\n` : "";
    onFormChange({ interviewNotes: `${prefix}Q: ${question}\nA: ` });
  };

  const save = async () => {
    const acceptedLinks = linkProposals.filter((link) => link.accepted);
    const payload = {
      person_label: form.personLabel,
      notes: form.interviewNotes,
      quotes: form.extractedQuotes,
      assumption_ids: acceptedLinks.map((link) => link.assumption_id),
      segment: form.segment.trim() || null,
      occurred_at: null as string | null,
      context: form.context.trim() || null,
      workaround: form.workaround.trim() || null,
      pain_cost: form.painCost.trim() || null,
      objections: form.objections.trim() || null,
      ai_summary: form.aiSummary,
      planned_questions: questions,
      ai_provenance: form.aiSummary
        ? confirmProvenance({ assist_type: "summarize_interview" })
        : null,
    };

    setSaving(true);
    try {
      const saved = editingInterviewId
        ? await updateInterview(workspaceId, editingInterviewId, payload)
        : await createInterview(workspaceId, payload);

      const directed = acceptedLinks.filter(
        (link) => link.direction === "supports" || link.direction === "contradicts",
      );

      if (acceptedLinks.length > 0) {
        try {
          await writeQuoteEvidence({
            workspaceId,
            interviewId: saved.id,
            personLabel: form.personLabel,
            quotes: form.extractedQuotes,
            aiSummary: form.aiSummary,
            notes: form.interviewNotes,
            acceptedLinks,
            existingContents: existingEvidenceContents,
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
                link.direction === "supports" ? "supported" : "contradicted",
              ai_provenance: confirmProvenance({
                assist_type: "summarize_interview",
              }),
            }),
          ),
        );
        if (directed.length > 0) {
          toastUndoDelete(
            editingInterviewId ? "Interview updated" : "Interview saved",
            async () => {
              await Promise.all(
                [...priorStatuses.entries()].map(([id, status]) =>
                  updateAssumption(workspaceId, id, { status }),
                ),
              );
              mutations.invalidate();
            },
          );
        } else {
          toast.success(editingInterviewId ? "Interview updated" : "Interview saved");
        }
      } catch {
        toast.error(
          "Interview saved, but an assumption status could not update",
        );
      }

      mutations.invalidate();
      onSaved?.();
      handleClose(false);
    } catch {
      toast.error("Could not save interview");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editingInterviewId ? "Edit interview" : "Interview note"}
          </DialogTitle>
          <DialogDescription>
            Log who you spoke with and what you learned. Summarize to extract quotes
            and link the conversation to assumptions under test.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="person-label">Person</Label>
          <Input
            id="person-label"
            value={form.personLabel}
            onChange={(e) => onFormChange({ personLabel: e.target.value })}
            placeholder="e.g. Solo SaaS founder, design partner"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="interview-segment">Segment</Label>
          <Input
            id="interview-segment"
            value={form.segment}
            onChange={(e) => onFormChange({ segment: e.target.value })}
            placeholder="e.g. B2B design partners"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="interview-context">Context</Label>
          <Input
            id="interview-context"
            value={form.context}
            onChange={(e) => onFormChange({ context: e.target.value })}
            placeholder="Where / how you spoke"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="interview-notes">Notes</Label>
          <Textarea
            id="interview-notes"
            rows={6}
            value={form.interviewNotes}
            onChange={(e) => onFormChange({ interviewNotes: e.target.value })}
            placeholder="Past behavior, workarounds, quotes..."
          />
        </div>

        <div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-2"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
          >
            <ChevronDown
              className={cn("mr-1 size-4 transition-transform", moreOpen && "rotate-180")}
              aria-hidden
            />
            More detail
          </Button>
          {moreOpen ? (
            <div className="mt-2 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="interview-pain">Pain / cost</Label>
                <Textarea
                  id="interview-pain"
                  rows={2}
                  value={form.painCost}
                  onChange={(e) => onFormChange({ painCost: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="interview-workaround">Current workaround</Label>
                <Textarea
                  id="interview-workaround"
                  rows={2}
                  value={form.workaround}
                  onChange={(e) => onFormChange({ workaround: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="interview-objections">Objections</Label>
                <Textarea
                  id="interview-objections"
                  rows={2}
                  value={form.objections}
                  onChange={(e) => onFormChange({ objections: e.target.value })}
                />
              </div>
            </div>
          ) : null}
        </div>

        {questions.length > 0 && !editingInterviewId ? (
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

        {form.aiSummary ? (
          <div className="rounded-ui border border-accent/30 bg-accent/5 p-4">
            <Badge variant="heat" className="mb-2">
              AI summary
            </Badge>
            <InterviewSummaryView summary={form.aiSummary} />
          </div>
        ) : null}

        {form.extractedQuotes.length > 0 ? (
          <div className="rounded-ui border-l-2 border-accent bg-paper-2 p-4">
            <p className="font-sans text-meta font-semibold uppercase tracking-wide text-ink-subtle">
              Quotes
            </p>
            <ul className="mt-2 space-y-2">
              {form.extractedQuotes.map((q) => (
                <li
                  key={q}
                  className="font-sans text-sm italic leading-relaxed text-ink"
                >
                  &ldquo;{q}&rdquo;
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <AssumptionLinkReview
          assumptions={assumptions}
          links={linkProposals}
          onChange={onLinkProposalsChange}
          heading="Link to assumptions this conversation tests"
        />

        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() =>
            summarizeMutation.mutate(
              {
                notes: form.interviewNotes,
                person_label: form.personLabel || undefined,
              },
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
          disabled={form.interviewNotes.length < 20 || summarizeMutation.isPending}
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
            onClick={() => void save()}
            disabled={
              !form.personLabel ||
              form.interviewNotes.length < 10 ||
              saving
            }
          >
            {saving && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />}
            {DIALOG_COPY.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
