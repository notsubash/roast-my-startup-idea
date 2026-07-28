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
    <div className="space-y-10">
      <header className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <p className="font-sans text-meta font-semibold uppercase tracking-widest text-cta">
              Case
            </p>
            <h1 className="font-sans text-display-home font-semibold tracking-tight text-ink md:text-display-md">
              Evidence
            </h1>
            {subtitle ? (
              <p className="font-sans text-body font-medium text-ink">{subtitle}</p>
            ) : null}
            <p className="max-w-prose font-sans text-body text-ink-muted">
              Collect proof against the riskiest assumptions before you start a review.
            </p>
            {nextStep ? (
              <p className="max-w-prose font-sans text-body font-medium text-ink">
                <span className="font-sans text-meta font-semibold uppercase tracking-widest text-ink-muted">
                  Next{" "}
                </span>
                {nextStep}
              </p>
            ) : null}
          </div>
          {actions}
        </div>
      </header>

      {children}
    </div>
  );
}
