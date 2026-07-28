export function ValidationPageChrome({
  children,
  subtitle,
  actions,
  nextStep,
}: {
  children: React.ReactNode;
  subtitle?: string;
  actions?: React.ReactNode;
  /** Checklist next action — one “what’s next” line above the workbench (D-012). */
  nextStep?: string | null;
}) {
  return (
    <div className="space-y-8">
      <header className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-2xl space-y-3">
            <p className="font-sans text-meta font-medium uppercase tracking-[0.14em] text-ink-subtle">
              Case
            </p>
            <h1 className="font-sans text-display-home font-semibold tracking-tight text-ink md:text-display-md">
              Evidence
            </h1>
            {subtitle ? (
              <p className="font-sans text-lg font-medium leading-snug text-ink">{subtitle}</p>
            ) : null}
            <p className="max-w-prose font-sans text-sm leading-relaxed text-ink-muted">
              Collect proof against the riskiest assumptions before you start a review.
            </p>
          </div>
          {actions}
        </div>
        {nextStep ? (
          <div className="rounded-ui border border-rule-soft bg-paper-2/70 px-4 py-3">
            <p className="font-sans text-meta font-medium uppercase tracking-[0.12em] text-ink-subtle">
              Next step
            </p>
            <p className="mt-1.5 max-w-prose font-sans text-sm leading-relaxed text-ink">
              {nextStep}
            </p>
          </div>
        ) : null}
      </header>

      {children}
    </div>
  );
}
