"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import {
  deleteAssumption,
  recordAssistEvent,
  type Assumption,
} from "@/lib/api/workspaces";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { Input } from "@/ui/input";

import { confirmProvenance, toastUndoDelete } from "./assist-writeback";
import type { ValidationMutations } from "./use-validation-mutations";

export function ExtractAssumptionsPanel({
  workspaceId,
  drafts,
  mutations,
  onDone,
}: {
  workspaceId: string;
  drafts: Assumption[];
  mutations: ValidationMutations;
  onDone: () => void;
}) {
  const [rows, setRows] = useState(() =>
    drafts.map((draft) => ({ draft, selected: false })),
  );
  const selected = rows.filter((row) => row.selected);

  const updateRow = (
    index: number,
    update: Partial<{ draft: Assumption; selected: boolean }>,
  ) => {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...update } : row,
      ),
    );
  };

  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="font-sans text-section font-semibold text-ink">
          Review extracted assumptions
        </h2>
        <p className="mt-1 font-sans text-sm text-ink-muted">
          Select what to keep, edit wording, then Accept selected. Nothing is added until you do.
        </p>
      </div>
      <ul className="space-y-3">
        {rows.map((row, index) => (
          <li
            key={`${index}-${row.draft.type}`}
            className="flex items-start gap-3 rounded-ui border border-rule-soft p-3"
          >
            <input
              type="checkbox"
              checked={row.selected}
              onChange={(event) => updateRow(index, { selected: event.target.checked })}
              aria-label={`Accept ${row.draft.statement}`}
              className="mt-3"
            />
            <Input
              value={row.draft.statement}
              onChange={(event) =>
                updateRow(index, {
                  draft: { ...row.draft, statement: event.target.value },
                })
              }
              aria-label="Assumption statement"
            />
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
          </li>
        ))}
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
