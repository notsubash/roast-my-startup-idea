"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  createAssumption,
  listAssumptions,
  listExperiments,
  validationDataQueryKey,
  validationOverviewQueryKey,
  type Experiment,
  type RunHandoffItem,
} from "@/lib/api/workspaces";
import { ApiError } from "@/lib/api/client";
import { parseApiDetail } from "@/lib/api/types-helpers";
import { ensureCaseExperiment } from "@/lib/experiment/ensure-case-experiment";
import { caseValidationHref } from "@/features/run/resolve-verdict-next-action";
import { RUN_PAGE_COPY } from "@/features/run/run-page-copy";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";

import { isHandoffItemOnCase, normalizeHandoffText } from "./handoff-on-case";

const KIND_LABEL: Record<RunHandoffItem["kind"], string> = {
  assumption: "Assumption",
  evidence_target: "Proof target",
  experiment: "Experiment",
};

async function ensureCaseAssumption(workspaceId: string, statement: string) {
  const existing = await listAssumptions(workspaceId);
  const key = normalizeHandoffText(statement);
  const match = existing.find((a) => normalizeHandoffText(a.statement) === key);
  if (match) return match;
  return createAssumption(workspaceId, { statement });
}

async function createHandoffItem(workspaceId: string, item: RunHandoffItem) {
  if (item.kind === "assumption") {
    return ensureCaseAssumption(workspaceId, item.title);
  }
  // evidence_target + experiment → planned Case experiment (not founder_note "proof")
  const { experiment } = await ensureCaseExperiment(workspaceId, {
    title: item.title,
    hypothesis: item.detail,
  });
  return experiment;
}

/** Handoff into Case only — not a second workbench (docs/loop-contract.md). */
export function PostRoastHandoff({
  workspaceId,
  runId: _runId,
  items,
}: {
  workspaceId: string;
  runId: string;
  items: RunHandoffItem[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [focusExperimentId, setFocusExperimentId] = useState<string | null>(null);
  const caseHref = caseValidationHref(workspaceId, focusExperimentId);

  // Separate key — do not reuse validationDataQueryKey (full bundle shape).
  const caseQuery = useQuery({
    queryKey: ["handoff-case-match", workspaceId],
    queryFn: async () => {
      const [assumptions, experiments] = await Promise.all([
        listAssumptions(workspaceId),
        listExperiments(workspaceId),
      ]);
      return { assumptions, experiments };
    },
  });

  const onCase = useMemo(() => {
    const assumptions = caseQuery.data?.assumptions ?? [];
    const experiments = caseQuery.data?.experiments ?? [];
    return items.map((item) => isHandoffItemOnCase(item, assumptions, experiments));
  }, [caseQuery.data, items]);

  const allOnCase = onCase.length > 0 && onCase.every(Boolean);
  const selectedPending = [...selected].filter((i) => !onCase[i]);

  const mutation = useMutation({
    mutationFn: async (indices: number[]) => {
      // Sequential: ensureCaseExperiment list+create races if experiment kinds run in parallel.
      const results: PromiseSettledResult<unknown>[] = [];
      const picked = indices.map((i) => items[i]).filter(Boolean);
      for (const item of picked) {
        try {
          results.push({ status: "fulfilled", value: await createHandoffItem(workspaceId, item) });
        } catch (reason) {
          results.push({ status: "rejected", reason });
        }
      }
      const ok = results.filter((r) => r.status === "fulfilled").length;
      const failed = results.length - ok;
      if (ok === 0) {
        const first = results.find((r) => r.status === "rejected");
        throw first && first.status === "rejected"
          ? first.reason
          : new Error("All handoff creates failed");
      }
      let nextFocus: string | null = null;
      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        const kind = picked[i]?.kind;
        if (result.status !== "fulfilled" || (kind !== "experiment" && kind !== "evidence_target")) {
          continue;
        }
        const value = result.value as Experiment;
        if (value?.id) nextFocus = value.id;
      }
      return { ok, failed, total: picked.length, focusExperimentId: nextFocus };
    },
    onSuccess: async ({ ok, failed, total, focusExperimentId: nextFocus }) => {
      setSelected(new Set());
      setFocusExperimentId(nextFocus);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["handoff-case-match", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: validationDataQueryKey(workspaceId) }),
        queryClient.invalidateQueries({ queryKey: validationOverviewQueryKey(workspaceId) }),
      ]);
      if (failed > 0) {
        toast.error(`Added ${ok} of ${total} to Case — finish the rest there`);
      } else {
        toast.success(`Added ${ok} to Case — work there next`);
      }
      router.push(caseValidationHref(workspaceId, nextFocus));
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? parseApiDetail(error.body) : "Could not save handoff items";
      toast.error(message ?? "Could not save handoff items");
    },
  });

  if (items.length === 0) return null;

  const toggle = (index: number) => {
    if (onCase[index]) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <Card className="space-y-4 p-5">
      <div>
        <h3 className="font-sans text-body font-semibold text-ink">Recommended for Case</h3>
        <p className="mt-1 font-sans text-sm text-ink-muted">
          {allOnCase
            ? "Already on Case Validation — finish the work there."
            : "Pick what to add to Case, then work there. This list is not a second workbench."}
        </p>
      </div>
      <ul className="space-y-2">
        {items.map((item, index) => {
          const already = onCase[index];
          const checked = already || selected.has(index);
          const id = `handoff-item-${index}`;
          return (
            <li
              key={`${item.kind}-${index}`}
              className="border border-rule-soft px-4 py-3 font-sans text-sm text-ink"
            >
              <label
                htmlFor={id}
                className={`flex items-start gap-3 ${already ? "cursor-default" : "cursor-pointer"}`}
              >
                <input
                  id={id}
                  type="checkbox"
                  checked={checked}
                  disabled={already || mutation.isPending || caseQuery.isLoading}
                  onChange={() => toggle(index)}
                  className="mt-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-widest text-ink-subtle">
                      {KIND_LABEL[item.kind]}
                    </span>
                    {already ? (
                      <span className="text-xs font-medium text-ink-muted">On Case</span>
                    ) : null}
                  </span>
                  <span className="mt-1 block">{item.title}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {allOnCase ? (
        <Button type="button" asChild>
          <Link href={caseHref}>{RUN_PAGE_COPY.continueOnCase}</Link>
        </Button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" asChild>
            <Link href={caseHref}>{RUN_PAGE_COPY.continueOnCase}</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={mutation.isPending || selectedPending.length === 0 || caseQuery.isLoading}
            aria-busy={mutation.isPending || undefined}
            onClick={() => mutation.mutate(selectedPending)}
          >
            {mutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : null}
            {selectedPending.length > 1
              ? `Add ${selectedPending.length} to Case`
              : "Add to Case"}
          </Button>
        </div>
      )}
    </Card>
  );
}
