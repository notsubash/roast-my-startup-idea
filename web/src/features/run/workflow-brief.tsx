"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Check, FolderOpen, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/client";
import { parseApiDetail } from "@/lib/api/types-helpers";
import {
  validationDataQueryKey,
  validationOverviewQueryKey,
} from "@/lib/api/workspaces";
import { heatCtaClass } from "@/lib/cta-classes";
import {
  ensureCaseExperiment,
  seedFromRunExperiment,
} from "@/lib/experiment/ensure-case-experiment";
import type { Experiment } from "@/lib/experiment/experiment";
import { formatEffort } from "@/lib/experiment/experiment";
import { experimentDisplayCopy } from "@/lib/experiment/experiment-display";
import type { Verdict } from "@/lib/sse/types";
import { cn } from "@/lib/utils";
import { MoreMenu, MoreMenuItem } from "@/ui/more-menu";

import { RUN_PAGE_COPY } from "./run-page-copy";
import {
  caseValidationHref,
  countVerdictLabels,
  resolveVerdictNextAction,
  revisePitchHref,
} from "./resolve-verdict-next-action";
import { blockerPanelCopy } from "./same-copy";
import {
  parseDecisionVerdictProse,
  parseStructuredSynthesis,
  type OverallRecommendation,
} from "./structured-synthesis";

