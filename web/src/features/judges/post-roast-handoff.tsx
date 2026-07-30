"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  createAssumption,
  listAssumptions,
  listExperiments,
  updateAssumption,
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
import { confirmProvenance } from "@/features/validation/assist-writeback";
import { cn } from "@/lib/utils";

import { isHandoffItemOnCase, normalizeHandoffText } from "./handoff-on-case";

const KIND_ORDER: RunHandoffItem["kind"][] = [
  "experiment",
  "evidence_target",
  "assumption",
];

const KIND_LABEL: Record<RunHandoffItem["kind"], string> = {
  assumption: "Assumption",
  evidence_target: "Proof target",
  experiment: "Experiment",
};

const KIND_HINT: Record<RunHandoffItem["kind"], string> = {
  assumption: "Claims to track on Case until proven or retired.",
  evidence_target: "Proof bars that turn a concern into a falsifiable check.",
  experiment: "The next validation step to run this week.",
};

function defaultSelectedIndex(pending: { item: RunHandoffItem; index: number }[]): number | null {
  const experiment = pending.find(({ item }) => item.kind === "experiment");
  if (experiment) return experiment.index;
  return pending[0]?.index ?? null;
}

async function ensureCaseAssumption(
  workspaceId: string,
  statement: string,
  disconfirmingCriteria?: string,
  sourceRunId?: string,
) {
  const existing = await listAssumptions(workspaceId);
  const key = normalizeHandoffText(statement);
  const match = existing.find((a) => normalizeHandoffText(a.statement) === key);
  const aiProvenance = confirmProvenance(
    { assist_type: "handoff" },
    { source_run_id: sourceRunId ?? null },
  );
  if (match) {
    if (
      disconfirmingCriteria &&
      match.disconfirming_criteria !== disconfirmingCriteria
    ) {
      return updateAssumption(workspaceId, match.id, {
        disconfirming_criteria: disconfirmingCriteria,
        ai_provenance: aiProvenance,
      });
    }
    return match;
  }
  return createAssumption(workspaceId, {
    statement,
    disconfirming_criteria: disconfirmingCriteria,
    ai_provenance: aiProvenance,
  });
}

async function createHandoffItem(
  workspaceId: string,
  item: RunHandoffItem,
  sourceRunId: string,
) {
  const aiProvenance = confirmProvenance(
    { assist_type: "handoff" },
    { source_run_id: sourceRunId },
  );
  if (item.kind === "assumption") {
    return ensureCaseAssumption(workspaceId, item.title, undefined, sourceRunId);
  }
  if (item.kind === "evidence_target") {
    const assumption = await ensureCaseAssumption(
      workspaceId,
      item.title,
      item.detail,
      sourceRunId,
    );
    const { experiment } = await ensureCaseExperiment(
      workspaceId,
      { title: item.title, hypothesis: item.detail },
      {
        assumptionId: assumption.id,
        passFailThreshold: item.detail,
        method: "Proof check from review handoff",
        aiProvenance,
      },
    );
    return experiment;
  }
  const { experiment } = await ensureCaseExperiment(
    workspaceId,
    {
      title: item.title,
      hypothesis: item.detail,
    },
    { aiProvenance },
  );
  return experiment;
}

type IndexedItem = { item: RunHandoffItem; index: number };

