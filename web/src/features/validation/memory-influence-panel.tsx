"use client";

/**
 * THESIS: Show which prior Case state shaped an assist, and let the founder
 * quarantine a citation without mutating belief or evidence.
 * OWN-WORLD: Precision Workbench — flat surface, hairline list, ink actions.
 * STORY: Founder sees influence, excludes noise, next coach run respects it.
 * FIRST VIEWPORT: summary line, then citation rows with Exclude.
 * FORM: Operate extension inside Case assist panels.
 */

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  excludeMemoryCitation,
  type MemoryInfluence,
} from "@/lib/api/workspaces";
import { ApiError } from "@/lib/api/client";
import { parseApiDetail } from "@/lib/api/types-helpers";
import { Button } from "@/ui/button";

type MemoryInfluencePanelProps = {
  workspaceId: string;
  influence: MemoryInfluence | null | undefined;
};

export function MemoryInfluencePanel({
  workspaceId,
  influence,
}: MemoryInfluencePanelProps) {
  const queryClient = useQueryClient();
  const [excludedIds, setExcludedIds] = useState<string[]>(
    () => influence?.excluded_ids ?? [],
  );
  const [prevInfluence, setPrevInfluence] = useState(influence);
  // ponytail: adjust local mirror when server influence identity changes (React render sync).
  if (influence !== prevInfluence) {
    setPrevInfluence(influence);
    setExcludedIds(influence?.excluded_ids ?? []);
  }

  const excludeMutation = useMutation({
    mutationFn: ({ id, exclude }: { id: string; exclude: boolean }) =>
      excludeMemoryCitation(workspaceId, id, exclude),
    onSuccess: (constraints) => {
      setExcludedIds(constraints.excluded_memory_ids);
      void queryClient.invalidateQueries({
        queryKey: ["founder-constraints", workspaceId],
      });
      toast.success("Memory preference saved");
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? parseApiDetail(err.body) : "Could not update memory",
      );
    },
  });

  if (!influence || (!influence.summary && influence.citations.length === 0)) {
    return null;
  }

  const excluded = new Set(excludedIds);

  return (
    <div className="space-y-2 border-t border-rule pt-3">
      <p className="font-sans text-label font-medium text-ink">What shaped this</p>
      {influence.summary ? (
        <p className="text-sm text-ink-muted">{influence.summary}</p>
      ) : null}
      {influence.citations.length > 0 ? (
        <ul className="space-y-2">
          {influence.citations.map((cite) => {
            const isExcluded = excluded.has(cite.id);
            return (
              <li
                key={`${cite.kind}:${cite.id}`}
                className="flex flex-wrap items-start justify-between gap-2 border-b border-rule py-2 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink">{cite.label}</p>
                  <p className="text-caption text-ink-subtle">{cite.influence}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={excludeMutation.isPending}
                  onClick={() =>
                    excludeMutation.mutate({
                      id: cite.id,
                      exclude: !isExcluded,
                    })
                  }
                >
                  {isExcluded ? "Include again" : "Exclude"}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="text-caption text-ink-subtle">
        Excluding stops this item from shaping the next coach or weekly review. It does
        not delete evidence or belief updates.
      </p>
    </div>
  );
}
