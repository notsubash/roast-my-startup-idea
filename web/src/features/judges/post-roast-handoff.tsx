"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  createAssumption,
  createEvidence,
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

const KIND_LABEL: Record<RunHandoffItem["kind"], string> = {
  assumption: "Assumption",
  evidence_target: "Evidence ask",
  experiment: "Experiment",
};

function handoffAppliedKey(runId: string) {
  return `gavel-handoff-applied:${runId}`;
}

function readApplied(runId: string): boolean {
  try {
    return sessionStorage.getItem(handoffAppliedKey(runId)) === "1";
  } catch {
    return false;
  }
}

function writeApplied(runId: string) {
  try {
    sessionStorage.setItem(handoffAppliedKey(runId), "1");
  } catch {
    /* private mode — re-click may duplicate until refresh clears UI state */
  }
}

async function createHandoffItem(workspaceId: string, item: RunHandoffItem) {
  if (item.kind === "assumption") {
    return createAssumption(workspaceId, { statement: item.title });
  }
  if (item.kind === "evidence_target") {
    return createEvidence(workspaceId, {
      type: "founder_note",
      content: item.detail,
      strength: "weak",
      source: item.source_judge ? `Judge: ${item.source_judge}` : "Post-roast handoff",
      occurred_at: null,
      assumption_ids: [],
      experiment_id: null,
    });
  }
  const { experiment } = await ensureCaseExperiment(workspaceId, {
    title: item.title,
    hypothesis: item.detail,
  });
  return experiment;
}

/** Handoff into Case only — not a second workbench (docs/loop-contract.md). */
export function PostRoastHandoff({
  workspaceId,
  runId,
  items,
}: {
  workspaceId: string;
  runId: string;
  items: RunHandoffItem[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [applied, setApplied] = useState(() => readApplied(runId));
  const [focusExperimentId, setFocusExperimentId] = useState<string | null>(null);
  const caseHref = caseValidationHref(workspaceId, focusExperimentId);

  const mutation = useMutation({
    mutationFn: async () => {
      // Sequential: ensureCaseExperiment list+create races if experiment kinds run in parallel.
      const results: PromiseSettledResult<unknown>[] = [];
      for (const item of items) {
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
        throw first && first.status === "rejected" ? first.reason : new Error("All handoff creates failed");
      }
      // Prefer last experiment create (ingest appends synthesis experiment last).
      let nextFocus: string | null = null;
      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        if (result.status !== "fulfilled" || items[i]?.kind !== "experiment") continue;
        const value = result.value as Experiment;
        if (value?.id) nextFocus = value.id;
      }
      return { ok, failed, focusExperimentId: nextFocus };
    },
    onSuccess: async ({ ok, failed, focusExperimentId: nextFocus }) => {
      writeApplied(runId);
      setApplied(true);
      setFocusExperimentId(nextFocus);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: validationDataQueryKey(workspaceId) }),
        queryClient.invalidateQueries({ queryKey: validationOverviewQueryKey(workspaceId) }),
      ]);
      if (failed > 0) {
        toast.error(`Added ${ok} of ${items.length} to Case — finish the rest there`);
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

  return (
    <Card className="space-y-4 p-5">
      <div>
        <h3 className="font-sans text-body font-semibold text-ink">Recommended for Case</h3>
        <p className="mt-1 font-sans text-sm text-ink-muted">
          {applied
            ? "Already on Case Validation — finish the work there."
            : "Add to Case, then work there. This list is not a second workbench."}
        </p>
      </div>
      <ul className="space-y-2">
        {items.map((item, index) => (
          <li
            key={`${item.kind}-${index}`}
            className="border border-rule-soft px-4 py-3 font-sans text-sm text-ink"
          >
            <p className="text-xs font-semibold uppercase tracking-widest text-ink-subtle">
              {KIND_LABEL[item.kind]}
            </p>
            <p className="mt-1">{item.title}</p>
          </li>
        ))}
      </ul>
      {applied ? (
        <Button type="button" asChild>
          <Link href={caseHref}>{RUN_PAGE_COPY.continueOnCase}</Link>
        </Button>
      ) : (
        <Button
          type="button"
          disabled={mutation.isPending}
          aria-busy={mutation.isPending || undefined}
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : null}
          Add to Case
        </Button>
      )}
    </Card>
  );
}
