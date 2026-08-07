"use client";

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { DIALOG_COPY } from "@/features/run/run-page-copy";
import {
  EVIDENCE_TYPE_LABEL,
  parseCompetitorEvidenceContent,
} from "@/features/validation/competitor-evidence";
import { CompetitorIntelCards } from "@/features/validation/competitor-intel-cards";
import {
  updateAssumption,
  type Assumption,
  type AssumptionLinkProposal,
  type CompetitorIntelItem,
  type Experiment,
  type InterviewNote,
} from "@/lib/api/workspaces";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";
import { Label } from "@/ui/label";
import { Textarea } from "@/ui/textarea";

import {
  AssumptionLinkReview,
  type ReviewableAssumptionLink,
} from "./assumption-link-review";
import { competitorEvidenceSource, confirmProvenance, toastUndoDelete } from "./assist-writeback";
import type { ValidationMutations } from "./use-validation-mutations";

const EVIDENCE_TYPES = Object.entries(EVIDENCE_TYPE_LABEL);

export function EvidenceDialog({
  workspaceId,
  open,
  onOpenChange,
  mutations,
  evidenceType,
  evidenceContent,
  assumptions,
  interviews = [],
  experiments = [],
  linkProposals,
  mapRationale,
  competitorIntel,
  competitorScanResult,
  competitorFindings,
  evidenceEditOpen,
  onEvidenceTypeChange,
  onEvidenceContentChange,
  onEvidenceEditToggle,
  onMapSuccess,
  onLinkProposalsChange,
  onReset,
}: {
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mutations: ValidationMutations;
  evidenceType: string;
  evidenceContent: string;
  assumptions: Assumption[];
  interviews?: InterviewNote[];
  experiments?: Experiment[];
  linkProposals: ReviewableAssumptionLink[];
  mapRationale: string | null;
  competitorIntel: CompetitorIntelItem[];
  competitorScanResult: string | null;
  competitorFindings: Array<{ title: string; url: string; snippet: string }>;
  evidenceEditOpen: boolean;
  onEvidenceTypeChange: (value: string) => void;
  onEvidenceContentChange: (value: string) => void;
  onEvidenceEditToggle: () => void;
  onMapSuccess: (res: {
    suggested_assumption_ids: string[];
    rationale: string | null;
    link_proposals: AssumptionLinkProposal[];
  }) => void;
  onLinkProposalsChange: (links: ReviewableAssumptionLink[]) => void;
  onReset: () => void;
}) {
  const { mapEvidenceMutation, saveEvidenceMutation } = mutations;
  const [interviewId, setInterviewId] = useState("");
  const [experimentId, setExperimentId] = useState("");
  const [quotePick, setQuotePick] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  // ponytail: clear pickers on close without an effect (set-state-in-effect).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setInterviewId("");
      setExperimentId("");
      setQuotePick("");
    }
  }

  const selectedInterview = useMemo(
    () => interviews.find((i) => i.id === interviewId) ?? null,
    [interviews, interviewId],
  );

  const quoteOptions = useMemo(() => {
    if (!selectedInterview) return [];
    const quotes = selectedInterview.quotes?.filter(Boolean) ?? [];
    if (quotes.length) return quotes;
    if (selectedInterview.ai_summary) return [selectedInterview.ai_summary];
    return [];
  }, [selectedInterview]);

  // Keep draft on dismiss (Map competitors results are expensive). Cancel/Save clear explicitly.
  const discardAndClose = () => {
    onReset();
    onOpenChange(false);
  };

  const interviewRequired = evidenceType === "interview_quote" && !interviewId;
  const experimentRequired =
    evidenceType === "experiment_metric" && !experimentId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        // ponytail: Radix Select click-through hits the overlay and wipes the dialog;
        // only X / Cancel / Escape dismiss. Outside click must not.
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Add evidence</DialogTitle>
          <DialogDescription>
            Log quotes, metrics, or research and link them to assumptions.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="evidence-type">Type</Label>
          {/* Native select stays in-dialog — no portal, no overlay click-through. */}
          <select
            id="evidence-type"
            className="flex min-h-11 w-full rounded-ui border border-rule-soft bg-card px-3 py-2 font-sans text-sm text-ink focus-visible:border-cta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
            value={evidenceType}
            onChange={(event) => onEvidenceTypeChange(event.target.value)}
          >
            {EVIDENCE_TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {evidenceType === "interview_quote" ? (
          <div className="space-y-2">
            <Label htmlFor="evidence-interview">Interview</Label>
            {interviews.length === 0 ? (
              <p className="font-sans text-sm text-ink-muted">
                Log an interview first, then link a quote to that person.
              </p>
            ) : (
              <select
                id="evidence-interview"
                className="flex min-h-11 w-full rounded-ui border border-rule-soft bg-card px-3 py-2 font-sans text-sm text-ink"
                value={interviewId}
                onChange={(event) => {
                  setInterviewId(event.target.value);
                  setQuotePick("");
                }}
              >
                <option value="">Select interviewee…</option>
                {interviews.map((interview) => (
                  <option key={interview.id} value={interview.id}>
                    {interview.person_label}
                    {interview.segment ? ` · ${interview.segment}` : ""}
                  </option>
                ))}
              </select>
            )}
            {quoteOptions.length > 0 ? (
              <div className="space-y-2">
                <Label htmlFor="evidence-quote">Quote from interview</Label>
                <select
                  id="evidence-quote"
                  className="flex min-h-11 w-full rounded-ui border border-rule-soft bg-card px-3 py-2 font-sans text-sm text-ink"
                  value={quotePick}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuotePick(value);
                    if (value) onEvidenceContentChange(value);
                  }}
                >
                  <option value="">Pick a quote or write below…</option>
                  {quoteOptions.map((q) => (
                    <option key={q} value={q}>
                      {q.length > 80 ? `${q.slice(0, 77)}…` : q}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        ) : null}

        {evidenceType === "experiment_metric" ? (
          <div className="space-y-2">
            <Label htmlFor="evidence-experiment">Experiment</Label>
            <select
              id="evidence-experiment"
              className="flex min-h-11 w-full rounded-ui border border-rule-soft bg-card px-3 py-2 font-sans text-sm text-ink"
              value={experimentId}
              onChange={(event) => setExperimentId(event.target.value)}
            >
              <option value="">Select experiment…</option>
              {experiments.map((experiment) => (
                <option key={experiment.id} value={experiment.id}>
                  {experiment.title}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {competitorIntel.length > 0 ? (
          <CompetitorIntelCards
            title={`Competitor scan — ${competitorIntel.length} row(s)`}
            rows={competitorIntel}
            overallGap={parseCompetitorEvidenceContent(evidenceContent)?.overallGap}
          />
        ) : null}

        {competitorScanResult ? (
          <p className="font-sans text-xs text-ink-muted">
            Competitor research draft for Case evidence — Pitch keeps the short
            alternatives list. Confirm links and strength before saving.
          </p>
        ) : null}

        {competitorFindings.length > 0 ? (
          <details className="rounded-ui border border-rule-soft bg-paper-2 p-4">
            <summary className="cursor-pointer font-sans text-sm font-medium text-ink">
              All sources ({competitorFindings.length})
            </summary>
            <ul className="mt-3 space-y-2 font-sans text-sm">
              {competitorFindings.map((f) => (
                <li key={f.url}>
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-cta hover:underline"
                  >
                    {f.title}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        <div className="space-y-2">
          {competitorIntel.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="px-0 text-cta hover:bg-transparent hover:text-cta/80"
              onClick={onEvidenceEditToggle}
            >
              {evidenceEditOpen ? "Hide raw text" : "Edit raw text"}
            </Button>
          ) : (
            <Label htmlFor="evidence-content">Content</Label>
          )}
          {(!competitorIntel.length || evidenceEditOpen) && (
            <Textarea
              id="evidence-content"
              rows={competitorIntel.length ? 8 : 4}
              value={evidenceContent}
              onChange={(e) => onEvidenceContentChange(e.target.value)}
            />
          )}
        </div>

        {linkProposals.length > 0 && (
          <p className="font-sans text-sm text-ink-muted">
            Suggested links: {linkProposals.length} assumption(s)
            {mapRationale ? ` — ${mapRationale}` : ""}
          </p>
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
            mapEvidenceMutation.mutate(
              { content: evidenceContent, type: evidenceType },
              {
                onSuccess: (res) => {
                  onMapSuccess(res);
                  toast.message(
                    res.suggested_assumption_ids.length
                      ? `Linked to ${res.suggested_assumption_ids.length} assumption(s)`
                      : "No assumption links suggested",
                  );
                },
              },
            )
          }
          disabled={evidenceContent.length < 10 || mapEvidenceMutation.isPending}
        >
          {mapEvidenceMutation.isPending && (
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
          )}
          Suggest assumption links
        </Button>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={discardAndClose}>
            {DIALOG_COPY.cancel}
          </Button>
          <Button
            type="button"
            onClick={() => {
              const acceptedLinks = linkProposals.filter((link) => link.accepted);
              const competitorSource = competitorEvidenceSource(competitorIntel);
              const personSource = selectedInterview?.person_label ?? null;
              saveEvidenceMutation.mutate(
                {
                  type: evidenceType,
                  content: evidenceContent,
                  strength: evidenceType === "ai_research" ? "weak" : "moderate",
                  source: competitorSource ?? personSource,
                  occurred_at:
                    competitorIntel.length > 0 ? new Date().toISOString() : null,
                  assumption_ids: acceptedLinks.map((link) => link.assumption_id),
                  assumption_links: acceptedLinks.map((link) => ({
                    assumption_id: link.assumption_id,
                    direction: link.direction,
                    rationale: link.rationale ?? null,
                  })),
                  experiment_id:
                    evidenceType === "experiment_metric" && experimentId
                      ? experimentId
                      : null,
                  interview_id:
                    evidenceType === "interview_quote" && interviewId
                      ? interviewId
                      : null,
                  ai_provenance:
                    competitorIntel.length > 0
                      ? confirmProvenance({ assist_type: "competitor_scan" })
                      : acceptedLinks.length > 0
                        ? confirmProvenance({ assist_type: "map_evidence" })
                        : null,
                },
                {
                  onSuccess: async () => {
                    const directed = acceptedLinks.filter(
                      (link) =>
                        link.direction === "supports" ||
                        link.direction === "contradicts",
                    );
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
                              assist_type: "map_evidence",
                            }),
                          }),
                        ),
                      );
                      if (directed.length > 0) {
                        toastUndoDelete("Evidence logged", async () => {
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
                        "Evidence saved, but an assumption status could not update",
                      );
                    }
                    mutations.invalidate();
                    discardAndClose();
                  },
                },
              );
            }}
            disabled={
              evidenceContent.length < 1 ||
              saveEvidenceMutation.isPending ||
              interviewRequired ||
              experimentRequired
            }
          >
            {saveEvidenceMutation.isPending && (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
            )}
            {DIALOG_COPY.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
