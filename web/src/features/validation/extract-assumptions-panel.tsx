"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import {
  deleteAssumption,
  recordAssistEvent,
  type Assumption,
} from "@/lib/api/workspaces";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { Input } from "@/ui/input";

import { confirmProvenance, toastUndoDelete } from "./assist-writeback";
import { ASSUMPTION_TYPE_LABEL, ASSUMPTION_TYPE_STYLE } from "./validation-labels";
import { cn } from "@/lib/utils";
import type { ValidationMutations } from "./use-validation-mutations";

function normalizeStatement(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function ExtractAssumptionsPanel({
  workspaceId,
  drafts,
  existingAssumptions,
  mutations,
  onDone,
}: {
  workspaceId: string;
  drafts: Assumption[];
  existingAssumptions: Assumption[];
  mutations: ValidationMutations;
  onDone: () => void;
}) {
  const boarded = new Set(
    existingAssumptions.map((a) => normalizeStatement(a.statement)),
  );

  const [rows, setRows] = useState(() =>
    drafts.map((draft) => {
      const onBoard = boarded.has(normalizeStatement(draft.statement));
      return { draft, selected: onBoard, onBoard };
    }),
  );
  const selected = rows.filter((row) => row.selected && !row.onBoard);

  const updateRow = (
    index: number,
    update: Partial<{ draft: Assumption; selected: boolean }>,
  ) => {
    setRows((current) =>
      current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const next = { ...row, ...update };
        if (update.draft) {
          next.onBoard = boarded.has(normalizeStatement(update.draft.statement));
        }
        return next;
      }),
    );
  };

  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="font-sans text-section font-semibold text-ink">
          Review extracted assumptions
        </h2>
        <p className="mt-1 font-sans text-sm text-ink-muted">
          Select what to keep, edit wording, then Accept selected. Rows already on the
          board stay ticked and are skipped on accept.
        </p>
      </div>
      <ul className="space-y-3">
        {rows.map((row, index) => {
          const typeLabel =
            ASSUMPTION_TYPE_LABEL[row.draft.type] ?? row.draft.type;
          const typeStyle =
            ASSUMPTION_TYPE_STYLE[row.draft.type] ??
            "bg-paper-2 text-ink-muted border-rule-soft";
          return (
            <li
              key={`${index}-${row.draft.type}`}
              className="flex items-start gap-3 rounded-ui border border-rule-soft p-3"
            >
              <input
                type="checkbox"
                checked={row.selected}
                disabled={row.onBoard}
                onChange={(event) =>
                  updateRow(index, { selected: event.target.checked })
                }
                aria-label={`Accept ${row.draft.statement}`}
                className="mt-3"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex rounded-ui border px-1.5 py-0.5 font-sans text-[11px] font-medium",
                      typeStyle,
                    )}
                  >
                    {typeLabel}
                  </span>
                  {row.onBoard ? (
                    <Badge variant="default">Already on board</Badge>
                  ) : null}
                </div>
                <Input
                  value={row.draft.statement}
                  onChange={(event) =>
                    updateRow(index, {
                      draft: { ...row.draft, statement: event.target.value },
                    })
                  }
                  aria-label="Assumption statement"
                  disabled={row.onBoard}
                />
              </div>
              {!row.onBoard ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    void recordAssistEvent(workspaceId, {
                      assist_type: "extract_assumptions",
                      outcome: "rejected",
                    }).catch(() => undefined);
                    setRows((current) =>
                      current.filter((_, rowIndex) => rowIndex !== index),
                    );
                  }}
                >
                  Reject
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={
            selected.length === 0 ||
            selected.some((row) => row.draft.statement.trim().length < 10) ||
            mutations.persistAssumptionsMutation.isPending
          }
          onClick={() =>
            mutations.persistAssumptionsMutation.mutate(
              selected.map(({ draft }) => ({
                ...draft,
                ai_provenance: draft.ai_provenance
                  ? confirmProvenance(draft.ai_provenance)
                  : confirmProvenance({ assist_type: "extract_assumptions" }),
              })),
              {
                onSuccess: (result) => {
                  onDone();
                  toastUndoDelete(
                    `${result.assumptions.length} assumption(s) added`,
                    async () => {
                      await Promise.all(
                        result.assumptions.map((item) =>
                          deleteAssumption(workspaceId, item.id),
                        ),
                      );
                      mutations.invalidate();
                    },
                  );
                },
              },
            )
          }
        >
          {mutations.persistAssumptionsMutation.isPending ? (
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
          ) : null}
          Accept selected
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          Dismiss
        </Button>
      </div>
    </Card>
  );
}
