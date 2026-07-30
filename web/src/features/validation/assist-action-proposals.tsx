"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  createAssumption,
  createExperiment,
  deleteAssumption,
  deleteExperiment,
  recordAssistEvent,
  type AssistActionProposal,
} from "@/lib/api/workspaces";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { Input } from "@/ui/input";
import { Textarea } from "@/ui/textarea";

import { confirmProvenance, toastUndoDelete } from "./assist-writeback";
import type { ValidationMutations } from "./use-validation-mutations";

export function AssistActionProposals({
  workspaceId,
  assistType,
  proposals,
  mutations,
  onChange,
}: {
  workspaceId: string;
  assistType: string;
  proposals: AssistActionProposal[];
  mutations: ValidationMutations;
  onChange: (proposals: AssistActionProposal[]) => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Set<number>>(() => new Set());
  const [pending, setPending] = useState<number | null>(null);

  const remove = (index: number) => {
    setEditing(new Set());
    onChange(proposals.filter((_, proposalIndex) => proposalIndex !== index));
  };

  const update = (index: number, proposal: AssistActionProposal) =>
    onChange(
      proposals.map((current, proposalIndex) =>
        proposalIndex === index ? proposal : current,
      ),
    );

  const reject = (index: number) => {
    void recordAssistEvent(workspaceId, {
      assist_type: assistType,
      outcome: "rejected",
    }).catch(() => undefined);
    remove(index);
  };

  const edit = (index: number) => {
    setEditing((current) => new Set(current).add(index));
    void recordAssistEvent(workspaceId, {
      assist_type: assistType,
      outcome: "edited",
    }).catch(() => undefined);
  };

  const accept = async (proposal: AssistActionProposal, index: number) => {
    setPending(index);
    try {
      // ponytail: worksheet_patch accept is Phase 3; do not fake an accepted writeback.
      if (proposal.kind === "worksheet_patch") {
        void recordAssistEvent(workspaceId, {
          assist_type: assistType,
          outcome: "ignored",
          object_type: "worksheet_patch",
        }).catch(() => undefined);
        remove(index);
        toast.message(
          "This is a worksheet suggestion — open Pitch to edit the fields yourself. Nothing was written yet.",
        );
        router.push(`/workspaces/${workspaceId}/worksheet`);
        return;
      }
      if (proposal.kind === "assumption" && proposal.assumption) {
        const draft = proposal.assumption;
        const created = await createAssumption(workspaceId, {
          ...draft,
          // Store finalizes provider/model; client only marks confirmation + assist type.
          ai_provenance: confirmProvenance(
            draft.ai_provenance ?? { assist_type: assistType },
          ),
        });
        remove(index);
        mutations.invalidate();
        toastUndoDelete("Assumption added", async () => {
          await deleteAssumption(workspaceId, created.id);
          mutations.invalidate();
        });
        return;
      }
      if (proposal.kind === "experiment" && proposal.experiment) {
        const draft = proposal.experiment;
        const created = await createExperiment(workspaceId, {
          ...draft,
          ai_provenance: confirmProvenance(
            draft.ai_provenance ?? { assist_type: assistType },
          ),
        });
        remove(index);
        mutations.invalidate();
        toastUndoDelete("Experiment added", async () => {
          await deleteExperiment(workspaceId, created.id);
          mutations.invalidate();
        });
        return;
      }
      toast.error("Proposal is incomplete");
    } catch {
      toast.error("Could not accept proposal");
    } finally {
      setPending(null);
    }
  };

  if (proposals.length === 0) return null;

  return (
    <div className="space-y-3">
      {proposals.map((proposal, index) => {
        const isEditing = editing.has(index);
        const acceptLabel =
          proposal.kind === "worksheet_patch" ? "Open worksheet" : "Accept";
        return (
          <Card key={`${proposal.kind}-${index}`} className="space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{proposal.kind.replace("_", " ")}</Badge>
              <p className="font-sans text-sm font-medium text-ink">{proposal.title}</p>
            </div>
            {proposal.assumption ? (
              isEditing ? (
                <Input
                  aria-label="Assumption statement"
                  value={proposal.assumption.statement}
                  onChange={(event) =>
                    update(index, {
                      ...proposal,
                      assumption: {
                        ...proposal.assumption!,
                        statement: event.target.value,
                      },
                    })
                  }
                />
              ) : (
                <p className="font-sans text-sm text-ink-muted">
                  {proposal.assumption.statement}
                </p>
              )
            ) : null}
            {proposal.experiment ? (
              isEditing ? (
                <div className="space-y-2">
                  <Input
                    aria-label="Experiment title"
                    value={proposal.experiment.title}
                    onChange={(event) =>
                      update(index, {
                        ...proposal,
                        experiment: {
                          ...proposal.experiment!,
                          title: event.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    aria-label="Experiment hypothesis"
                    value={proposal.experiment.hypothesis}
                    onChange={(event) =>
                      update(index, {
                        ...proposal,
                        experiment: {
                          ...proposal.experiment!,
                          hypothesis: event.target.value,
                        },
                      })
                    }
                  />
                </div>
              ) : (
                <p className="font-sans text-sm text-ink-muted">
                  {proposal.experiment.hypothesis}
                </p>
              )
            ) : null}
            {proposal.worksheet_patch ? (
              <p className="font-sans text-sm text-ink-muted">
                {proposal.worksheet_patch.field_name}:{" "}
                {proposal.worksheet_patch.suggested_value}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={pending !== null}
                onClick={() => void accept(proposal, index)}
              >
                {pending === index ? (
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                ) : null}
                {acceptLabel}
              </Button>
              {proposal.kind !== "worksheet_patch" && !isEditing ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => edit(index)}
                >
                  Edit
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => reject(index)}
              >
                Reject
              </Button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
