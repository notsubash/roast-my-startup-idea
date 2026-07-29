"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, FlaskConical, Loader2, Users } from "lucide-react";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/client";
import { parseApiDetail } from "@/lib/api/types-helpers";
import {
  listExperiments,
  validationDataQueryKey,
  validationOverviewQueryKey,
} from "@/lib/api/workspaces";
import {
  ensureCaseExperiment,
  normalizeExperimentTitle,
  seedFromRunExperiment,
} from "@/lib/experiment/ensure-case-experiment";
import {
  EXPERIMENT_STATUS_LABELS,
  formatEffort,
  type Experiment,
} from "@/lib/experiment/experiment";
import { experimentDisplayCopy } from "@/lib/experiment/experiment-display";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

import { caseValidationHref } from "./resolve-verdict-next-action";
import { RUN_PAGE_COPY } from "./run-page-copy";

const STATUS_CLASS: Record<Experiment["status"], string> = {
  suggested: "bg-paper-2 text-ink-muted",
  in_progress: "bg-ai/10 text-ai",
  submitted: "bg-conditional/10 text-conditional",
  reviewed: "bg-pass/10 text-pass",
};

export function ExperimentCard({
  experiment,
  className,
  workspaceId,
}: {
  experiment: Experiment;
  className?: string;
  workspaceId?: string | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const { headline, detail } = experimentDisplayCopy(experiment.title, experiment.hypothesis);

  const caseQuery = useQuery({
    queryKey: ["run-experiment-on-case", workspaceId, normalizeExperimentTitle(experiment.title)],
    queryFn: () => listExperiments(workspaceId!),
    enabled: Boolean(workspaceId),
    staleTime: 30_000,
  });

  const onCaseId =
    caseQuery.data?.find(
      (row) =>
        (row.status === "planned" || row.status === "active" || row.status === "completed") &&
        normalizeExperimentTitle(row.title) === normalizeExperimentTitle(experiment.title),
    )?.id ?? null;

  const addToCase = async () => {
    if (!workspaceId || pending || onCaseId) return;
    setPending(true);
    try {
      const { experiment: caseExp } = await ensureCaseExperiment(
        workspaceId,
        seedFromRunExperiment(experiment),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: validationDataQueryKey(workspaceId) }),
        queryClient.invalidateQueries({ queryKey: validationOverviewQueryKey(workspaceId) }),
        queryClient.invalidateQueries({ queryKey: ["run-experiment-on-case", workspaceId] }),
      ]);
      toast.success("Added to Case experiments");
      router.push(caseValidationHref(workspaceId, caseExp.id));
    } catch (error) {
      const message =
        error instanceof ApiError
          ? parseApiDetail(error.body)
          : "Could not add experiment to Case";
      toast.error(message ?? "Could not add experiment to Case");
    } finally {
      setPending(false);
    }
  };

  return (
    <section
      className={cn("border border-rule-soft bg-card", className)}
      aria-labelledby="experiment-heading"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-rule-soft px-4 py-2.5">
        <div className="flex items-center gap-2">
          <FlaskConical className="size-4 shrink-0 text-ink-muted" aria-hidden />
          <h3
            id="experiment-heading"
            className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted"
          >
            {RUN_PAGE_COPY.recommendedExperiment}
          </h3>
        </div>
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 font-sans text-xs font-semibold",
            onCaseId ? "bg-pass/10 text-pass" : STATUS_CLASS[experiment.status],
          )}
        >
          {onCaseId ? "On Case" : EXPERIMENT_STATUS_LABELS[experiment.status]}
        </span>
      </header>

      <div className="space-y-4 px-4 py-4">
        <div>
          <p className="whitespace-normal break-words font-sans text-sm font-semibold leading-snug text-ink">
            {headline}
          </p>
          {detail ? (
            <p className="mt-1.5 font-sans text-sm leading-relaxed text-ink-muted">{detail}</p>
          ) : null}
        </div>

        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <Users className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
            <div>
              <dt className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {RUN_PAGE_COPY.experimentAudience}
              </dt>
              <dd className="mt-0.5 font-sans text-sm text-ink">{experiment.audience}</dd>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Clock className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
            <div>
              <dt className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {RUN_PAGE_COPY.experimentEffort}
              </dt>
              <dd className="mt-0.5 font-sans text-sm text-ink">
                {formatEffort(experiment.effortMinutes)}
              </dd>
            </div>
          </div>
        </dl>

        {experiment.questions.length > 0 && (
          <div>
            <p className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {RUN_PAGE_COPY.experimentQuestions}
            </p>
            <ol className="mt-2 list-none space-y-2" aria-label="Suggested validation questions">
              {experiment.questions.map((question, index) => (
                <li
                  key={index}
                  className="flex gap-2 font-sans text-sm leading-relaxed text-ink"
                >
                  <span className="w-5 shrink-0 font-mono text-xs font-bold text-ink-muted" aria-hidden>
                    {index + 1}.
                  </span>
                  {question}
                </li>
              ))}
            </ol>
          </div>
        )}

        {workspaceId ? (
          onCaseId ? (
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href={caseValidationHref(workspaceId, onCaseId)}>
                <Check className="mr-2 size-4 text-pass" aria-hidden />
                Open on Case
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending || caseQuery.isLoading}
              aria-busy={pending || undefined}
              onClick={() => void addToCase()}
            >
              {pending ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : null}
              Add to experiments
            </Button>
          )
        ) : null}
      </div>
    </section>
  );
}

/** Plain-text fallback when experiment entity flag is off. */
export function ExperimentLegacyText({
  experiment,
  className,
}: {
  experiment: Experiment;
  className?: string;
}) {
  return (
    <section
      className={cn("flex items-start gap-3 border border-rule-soft bg-card px-4 py-3", className)}
      aria-labelledby="experiment-heading"
    >
      <FlaskConical className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
      <div>
        <h3
          id="experiment-heading"
          className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted"
        >
          {RUN_PAGE_COPY.recommendedExperiment}
        </h3>
        <p className="mt-2 font-sans text-sm leading-relaxed text-ink">{experiment.title}</p>
      </div>
    </section>
  );
}
