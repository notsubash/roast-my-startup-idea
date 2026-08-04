"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Target } from "lucide-react";

import { getRunPanel, runPanelQueryKey } from "@/lib/api/runs";
import { listWorkspaceRuns } from "@/lib/api/workspaces";
import { parseVerdict } from "@/lib/lineage/lineage";
import { JUDGE_META } from "@/lib/sse/judges";
import { JUDGE_ORDER, type JudgeId, type Verdict } from "@/lib/sse/types";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/ui/skeleton";

import { parseStructuredSynthesis } from "@/features/run/structured-synthesis";
import { RUN_PAGE_COPY } from "@/features/run/run-page-copy";
import { ConfidenceBars } from "@/features/iteration/confidence-bars";
import { parseConfidenceSnapshot } from "@/lib/confidence/confidence";

function orderedVerdicts(raw: unknown[]): Verdict[] {
  const byJudge = new Map<JudgeId, Verdict>();
  for (const item of raw) {
    const verdict = parseVerdict(item);
    if (verdict) byJudge.set(verdict.judge, verdict);
  }
  return JUDGE_ORDER.map((id) => byJudge.get(id)).filter(
    (verdict): verdict is Verdict => verdict !== undefined,
  );
}

/** Latest completed review: priority, problems, and short judge takes — lives on Case Overview. */
export function CaseLatestReview({ workspaceId }: { workspaceId: string }) {
  const runsQuery = useQuery({
    queryKey: ["workspace-runs", workspaceId, "latest-review"],
    queryFn: () => listWorkspaceRuns(workspaceId, { limit: 8 }),
  });

  const latestCompleted = runsQuery.data?.runs.find((run) => run.status === "completed");

  const panelQuery = useQuery({
    queryKey: runPanelQueryKey(latestCompleted?.run_id ?? ""),
    queryFn: () => getRunPanel(latestCompleted!.run_id),
    enabled: Boolean(latestCompleted?.run_id),
    staleTime: 60_000,
  });

  if (runsQuery.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }

  if (!latestCompleted) return null;

  if (panelQuery.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }

  if (!panelQuery.data) return null;

  const structured = parseStructuredSynthesis(panelQuery.data.structured_synthesis);
  const verdicts = orderedVerdicts(panelQuery.data.verdicts);
  const confidenceSnapshot = parseConfidenceSnapshot(panelQuery.data.confidence_snapshot);
  const problems = structured?.top_problems?.slice(0, 3) ?? [];
  const priority = structured?.highest_priority?.trim() || null;
  const runHref = `/run/${latestCompleted.run_id}`;

  if (!priority && problems.length === 0 && verdicts.length === 0 && !confidenceSnapshot) {
    return null;
  }

  return (
    <section aria-labelledby="latest-review-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="latest-review-heading" className="font-sans text-section font-semibold text-ink">
            From last review
          </h2>
          <p className="mt-1 font-sans text-sm text-ink-muted">
            What the judges left you to prove next.
          </p>
        </div>
        <Link
          href={runHref}
          className="font-sans text-sm font-medium text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
        >
          Open full review
        </Link>
      </div>

      {priority ? (
        <div className="rounded-ui border border-cta/30 bg-cta/5 px-4 py-3">
          <p className="inline-flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-[0.12em] text-cta">
            <Target className="size-3.5" aria-hidden />
            {RUN_PAGE_COPY.highestPriority}
          </p>
          <p className="mt-1.5 font-sans text-sm font-medium leading-relaxed text-ink">{priority}</p>
        </div>
      ) : null}

      <ConfidenceBars
        snapshot={confidenceSnapshot}
        structuredSynthesis={panelQuery.data.structured_synthesis}
        verdicts={verdicts}
        className="rounded-ui border border-rule-soft bg-card px-4 py-4"
        defaultWhyOpen
      />

      {problems.length > 0 ? (
        <div className="rounded-ui border border-rule-soft bg-card px-4 py-3">
          <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-subtle">
            {RUN_PAGE_COPY.topProblems}
          </h3>
          <ol className="mt-2 list-none space-y-2">
            {problems.map((problem, index) => (
              <li key={problem} className="flex gap-3 font-sans text-sm leading-relaxed text-ink">
                <span className="w-5 shrink-0 font-mono text-xs font-bold text-ink-muted" aria-hidden>
                  {index + 1}.
                </span>
                {problem}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {verdicts.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {verdicts.map((verdict) => {
            const meta = JUDGE_META[verdict.judge];
            return (
              <li
                key={verdict.judge}
                className="rounded-ui border border-rule-soft bg-card px-4 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-2 font-sans text-sm font-semibold text-ink">
                    <span className={cn("size-2 rounded-full", meta.dotClass)} aria-hidden />
                    {meta.name}
                  </p>
                  <span className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                    {verdict.verdict}
                  </span>
                </div>
                <p className="mt-2 font-sans text-sm leading-relaxed text-ink-muted">
                  {verdict.roast.trim() || verdict.key_concern}
                </p>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
