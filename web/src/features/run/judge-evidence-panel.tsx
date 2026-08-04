"use client";

import { useId, useState } from "react";
import { Check, X } from "lucide-react";

import { JUDGE_META } from "@/lib/sse/judges";
import {
  JUDGE_ORDER,
  type JudgeId,
  type JudgeView,
  type Verdict,
  type VerdictLabel,
} from "@/lib/sse/types";
import { cn } from "@/lib/utils";
import { DisclosureChevron } from "@/ui/disclosure-chevron";

import { ScoreDeltaBadge } from "../appeal/score-delta-badge";

import { JUDGE_ICON, JUDGE_SOFT } from "./judge-visual";
import { RUN_PAGE_COPY } from "./run-page-copy";
import { judgeLensNextCopy, proofChecklist, sameCopy } from "./same-copy";

const STANCE_PILL: Record<VerdictLabel, string> = {
  PASS: "bg-pass/15 text-ink",
  FAIL: "bg-fail/15 text-ink",
  CONDITIONAL: "bg-conditional/15 text-ink",
};

export function JudgeEvidencePanel({
  judges,
  revoteBaseline,
  revoteChangeReasons,
  duplicateEvidenceJudges,
  className,
}: {
  judges: Record<JudgeId, JudgeView>;
  revoteBaseline: Partial<Record<JudgeId, Verdict>>;
  revoteChangeReasons: Partial<Record<JudgeId, string>>;
  duplicateEvidenceJudges: Set<JudgeId>;
  className?: string;
}) {
  const baseId = useId();
  const revealed = JUDGE_ORDER.filter(
    (id) => judges[id]?.status === "revealed" && judges[id]?.verdict,
  );
  // Default to the harshest score — usually the voice that drove the decision.
  const defaultId =
    revealed.length > 0
      ? revealed.reduce((best, id) => {
          const score = judges[id]?.verdict?.score ?? 99;
          const bestScore = judges[best]?.verdict?.score ?? 99;
          return score < bestScore ? id : best;
        }, revealed[0])
      : ("engineer" as JudgeId);
  const [selected, setSelected] = useState<JudgeId>(defaultId);
  const activeId = revealed.includes(selected) ? selected : defaultId;
  const view = judges[activeId];
  const verdict = view?.verdict;
  const meta = JUDGE_META[activeId];
  const soft = JUDGE_SOFT[activeId];
  const Icon = JUDGE_ICON[activeId];
  const baseline = revoteBaseline[activeId];
  const scoreDelta =
    baseline && verdict ? verdict.score - baseline.score : null;
  const quote = verdict?.key_concern?.trim() || "";
  const lensNext = verdict
    ? judgeLensNextCopy({
        recommendedFix: verdict.recommended_fix,
        evidenceAsk: verdict.evidence_to_change_verdict,
        changeReason: revoteChangeReasons[activeId],
      })
    : { nextAction: null, proofExtra: null, changeReason: null };
  const extraProofItems = lensNext.proofExtra
    ? proofChecklist(lensNext.proofExtra)
    : [];
  const roast = verdict?.roast?.trim() || "";
  const showBeforeDebate =
    Boolean(baseline) && scoreDelta != null && scoreDelta !== 0;
  const showChangeReason =
    Boolean(lensNext.changeReason) && scoreDelta != null && scoreDelta !== 0;
  const hasReasoningBody = Boolean(roast || showBeforeDebate || showChangeReason);
  const panelId = `${baseId}-panel`;
  const tablistId = `${baseId}-tabs`;

  return (
    <section
      aria-label={RUN_PAGE_COPY.judgePanelPostDebate}
      className={cn("rounded-ui border border-rule-soft bg-card", className)}
    >
      <div className="border-b border-rule-soft px-4 pt-3 sm:px-5">
        <p className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted">
          {RUN_PAGE_COPY.judgePanelPostDebate}
        </p>
        <div
          id={tablistId}
          role="tablist"
          aria-label={RUN_PAGE_COPY.judgePanel}
          className="mt-3 flex gap-1 overflow-x-auto pb-px"
        >
          {JUDGE_ORDER.map((id) => {
            const tabMeta = JUDGE_META[id];
            const TabIcon = JUDGE_ICON[id];
            const tabSoft = JUDGE_SOFT[id];
            const isActive = id === activeId;
            const ready = judges[id]?.status === "revealed" && judges[id]?.verdict;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`${baseId}-tab-${id}`}
                aria-selected={isActive}
                aria-controls={panelId}
                disabled={!ready}
                onClick={() => setSelected(id)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 font-sans text-sm font-medium transition-colors",
                  isActive ? tabSoft.tabActive : "border-transparent",
                  !isActive && tabSoft.tab,
                  !ready && "cursor-not-allowed opacity-40",
                )}
              >
                <TabIcon className="size-3.5 shrink-0" aria-hidden />
                {tabMeta.name.replace(/^The /, "")}
              </button>
            );
          })}
        </div>
      </div>

      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={`${baseId}-tab-${activeId}`}
        className="px-4 py-5 sm:px-5"
      >
        {!verdict ? (
          <p className="font-sans text-sm text-ink-muted">
            This judge&apos;s verdict is not available yet.
          </p>
        ) : (
          <div className="space-y-5">
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={cn(
                    "inline-flex size-10 shrink-0 items-center justify-center rounded-full",
                    soft.icon,
                  )}
                  aria-hidden
                >
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-sans text-base font-semibold text-ink">{meta.name}</h3>
                  <span
                    className={cn(
                      "mt-1 inline-flex rounded-ui px-2 py-0.5 font-sans text-xs font-medium",
                      soft.chip,
                    )}
                  >
                    {meta.lensTag}
                  </span>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                {scoreDelta != null && scoreDelta !== 0 ? (
                  <ScoreDeltaBadge delta={scoreDelta} />
                ) : null}
                <p
                  className={cn(
                    "font-mono text-3xl font-semibold tabular-nums",
                    verdict.verdict === "FAIL" && "text-fail",
                    verdict.verdict === "PASS" && "text-pass",
                    verdict.verdict === "CONDITIONAL" && "text-conditional",
                  )}
                >
                  {verdict.score}
                  <span className="text-base font-normal text-ink-muted"> / 10</span>
                </p>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-ui px-2 py-0.5 font-sans text-xs font-semibold uppercase tracking-wide",
                    STANCE_PILL[verdict.verdict],
                  )}
                >
                  {verdict.verdict === "FAIL" ? (
                    <X className="size-3" aria-hidden />
                  ) : null}
                  {verdict.verdict}
                </span>
              </div>
            </header>

            {quote ? (
              <blockquote
                className={cn(
                  "relative rounded-ui border px-4 py-4 font-sans text-sm leading-relaxed text-ink sm:text-base",
                  soft.quote,
                )}
              >
                <span className="pointer-events-none absolute left-3 top-1 text-3xl leading-none text-ink/25" aria-hidden>
                  “
                </span>
                <p className="relative pl-4">{quote}</p>
              </blockquote>
            ) : null}

            {verdict.citations && verdict.citations.length > 0 ? (
              <div>
                <p className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Sources
                </p>
                <ul className="mt-2 space-y-1.5">
                  {verdict.citations.map((cite) => {
                    const support = cite.support ?? "unknown";
                    const supportLabel =
                      support === "supported"
                        ? "Supported"
                        : support === "unsupported"
                          ? "Unsupported"
                          : support === "stale"
                            ? "Stale source"
                            : null;
                    const href = cite.url?.trim();
                    return (
                      <li key={`${href || "no-url"}-${cite.claim}`} className="font-sans text-sm text-ink">
                        <span>{cite.claim}</span>
                        {href ? (
                          <>
                            {" — "}
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-info underline underline-offset-2"
                            >
                              {cite.title?.trim() || href}
                            </a>
                          </>
                        ) : null}
                        {supportLabel ? (
                          <span
                            className={cn(
                              "ml-2 text-xs font-medium",
                              support === "supported"
                                ? "text-pass"
                                : support === "stale"
                                  ? "text-conditional"
                                  : "text-fail",
                            )}
                          >
                            {supportLabel}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {lensNext.nextAction &&
            !(quote && sameCopy(lensNext.nextAction, quote)) ? (
              <div>
                <p className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  {RUN_PAGE_COPY.judgeNextForLens}
                  <span className="font-medium normal-case tracking-normal text-ink-subtle">
                    {" "}
                    · {meta.lensTag}
                  </span>
                </p>
                <p className="mt-1.5 font-sans text-sm leading-relaxed text-ink">
                  {lensNext.nextAction}
                </p>
              </div>
            ) : null}

            {extraProofItems.length > 0 ? (
              <div>
                <p className="font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  {RUN_PAGE_COPY.judgeProofToChange}
                </p>
                <ul className="mt-2 space-y-2">
                  {extraProofItems.map((item) => (
                    <li
                      key={item}
                      className="flex gap-2 font-sans text-sm leading-snug text-ink"
                    >
                      <Check
                        className="mt-0.5 size-3.5 shrink-0 text-ink-subtle"
                        aria-hidden
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                {duplicateEvidenceJudges.has(activeId) ? (
                  <p className="mt-2 font-sans text-xs text-ink-subtle" role="status">
                    Same bar as another judge — use lens-specific proof when presenting
                    evidence.
                  </p>
                ) : null}
              </div>
            ) : duplicateEvidenceJudges.has(activeId) && lensNext.nextAction ? (
              <p className="font-sans text-xs text-ink-subtle" role="status">
                Same bar as another judge — use lens-specific proof when presenting
                evidence.
              </p>
            ) : null}

            {hasReasoningBody ? (
              <details className="group border-t border-rule-soft pt-3">
                <summary className="flex cursor-pointer list-none items-center gap-2 font-sans text-sm font-semibold text-ink-muted marker:content-none hover:text-ink">
                  <DisclosureChevron />
                  <span className="underline decoration-rule-soft underline-offset-4">
                    {RUN_PAGE_COPY.judgeReadReasoning}
                  </span>
                </summary>
                <div className="mt-3 space-y-3">
                  {showChangeReason ? (
                    <p className="font-sans text-sm text-ink-muted">
                      <span className="font-semibold text-ink">
                        {RUN_PAGE_COPY.judgeWhyMoved}:
                      </span>{" "}
                      {lensNext.changeReason}
                    </p>
                  ) : null}
                  {showBeforeDebate && baseline ? (
                    <p className="font-sans text-sm text-ink-muted">
                      <span className="font-semibold text-ink">
                        {RUN_PAGE_COPY.judgeBeforeDebate}:
                      </span>{" "}
                      <span className="font-mono">{baseline.score}/10</span>
                      {" · "}
                      {baseline.key_concern}
                    </p>
                  ) : null}
                  {roast ? (
                    <p className="font-sans text-sm italic leading-relaxed text-ink-muted">
                      {roast}
                    </p>
                  ) : null}
                </div>
              </details>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
