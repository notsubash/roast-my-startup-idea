const legacyShadow = "";

/** Primary CTA — white on ink (Precision Workbench). Use text-on-ink so Link labels stay visible. */
export const heatCtaClass =
  `inline-flex min-h-11 cursor-pointer items-center rounded-ui border border-ink bg-ink px-4 py-2 font-sans text-sm font-semibold text-on-ink${legacyShadow} transition-colors duration-200 hover:border-ink-muted hover:bg-ink-hover active:border-ink-pressed active:bg-ink-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta`;

export const secondaryCtaClass =
  `inline-flex min-h-11 cursor-pointer items-center rounded-ui border border-rule-soft bg-card px-4 py-2 font-sans text-sm font-semibold text-ink${legacyShadow} transition-colors duration-200 hover:bg-paper-2 active:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta`;
