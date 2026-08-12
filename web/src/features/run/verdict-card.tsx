"use client";

import { AlertTriangle, Sparkles } from "lucide-react";

import type { Verdict } from "@/lib/sse/types";
import { cn } from "@/lib/utils";
import { DisclosureChevron } from "@/ui/disclosure-chevron";

import {
  parseDecisionVerdictProse,
  parseStructuredSynthesis,
  type StructuredSynthesis,
} from "./structured-synthesis";
import { assessVerdictOutputQuality } from "./verdict-quality";
import { parseSynthesis } from "./synthesis-format";
import { SynthesisBlock } from "./synthesis-block";
import { RUN_PAGE_COPY } from "./run-page-copy";

const RECOMMENDATION_LABEL: Record<
  StructuredSynthesis["overall_recommendation"],
  string
> = {
  GO: "Go",
  ITERATE: "Iterate",
  "NO-GO": "No-go",
};

const RECOMMENDATION_CLASS: Record<
  StructuredSynthesis["overall_recommendation"],
  string
> = {
  GO: "text-pass",
  ITERATE: "text-conditional",
  "NO-GO": "text-fail",
};

const RECOMMENDATION_BORDER: Record<
  StructuredSynthesis["overall_recommendation"],
  string
> = {
  GO: "border-l-pass",
  ITERATE: "border-l-conditional",
  "NO-GO": "border-l-fail",
};

const RECOMMENDATION_METER: Record<
  StructuredSynthesis["overall_recommendation"],
  string
> = {
  GO: "bg-pass",
  ITERATE: "bg-conditional",
  "NO-GO": "bg-fail",
};

const RECOMMENDATION_STAMP: Record<
  StructuredSynthesis["overall_recommendation"],
  string
> = {
  GO: "bg-pass text-on-ink shadow-[inset_0_0_0_2px_rgba(255,255,255,0.25)]",
  ITERATE:
    "bg-conditional text-on-ink shadow-[inset_0_0_0_2px_rgba(255,255,255,0.25)]",
  "NO-GO": "bg-fail text-on-ink shadow-[inset_0_0_0_2px_rgba(255,255,255,0.25)]",
};

const CONFIDENCE_FILL: Record<StructuredSynthesis["confidence"], number> = {
  LOW: 33,
  MEDIUM: 66,
  HIGH: 90,
};

