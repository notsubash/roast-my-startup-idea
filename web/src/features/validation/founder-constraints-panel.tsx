"use client";

/**
 * THESIS: Constraints personalize effort; they never silently rewrite Case.
 * OWN-WORLD: Compact form in Case overview, restrained controls.
 * STORY: Founder sets hours/budget/access/risk and optional weekly cadence.
 * FIRST VIEWPORT: short form + Save.
 * FORM: Operate settings strip, not a modal.
 */

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  getFounderConstraints,
  putFounderConstraints,
  type FounderAccess,
  type FounderConstraints,
  type RiskTolerance,
} from "@/lib/api/workspaces";
import { ApiError } from "@/lib/api/client";
import { parseApiDetail } from "@/lib/api/types-helpers";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";

const EMPTY: FounderConstraints = {
  hours_per_week: null,
  budget_dollars: null,
  access: null,
  risk_tolerance: null,
  business_model: null,
  weekly_cadence: false,
  cross_idea_memory: false,
  excluded_memory_ids: [],
};

type FounderConstraintsPanelProps = {
  workspaceId: string;
};

function numOrNull(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function FounderConstraintsPanel({ workspaceId }: FounderConstraintsPanelProps) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["founder-constraints", workspaceId],
    queryFn: () => getFounderConstraints(workspaceId),
  });
  const [draft, setDraft] = useState<FounderConstraints>(EMPTY);
  const [dirty, setDirty] = useState(false);
  const [prevData, setPrevData] = useState(query.data);
  // ponytail: mirror server constraints into draft without an effect (set-state-in-effect).
  if (query.data !== prevData) {
    setPrevData(query.data);
    if (query.data) {
      if (!dirty) {
        setDraft(query.data);
      } else {
        // Keep local edits; only sync exclusion list from server (memory panel writes).
        setDraft((current) => ({
          ...current,
          excluded_memory_ids: query.data.excluded_memory_ids,
        }));
      }
    }
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const latest = await getFounderConstraints(workspaceId);
      return putFounderConstraints(workspaceId, {
        ...draft,
        excluded_memory_ids: latest.excluded_memory_ids,
      });
    },
    onSuccess: (saved) => {
      setDraft(saved);
      setDirty(false);
      void queryClient.invalidateQueries({
        queryKey: ["founder-constraints", workspaceId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["review-eligibility", workspaceId],
      });
      toast.success("Constraints saved");
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? parseApiDetail(err.body) : "Could not save constraints",
      );
    },
  });

  const patchDraft = (patch: Partial<FounderConstraints>) => {
    setDirty(true);
    setDraft((d) => ({ ...d, ...patch }));
  };

  return (
    <section aria-labelledby="founder-constraints-heading" className="space-y-3">
      <div className="space-y-1">
        <h2
          id="founder-constraints-heading"
          className="font-sans text-section font-semibold text-ink"
        >
          Founder constraints
        </h2>
        <p className="text-sm text-ink-muted">
          Personalize experiment effort and weekly reminders. Nothing writes to Case
          until you accept a proposal.
        </p>
      </div>

      <div className="grid gap-3 border border-rule bg-surface p-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="hours-per-week">Hours / week</Label>
          <Input
            id="hours-per-week"
            inputMode="decimal"
            value={draft.hours_per_week ?? ""}
            onChange={(e) => patchDraft({ hours_per_week: numOrNull(e.target.value) })}
            placeholder="e.g. 5"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="budget-dollars">Budget ($)</Label>
          <Input
            id="budget-dollars"
            inputMode="decimal"
            value={draft.budget_dollars ?? ""}
            onChange={(e) => patchDraft({ budget_dollars: numOrNull(e.target.value) })}
            placeholder="e.g. 200"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="access">Access</Label>
          <select
            id="access"
            className="h-10 w-full rounded-sm border border-rule bg-surface px-3 text-sm text-ink"
            value={draft.access ?? ""}
            onChange={(e) =>
              patchDraft({
                access: (e.target.value || null) as FounderAccess | null,
              })
            }
          >
            <option value="">Not set</option>
            <option value="customers">Customers</option>
            <option value="experts">Experts</option>
            <option value="both">Both</option>
            <option value="neither">Neither yet</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="risk">Risk tolerance</Label>
          <select
            id="risk"
            className="h-10 w-full rounded-sm border border-rule bg-surface px-3 text-sm text-ink"
            value={draft.risk_tolerance ?? ""}
            onChange={(e) =>
              patchDraft({
                risk_tolerance: (e.target.value || null) as RiskTolerance | null,
              })
            }
          >
            <option value="">Not set</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="business-model">Business model (optional)</Label>
          <Input
            id="business-model"
            value={draft.business_model ?? ""}
            onChange={(e) =>
              patchDraft({
                business_model: e.target.value.trim() ? e.target.value : null,
              })
            }
            placeholder="e.g. B2B SaaS, marketplace"
          />
        </div>
        <label className="flex items-start gap-2 text-sm text-ink sm:col-span-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={draft.weekly_cadence}
            onChange={(e) => patchDraft({ weekly_cadence: e.target.checked })}
          />
          <span>
            Optional weekly cadence. When due, Case prompts a review that opens with
            what changed.
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm text-ink sm:col-span-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={draft.cross_idea_memory}
            onChange={(e) => patchDraft({ cross_idea_memory: e.target.checked })}
          />
          <span>
            Allow cross-idea insights from prior reviews on this machine. Off by
            default; workspace Case memory still applies.
          </span>
        </label>
        <div className="sm:col-span-2">
          <Button
            type="button"
            size="sm"
            disabled={saveMutation.isPending || query.isLoading}
            onClick={() => saveMutation.mutate()}
          >
            {saveMutation.isPending ? (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
            ) : null}
            Save constraints
          </Button>
        </div>
      </div>
    </section>
  );
}
