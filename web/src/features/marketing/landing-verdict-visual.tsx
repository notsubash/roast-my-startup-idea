/**
 * Product climax for the landing hero — verdict, why, one next action.
 * Cousin of VerdictCard language; marketing-facing, not an admin form mock.
 */
export function LandingVerdictVisual({ className }: { className?: string }) {
  return (
    <figure
      className={className}
      aria-label="Example verdict from a completed Gavel review"
    >
      <div className="relative overflow-hidden rounded-ui border border-rule-soft bg-card shadow-soft">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-conditional"
          aria-hidden
        />
        <div className="px-6 pb-6 pt-7 md:px-7">
          <p className="font-sans text-meta font-medium uppercase tracking-[0.14em] text-ink-subtle">
            Verdict
          </p>
          <p className="mt-3 font-sans text-3xl font-semibold tracking-tight text-conditional md:text-4xl">
            Iterate
          </p>
          <p className="mt-2 font-sans text-sm text-ink-muted">Medium confidence</p>
          <p className="mt-5 max-w-prose font-sans text-sm leading-relaxed text-ink">
            Buyers nod along in demos, but nobody has paid to keep the workflow.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-rule-soft pt-5">
            <div className="min-w-0">
              <p className="font-sans text-sm font-semibold text-ink">Continue on Case</p>
              <p className="mt-1 font-sans text-xs text-ink-muted">
                One next step — do this week&apos;s proof on Case.
              </p>
            </div>
            <span className="inline-flex min-h-11 items-center rounded-ui bg-ink px-4 py-2 font-sans text-sm font-semibold text-on-ink">
              Continue on Case
            </span>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center font-sans text-xs text-ink-subtle md:text-left">
        Real product UI — verdict, why, and one next action.
      </figcaption>
    </figure>
  );
}