export function WorkflowBrief({
  synthesisProse,
  structuredSynthesis,
  verdicts,
  experiment,
  completed,
  evidenceLink,
  evidenceReplayPending = false,
  onCompleteExperiment,
  runId,
  workspaceId,
  className,
}: {
  synthesisProse: string | null;
  structuredSynthesis: unknown;
  verdicts: Verdict[];
  experiment: Experiment;
  completed: boolean;
  evidenceLink?: { href: string; label: string; useModal?: boolean } | null;
  evidenceReplayPending?: boolean;
  onCompleteExperiment?: () => void;
  runId?: string;
  workspaceId?: string | null;
  className?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [casePending, setCasePending] = useState(false);

  const hasContent = completed || Boolean(experiment.title.trim());
  if (!hasContent) return null;

  const structured =
    parseStructuredSynthesis(structuredSynthesis) ??
    (synthesisProse ? parseDecisionVerdictProse(synthesisProse) : null);
  const recommendation: OverallRecommendation | null =
    structured?.overall_recommendation ?? null;
  const verdictSummary = countVerdictLabels(verdicts);
  const coreReason =
    structured?.highest_priority?.trim() ||
    structured?.top_problems?.[0]?.trim() ||
    structured?.top_risks?.[0]?.trim() ||
    null;
  const blocker = coreReason;
  // Risks belong in Strengths & risks; disagreement belongs in debate change.
  // Do not invent a second "why" line from those shared fields.
  const { headline: shortBlocker, whyItMatters } = blockerPanelCopy({
    heroReason: coreReason,
    blocker,
    whyCandidate: null,
  });
  const { headline, detail } = experimentDisplayCopy(
    experiment.title,
    experiment.hypothesis,
  );
  const proofQuestions = experiment.questions.filter((q) => q.trim().length > 0).slice(0, 5);

  const primary =
    completed && runId
      ? resolveVerdictNextAction({
          runId,
          workspaceId,
          recommendation,
          verdictSummary: recommendation ? null : verdictSummary,
          evidenceSubmitted: Boolean(evidenceLink && !evidenceLink.useModal),
        })
      : null;

  // Can't open evidence modal without baseline — fall back to revise / open review.
  const resolvedPrimary =
    primary?.kind === "submit_evidence" && !evidenceLink && runId
      ? resolveVerdictNextAction({
          runId,
          workspaceId,
          recommendation: "GO",
        })
      : primary;

  const showCasePrimary = resolvedPrimary?.kind === "open_case";
  const showSubmitPrimary =
    resolvedPrimary?.kind === "submit_evidence" && Boolean(evidenceLink);
  const showRevisePrimary =
    resolvedPrimary?.kind === "revise_pitch" || resolvedPrimary?.kind === "open_review";
  const showViewPrimary =
    resolvedPrimary?.kind === "view_evidence" && Boolean(evidenceLink);
  const reviseHref = runId && workspaceId ? revisePitchHref(workspaceId, runId) : null;
  const showAppealInMore = Boolean(
    completed && showCasePrimary && onCompleteExperiment && evidenceLink?.useModal,
  );
  const showViewInMore = Boolean(
    completed && showCasePrimary && evidenceLink && !evidenceLink.useModal,
  );
  const showReviseInMore = Boolean(
    completed && runId && reviseHref && (showCasePrimary || showSubmitPrimary),
  );
  const showPrimaryCta =
    completed &&
    resolvedPrimary &&
    (showCasePrimary || showSubmitPrimary || showRevisePrimary || showViewPrimary);
  const hasDetail = Boolean(experiment.title.trim());

  const openCaseWithExperiment = async () => {
    if (!workspaceId || casePending) return;
    setCasePending(true);
    try {
      const { experiment: caseExp } = await ensureCaseExperiment(
        workspaceId,
        seedFromRunExperiment(experiment),
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: validationDataQueryKey(workspaceId),
        }),
        queryClient.invalidateQueries({
          queryKey: validationOverviewQueryKey(workspaceId),
        }),
      ]);
      router.push(caseValidationHref(workspaceId, caseExp.id));
    } catch (error) {
      const message =
        error instanceof ApiError
          ? parseApiDetail(error.body)
          : "Could not add experiment to Case";
      toast.error(message ?? "Could not add experiment to Case");
      // Still land on Case — board is usable even if persist failed.
      router.push(caseValidationHref(workspaceId));
    } finally {
      setCasePending(false);
    }
  };

  const primaryControl = showPrimaryCta ? (
    <div className="flex flex-wrap items-center gap-2">
      {showCasePrimary ? (
        <button
          type="button"
          className={heatCtaClass}
          disabled={casePending}
          aria-busy={casePending || undefined}
          onClick={() => void openCaseWithExperiment()}
        >
          {casePending ? (
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
          ) : null}
          {resolvedPrimary.label}
        </button>
      ) : evidenceReplayPending ? (
        <span className="font-sans text-sm text-ink-muted" aria-live="polite">
          {RUN_PAGE_COPY.evidenceStatusLoading}
        </span>
      ) : showSubmitPrimary && onCompleteExperiment && evidenceLink?.useModal ? (
        <button type="button" onClick={onCompleteExperiment} className={heatCtaClass}>
          {resolvedPrimary.label}
        </button>
      ) : showSubmitPrimary && evidenceLink ? (
        <a href={evidenceLink.href} className={heatCtaClass}>
          {resolvedPrimary.label}
        </a>
      ) : showViewPrimary && evidenceLink ? (
        <a href={evidenceLink.href} className={heatCtaClass}>
          {evidenceLink.label}
        </a>
      ) : showRevisePrimary ? (
        <Link href={resolvedPrimary.href} className={heatCtaClass}>
          {resolvedPrimary.label}
        </Link>
      ) : null}

      {showAppealInMore || showViewInMore || showReviseInMore ? (
        <MoreMenu label="More" align="right" iconOnly>
          {showAppealInMore && onCompleteExperiment ? (
            <MoreMenuItem
              onClick={onCompleteExperiment}
              disabled={evidenceReplayPending}
            >
              {RUN_PAGE_COPY.presentEvidenceToJudges}
            </MoreMenuItem>
          ) : null}
          {showViewInMore && evidenceLink ? (
            <MoreMenuItem href={evidenceLink.href}>
              {RUN_PAGE_COPY.viewEvidenceResult}
            </MoreMenuItem>
          ) : null}
          {showReviseInMore && reviseHref ? (
            <MoreMenuItem href={reviseHref}>{RUN_PAGE_COPY.revisePitch}</MoreMenuItem>
          ) : null}
        </MoreMenu>
      ) : null}
    </div>
  ) : null;

  return (
    <div id="next-action" className={cn("mt-5 scroll-mt-6", className)}>
      <div className="grid gap-4 lg:grid-cols-2">
        <section
          aria-label={RUN_PAGE_COPY.biggestBlocker}
          className="rounded-ui border border-conditional/40 bg-conditional/10 px-5 py-5"
        >
          <p className="inline-flex items-center gap-2 font-sans text-meta font-semibold uppercase tracking-widest text-ink">
            <ShieldAlert className="size-3.5 text-conditional" aria-hidden />
            {RUN_PAGE_COPY.biggestBlocker}
          </p>
          {shortBlocker ? (
            <p className="mt-2 font-sans text-base font-semibold leading-snug text-ink">
              {shortBlocker}
            </p>
          ) : !blocker ? (
            <p className="mt-2 font-sans text-sm font-semibold leading-relaxed text-ink">
              The panel did not name a single highest-priority blocker.
            </p>
          ) : !whyItMatters && proofQuestions.length === 0 ? (
            <p className="mt-2 font-sans text-sm leading-relaxed text-ink-muted">
              Named in the recommendation above. Use the next proof step when you
              are ready to falsify it.
            </p>
          ) : null}
          {whyItMatters ? (
            <div
              className={cn(
                "border-t border-conditional/25 pt-3",
                shortBlocker || !blocker ? "mt-4" : "mt-2",
              )}
            >
              <p className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {RUN_PAGE_COPY.whyItMatters}
              </p>
              <p className="mt-1.5 font-sans text-sm leading-relaxed text-ink">
                {whyItMatters}
              </p>
            </div>
          ) : null}
          {proofQuestions.length > 0 ? (
            <div
              className={cn(
                "border-t border-conditional/25 pt-3",
                shortBlocker || whyItMatters || !blocker ? "mt-4" : "mt-2",
              )}
            >
              <p className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {RUN_PAGE_COPY.whatWouldProveWrong}
              </p>
              <ul className="mt-2 space-y-2">
                {proofQuestions.map((question) => (
                  <li
                    key={question}
                    className="flex gap-2 font-sans text-sm leading-snug text-ink"
                  >
                    <Check
                      className="mt-0.5 size-3.5 shrink-0 text-conditional"
                      aria-hidden
                    />
                    <span>{question}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section
          aria-label={RUN_PAGE_COPY.nextProofStep}
          className="rounded-ui border border-cta/35 bg-cta/10 px-5 py-5"
        >
          <p className="inline-flex items-center gap-2 font-sans text-meta font-semibold uppercase tracking-widest text-cta">
            <FolderOpen className="size-3.5" aria-hidden />
            {RUN_PAGE_COPY.nextProofStep}
          </p>
          {hasDetail ? (
            <>
              <p className="mt-2 font-sans text-base font-semibold leading-snug text-ink">
                {headline}
              </p>
              {detail ? (
                <p className="mt-2 font-sans text-sm leading-relaxed text-ink">
                  {detail}
                </p>
              ) : null}
              <dl className="mt-4 space-y-3">
                {experiment.audience ? (
                  <div className="min-w-0">
                    <dt className="font-sans text-xs font-semibold uppercase tracking-wide text-cta">
                      {RUN_PAGE_COPY.experimentAudience}
                    </dt>
                    <dd className="mt-1 whitespace-normal break-words font-sans text-sm leading-snug text-ink">
                      {experiment.audience}
                    </dd>
                  </div>
                ) : null}
                {experiment.effortMinutes > 0 ? (
                  <div>
                    <dt className="font-sans text-xs font-semibold uppercase tracking-wide text-cta">
                      {RUN_PAGE_COPY.experimentEffort}
                    </dt>
                    <dd className="mt-1 font-sans text-sm font-semibold text-ink">
                      {formatEffort(experiment.effortMinutes)}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </>
          ) : (
            <p className="mt-2 font-sans text-sm text-ink-muted">
              No recommended experiment yet. Revise the pitch or open Case when ready.
            </p>
          )}
          {primaryControl ? <div className="mt-5">{primaryControl}</div> : null}
        </section>
      </div>
    </div>
  );
}
