"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import {
  listBeliefUpdates,
  type BeliefKind,
  type BeliefUpdate,
} from "@/lib/api/workspaces";
import type { Assumption } from "@/lib/api/workspaces";
import { Skeleton } from "@/ui/skeleton";

const KIND_LABEL: Record<BeliefKind, string> = {
  strengthened: "Strengthened",
  weakened: "Weakened",
  unchanged: "Unchanged",
  reframed: "Reframed",
};

const KIND_CLASS: Record<BeliefKind, string> = {
  strengthened: "text-pass",
  weakened: "text-fail",
  unchanged: "text-ink-muted",
  reframed: "text-conditional",
};

function beliefCite(update: BeliefUpdate, workspaceId: string): ReactNode {
  const parts: ReactNode[] = [];
  if (update.evidence_ids.length) {
    const first = update.evidence_ids[0];
    parts.push(
      <Link
        key="ev"
        href={`/workspaces/${workspaceId}/validation/evidence?evidence=${encodeURIComponent(first)}`}
        className="underline decoration-rule-soft hover:text-ink"
      >
        {update.evidence_ids.length === 1
          ? "1 evidence item"
          : `${update.evidence_ids.length} evidence items`}
      </Link>,
    );
  }
  if (update.experiment_id) {
    parts.push(
      <Link
        key="exp"
        href={`/workspaces/${workspaceId}/validation/experiments?experiment=${encodeURIComponent(update.experiment_id)}`}
        className="underline decoration-rule-soft hover:text-ink"
      >
        experiment
      </Link>,
    );
  }
  if (update.worksheet_version_id) parts.push(<span key="ws">worksheet version</span>);
  if (update.run_id) parts.push(<span key="run">run</span>);
  if (!parts.length) return "uncited";
  return parts.map((part, index) => (
    <span key={index}>
      {index > 0 ? " · " : null}
      {part}
    </span>
  ));
}

export function BeliefUpdatesPanel({
  workspaceId,
  assumptions,
}: {
  workspaceId: string;
  assumptions: Assumption[];
}) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["belief-updates", workspaceId],
    queryFn: () => listBeliefUpdates(workspaceId),
  });

  const assumptionLabel = (id: string) =>
    assumptions.find((a) => a.id === id)?.statement ?? id;

  return (
    <section aria-labelledby="belief-updates-heading" className="space-y-3">
      <div>
        <h2
          id="belief-updates-heading"
          className="font-sans text-section font-semibold text-ink"
        >
          Belief updates
        </h2>
        <p className="mt-1 font-sans text-sm text-ink-muted">
          What changed after evidence, and why — not score movement.
        </p>
      </div>

      {isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : isError ? (
        <p className="font-sans text-sm text-fail">
          Could not load belief updates.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => void refetch()}
          >
            Retry
          </button>
        </p>
      ) : !data?.length ? (
        <p className="font-sans text-sm text-ink-muted">
          No belief updates yet. Accept a support or contradict link when logging
          evidence to record one.
        </p>
      ) : (
        <ul className="space-y-2">
          {data.slice(0, 8).map((update) => (
            <li
              key={update.id}
              className="rounded-ui border border-rule-soft bg-paper-2/60 px-4 py-3"
            >
              <div className="flex flex-wrap items-baseline gap-2">
                <span
                  className={`font-sans text-sm font-semibold ${KIND_CLASS[update.kind]}`}
                >
                  {KIND_LABEL[update.kind]}
                </span>
                <span className="font-sans text-xs text-ink-subtle">
                  {beliefCite(update, workspaceId)}
                </span>
              </div>
              <p className="mt-1 font-sans text-sm text-ink">
                {assumptionLabel(update.assumption_id)}
              </p>
              <p className="mt-1 font-sans text-xs leading-relaxed text-ink-muted">
                {update.rationale}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
