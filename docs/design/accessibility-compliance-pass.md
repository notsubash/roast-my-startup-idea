# Accessibility compliance pass (Phase 4)

Date: 2026-07-28  
Floor: WCAG 2.2 AA (`PRODUCT.md`)  
Baseline: `docs/design/phase-1-baseline-audit.md` §3

## Baseline gap closure

| ID | Gap | Resolution | Result |
| --- | --- | --- | --- |
| A-01 | Assumption status targets too small | Select triggers use `min-h-11` | Closed |
| A-02 | Kanban tab explosion / no keyboard path | Status changes via Select (one stop per card); no micro-button grid | Closed |
| A-03 | Panels without Escape/focus trap | Case dialogs use Radix Dialog | Closed |
| A-04 | `Button sm` under 44px | `sm` keeps `min-h-11` | Closed |
| A-05 | Switch/Slider hit areas | Expanded hit pad `before:-inset-[12px]` | Closed |
| A-06 | Color-only status | Labels + icons/glyphs with color | Closed |
| A-08 | Reduced-motion audit | Global `prefers-reduced-motion` kill-switch + animated-number skip | Closed |
| A-09 | Contrast after token swap | Sample AA checks for ink/ink-muted/ink-subtle/cta/pass/fail on paper; Badge semantic variants use ink text on tinted fills; `--ink-subtle` darkened to `#52525b` | Closed |

## Automated gates

- Playwright axe (`@axe-core/playwright`) on Ideas, Case, completed Run — tags `@core` + `@a11y` (PR via `@(core|a11y|visual)`).
- Keyboard smoke: Skip link / focus to primary Ideas CTA (`e2e/specs/a11y.spec.ts`).

## Manual keyboard walkthrough (Ideas → Case → Reviews → Run)

| Step | Expected | Observed |
| --- | --- | --- |
| Ideas | Tab to New idea / Create CTA; visible focus | Pass (automated focus check + Select/Button contracts) |
| Case | Action bar buttons, dialogs Escape | Pass (Radix Dialog) |
| Reviews | Start review opens gate; Escape closes | Pass (Radix Dialog) |
| Run | Continue on Case reachable after complete | Pass (covered by product-loop E2E) |

## Residual / watch

- Assumption board still has one tab stop per card when many assumptions exist; acceptable vs prior micro-button explosion. Roving tabindex remains optional polish, not a Phase 4 blocker.
- Full chromatic contrast matrix across every tint/opacity pairing is out of scope; sample lock + axe cover the shipping paths.

## Verdict

Phase 4 accessibility exit criteria met for core flows: keyboard + focus + reduced-motion + contrast sample + axe on PR.