/** Handoff into Case only — not a second workbench (docs/loop-contract.md). */
export function PostRoastHandoff({
  workspaceId,
  runId,
  items,
  /** When true (completed Run), collapse behind disclosure so Open on Case stays primary. */
  compact = false,
}: {
  workspaceId: string;
  runId: string;
  items: RunHandoffItem[];
  compact?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [focusExperimentId, setFocusExperimentId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(!compact);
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

  const pendingItems = useMemo(
    () =>
      items
        .map((item, index) => ({ item, index }))
        .filter(({ index }) => !onCase[index]),
    [items, onCase],
  );

  const pendingByKind = useMemo(() => {
    const groups: { kind: RunHandoffItem["kind"]; rows: IndexedItem[] }[] = [];
    for (const kind of KIND_ORDER) {
      const rows = pendingItems.filter(({ item }) => item.kind === kind);
      if (rows.length > 0) groups.push({ kind, rows });
    }
    return groups;
  }, [pendingItems]);

  const onCaseCount = onCase.filter(Boolean).length;
  const allOnCase = items.length > 0 && pendingItems.length === 0;
  const selectedPending = [...selected].filter((i) => !onCase[i]);

  const ensureDefaultSelection = () => {
    setSelected((prev) => {
      if (prev.size > 0) return prev;
      const top = defaultSelectedIndex(pendingItems);
      return top === null ? prev : new Set([top]);
    });
  };

  useEffect(() => {
    if (!compact && !caseQuery.isLoading && pendingItems.length > 0) {
      ensureDefaultSelection();
    }
    // ponytail: only seed once when Case match loads; user can clear selection after.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot seed
  }, [compact, caseQuery.isLoading, pendingItems.length]);

  const mutation = useMutation({
    mutationFn: async (indices: number[]) => {
      // Sequential: ensureCaseExperiment list+create races if experiment kinds run in parallel.
      const results: PromiseSettledResult<unknown>[] = [];
      const picked = indices.map((i) => items[i]).filter(Boolean);
      for (const item of picked) {
        try {
          results.push({
            status: "fulfilled",
            value: await createHandoffItem(workspaceId, item, runId),
          });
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
        if (
          result.status !== "fulfilled" ||
          (kind !== "experiment" && kind !== "evidence_target")
        ) {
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
        queryClient.invalidateQueries({
          queryKey: ["handoff-case-match", workspaceId],
        }),
        queryClient.invalidateQueries({
          queryKey: validationDataQueryKey(workspaceId),
        }),
        queryClient.invalidateQueries({
          queryKey: validationOverviewQueryKey(workspaceId),
        }),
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
        error instanceof ApiError
          ? parseApiDetail(error.body)
          : "Could not save handoff items";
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

  // Already handed off — Case is the ledger; don't keep a second checklist here.
  if (allOnCase) {
    return (
      <section
        aria-labelledby="handoff-heading"
        className="rounded-ui border border-pass/30 bg-pass/5 px-5 py-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3
              id="handoff-heading"
              className="font-sans text-body font-semibold text-ink"
            >
              On Case
            </h3>
            <p className="mt-1 font-sans text-sm text-ink-muted">
              All {items.length} recommendation{items.length === 1 ? "" : "s"} from this
              review are already on Case Validation. Finish the work there.
            </p>
          </div>
          <Button type="button" asChild>
            <Link href={caseHref}>{RUN_PAGE_COPY.continueOnCase}</Link>
          </Button>
        </div>
      </section>
    );
  }

  const checklist = (
    <>
      <div className="space-y-5">
        {pendingByKind.map(({ kind, rows }) => (
          <div key={kind} className="space-y-2">
            <div className="border-b border-rule-soft pb-2">
              <p className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-subtle">
                {KIND_LABEL[kind]}
                <span className="ml-2 font-mono font-normal normal-case tracking-normal text-ink-muted">
                  {rows.length}
                </span>
              </p>
              <p className="mt-0.5 font-sans text-xs text-ink-muted">
                {KIND_HINT[kind]}
              </p>
            </div>
            <ul className="space-y-1.5">
              {rows.map(({ item, index }) => {
                const checked = selected.has(index);
                const id = `handoff-item-${index}`;
                return (
                  <li key={`${item.kind}-${index}`}>
                    <label
                      htmlFor={id}
                      className="flex cursor-pointer items-start gap-3 rounded-ui px-2 py-2.5 hover:bg-paper-2/60"
                    >
                      <input
                        id={id}
                        type="checkbox"
                        checked={checked}
                        disabled={mutation.isPending || caseQuery.isLoading}
                        onChange={() => toggle(index)}
                        className="mt-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
                      />
                      <span className="min-w-0 flex-1 font-sans text-sm text-ink">
                        {item.title}
                      </span>
                      {checked ? (
                        <Check
                          className="mt-0.5 size-4 shrink-0 text-pass"
                          aria-hidden
                        />
                      ) : null}
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-rule-soft pt-4">
        {!compact ? (
          <Button type="button" asChild>
            <Link href={caseHref}>{RUN_PAGE_COPY.continueOnCase}</Link>
          </Button>
        ) : null}
        <Button
          type="button"
          variant={compact ? "default" : "outline"}
          disabled={
            mutation.isPending || selectedPending.length === 0 || caseQuery.isLoading
          }
          aria-busy={mutation.isPending || undefined}
          onClick={() => mutation.mutate(selectedPending)}
        >
          {mutation.isPending ? (
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
          ) : null}
          {selectedPending.length > 1
            ? `Add ${selectedPending.length} to Case`
            : "Add to Case"}
        </Button>
      </div>
    </>
  );

  if (compact) {
    return (
      <section
        aria-labelledby="handoff-heading"
        className="rounded-ui border border-rule-soft bg-card"
      >
        <button
          type="button"
          id="handoff-heading"
          aria-expanded={expanded}
          className="flex w-full items-center gap-3 px-5 py-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
          onClick={() => {
            const next = !expanded;
            setExpanded(next);
            if (next) ensureDefaultSelection();
          }}
        >
          <span className="min-w-0 flex-1">
            <span className="block font-sans text-body font-semibold text-ink">
              Add more from this review
            </span>
            <span className="mt-0.5 block font-sans text-sm text-ink-muted">
              {pendingItems.length} more item{pendingItems.length === 1 ? "" : "s"}
              {onCaseCount > 0 ? ` · ${onCaseCount} already on Case` : ""}. The proof
              step above is the primary next action.
            </span>
          </span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-ink-muted transition-transform motion-reduce:transition-none",
              expanded && "rotate-180",
            )}
            aria-hidden
          />
        </button>
        {expanded ? <div className="space-y-4 border-t border-rule-soft px-5 pb-5 pt-4">{checklist}</div> : null}
      </section>
    );
  }

  return (
    <section
      aria-labelledby="handoff-heading"
      className="space-y-4 rounded-ui border border-rule-soft bg-card p-5"
    >
      <div>
        <h3 id="handoff-heading" className="font-sans text-body font-semibold text-ink">
          Recommended for Case
        </h3>
        <p className="mt-1 font-sans text-sm text-ink-muted">
          Pick what to add, then work on Case. This list is a handoff, not a second
          workbench.
          {onCaseCount > 0
            ? ` ${onCaseCount} already on Case — hidden from this list.`
            : null}
        </p>
      </div>
      {checklist}
    </section>
  );
}