function RecommendationStamp({
  recommendation,
}: {
  recommendation: StructuredSynthesis["overall_recommendation"];
}) {
  return (
    <div
      className={cn(
        "flex size-14 shrink-0 items-center justify-center rounded-full md:size-[4.25rem]",
        recommendation === "NO-GO" && "-rotate-6",
        recommendation === "ITERATE" && "rotate-3",
        RECOMMENDATION_STAMP[recommendation],
      )}
      aria-hidden
    >
      {recommendation === "GO" ? (
        <svg viewBox="0 0 32 32" className="size-8 md:size-9" fill="none">
          <path
            d="M7.5 16.2 12.8 21.4 24.5 9.8"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : recommendation === "ITERATE" ? (
        <svg viewBox="0 0 32 32" className="size-8 md:size-9" fill="none">
          <path
            d="M8 12h10a6 6 0 0 1 0 12h-5"
            stroke="currentColor"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12 8.5 8 12l4 3.5"
            stroke="currentColor"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="22.5" cy="12" r="1.6" fill="currentColor" opacity="0.7" />
        </svg>
      ) : (
        <svg viewBox="0 0 32 32" className="size-8 md:size-9" fill="none">
          <path
            d="M10 10 22 22M22 10 10 22"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}

export function VerdictCard({
  synthesisProse,
  structuredSynthesis,
  verdicts,
  className,
  onResynthesize,
  resynthesizing = false,
  resynthesizeError = null,
}: {
  synthesisProse: string | null;
  structuredSynthesis: unknown;
  verdicts: Verdict[];
  className?: string;
  onResynthesize?: () => void;
  resynthesizing?: boolean;
  resynthesizeError?: string | null;
}) {
  const structuredFromPayload = parseStructuredSynthesis(structuredSynthesis);
  const numberedProse =
    !structuredFromPayload && synthesisProse ? parseSynthesis(synthesisProse) : null;
  const structuredFromProse =
    !structuredFromPayload && synthesisProse
      ? parseDecisionVerdictProse(synthesisProse)
      : null;
  const structured = structuredFromPayload ?? structuredFromProse;
  const quality = assessVerdictOutputQuality(
    verdicts,
    structured,
    Boolean(synthesisProse) && !structuredFromPayload && !numberedProse,
  );
  const canResynthesize =
    Boolean(onResynthesize) && Boolean(synthesisProse) && !structuredFromPayload;

  if (!structured) {
    if (!synthesisProse) {
      return (
        <p className={cn("font-sans text-sm text-ink-subtle", className)}>
          The moderator&apos;s decision will land here after the debate.
        </p>
      );
    }
    return (
      <section className={cn("space-y-4", className)} aria-label="Review decision">
        {quality.lowConfidence ? (
          <LowConfidenceBanner
            reasons={quality.reasons}
            proseFallback
            onResynthesize={canResynthesize ? onResynthesize : undefined}
            resynthesizing={resynthesizing}
            resynthesizeError={resynthesizeError}
          />
        ) : canResynthesize ? (
          <ResynthesizeStrip
            onResynthesize={onResynthesize!}
            resynthesizing={resynthesizing}
            resynthesizeError={resynthesizeError}
          />
        ) : null}
        <SynthesisBlock content={synthesisProse} variant="debate" />
      </section>
    );
  }

  const hasStrengths = structured.top_strengths.length > 0;
  const hasRisks = structured.top_risks.length > 0;
  const why = shortWhy(structured);
  const showRationale = hasStrengths || hasRisks;

  return (
    <section
      className={cn("surface-flat overflow-hidden", className)}
      aria-label="Review decision"
    >
      {quality.lowConfidence ? (
        <LowConfidenceBanner
          reasons={quality.reasons}
          proseFallback={canResynthesize}
          onResynthesize={canResynthesize ? onResynthesize : undefined}
          resynthesizing={resynthesizing}
          resynthesizeError={resynthesizeError}
        />
      ) : canResynthesize ? (
        <ResynthesizeStrip
          onResynthesize={onResynthesize!}
          resynthesizing={resynthesizing}
          resynthesizeError={resynthesizeError}
        />
      ) : null}

      <header
        className={cn(
          "grid gap-5 border-b border-rule-soft border-l-[6px] bg-paper px-5 py-5 md:grid-cols-[0.85fr_1.15fr] md:px-6 md:py-6",
          RECOMMENDATION_BORDER[structured.overall_recommendation],
        )}
      >
        <div className="flex items-start gap-4">
          <RecommendationStamp recommendation={structured.overall_recommendation} />
          <div className="min-w-0">
            <p className="font-sans text-meta font-semibold uppercase tracking-widest text-ink-muted">
              Recommendation
            </p>
            <h3
              id="decision-verdict-heading"
              className={cn(
                "mt-2 font-sans text-section font-semibold md:text-3xl",
                RECOMMENDATION_CLASS[structured.overall_recommendation],
              )}
            >
              {RECOMMENDATION_LABEL[structured.overall_recommendation]}
            </h3>
            <div className="mt-3">
              <p className="font-sans text-meta font-semibold uppercase tracking-wide text-ink-muted">
                {structured.confidence} panel agreement
              </p>
              <div
                className="mt-1.5 h-1.5 w-full max-w-[10rem] overflow-hidden rounded-full bg-rule-soft"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={CONFIDENCE_FILL[structured.confidence]}
                aria-label={`${structured.confidence} panel agreement`}
              >
                <div
                  className={cn(
                    "h-full rounded-full",
                    RECOMMENDATION_METER[structured.overall_recommendation],
                  )}
                  style={{ width: `${CONFIDENCE_FILL[structured.confidence]}%` }}
                />
              </div>
            </div>
          </div>
        </div>
        <div>
          <p className="font-sans text-meta font-semibold uppercase tracking-widest text-ink-muted">
            {RUN_PAGE_COPY.coreReason}
          </p>
          {why ? (
            <p className="mt-2 font-sans text-sm font-medium leading-relaxed text-ink md:text-base">
              {why}
            </p>
          ) : (
            <p className="mt-2 font-sans text-sm text-ink-muted">
              Open strengths and risks for the panel&apos;s fuller read.
            </p>
          )}
        </div>
      </header>

      {showRationale ? (
        <details className="group px-5 py-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-sans text-sm font-semibold text-ink marker:content-none">
            <DisclosureChevron />
            <span className="underline decoration-rule-soft underline-offset-4">
              {RUN_PAGE_COPY.rationaleToggle}
            </span>
            <span className="font-sans text-xs font-medium text-ink-subtle group-open:hidden">
              Show
            </span>
            <span className="hidden font-sans text-xs font-medium text-ink-subtle group-open:inline">
              Hide
            </span>
          </summary>
          <div className="mt-4 grid gap-3 border-t border-rule-soft pt-4 sm:grid-cols-2">
            {hasStrengths ? (
              <section
                aria-label={RUN_PAGE_COPY.rationaleStrengths}
                className="rounded-ui border border-judge-customer/30 bg-judge-customer/10 px-4 py-4"
              >
                <p className="inline-flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-wide text-ink">
                  <Sparkles className="size-3.5 text-judge-customer" aria-hidden />
                  {RUN_PAGE_COPY.rationaleStrengths}
                </p>
                <ul className="mt-3 list-disc space-y-2.5 pl-5 marker:text-judge-customer">
                  {structured.top_strengths.map((item, index) => (
                    <li
                      key={index}
                      className="font-sans text-sm leading-relaxed text-ink"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {hasRisks ? (
              <section
                aria-label={RUN_PAGE_COPY.rationaleRisks}
                className="rounded-ui border border-conditional/40 bg-conditional/10 px-4 py-4"
              >
                <p className="inline-flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-wide text-ink">
                  <AlertTriangle className="size-3.5 text-conditional" aria-hidden />
                  {RUN_PAGE_COPY.rationaleRisks}
                </p>
                <ul className="mt-3 list-disc space-y-2.5 pl-5 marker:text-conditional">
                  {structured.top_risks.map((item, index) => (
                    <li
                      key={index}
                      className="font-sans text-sm leading-relaxed text-ink"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
          <p className="mt-3 font-sans text-xs text-ink-subtle">
            Sharpest split after debate lives in{" "}
            <span className="font-medium text-ink-muted">What the debate changed</span>{" "}
            below.
          </p>
        </details>
      ) : null}
    </section>
  );
}

function shortWhy(structured: StructuredSynthesis): string | null {
  const fromPriority = structured.highest_priority?.trim();
  if (fromPriority) return fromPriority;
  const fromProblem = structured.top_problems[0]?.trim();
  if (fromProblem) return fromProblem;
  const fromRisk = structured.top_risks[0]?.trim();
  if (fromRisk) return fromRisk;
  const disagreement = structured.biggest_disagreement?.trim();
  return disagreement || null;
}

function ResynthesizeStrip({
  onResynthesize,
  resynthesizing,
  resynthesizeError,
}: {
  onResynthesize: () => void;
  resynthesizing: boolean;
  resynthesizeError: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-rule-soft bg-paper-2 px-6 py-3">
      <p className="font-sans text-sm text-ink-muted">
        This review used free-text synthesis. Rebuild to restore structured cards.
      </p>
      <button
        type="button"
        onClick={onResynthesize}
        disabled={resynthesizing}
        className="inline-flex items-center gap-2 rounded-md border border-rule bg-paper px-3 py-1.5 font-sans text-sm font-medium text-ink hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Sparkles className="size-4" aria-hidden />
        {resynthesizing ? "Rebuilding…" : "Rebuild structured verdict"}
      </button>
      {resynthesizeError ? (
        <p className="font-sans text-sm text-fail" role="alert">
          {resynthesizeError}
        </p>
      ) : null}
    </div>
  );
}

function LowConfidenceBanner({
  reasons,
  proseFallback = false,
  onResynthesize,
  resynthesizing = false,
  resynthesizeError = null,
}: {
  reasons: string[];
  proseFallback?: boolean;
  onResynthesize?: () => void;
  resynthesizing?: boolean;
  resynthesizeError?: string | null;
}) {
  return (
    <div className="flex items-start gap-3 border-b-2 border-conditional bg-paper-2 px-6 py-4">
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-conditional" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-sans text-sm font-semibold text-ink">
          Low panel-agreement decision
        </p>
        <p className="mt-1 font-sans text-sm text-ink-muted">
          {proseFallback
            ? "Treat this synthesis as directional. "
            : "Treat next actions as directional, not precise. "}
          {reasons.join(" ")}
        </p>
        {onResynthesize ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onResynthesize}
              disabled={resynthesizing}
              className="inline-flex items-center gap-2 rounded-md border border-rule bg-paper px-3 py-1.5 font-sans text-sm font-medium text-ink hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Sparkles className="size-4" aria-hidden />
              {resynthesizing ? "Rebuilding…" : "Rebuild structured verdict"}
            </button>
            {resynthesizeError ? (
              <p className="font-sans text-sm text-fail" role="alert">
                {resynthesizeError}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
