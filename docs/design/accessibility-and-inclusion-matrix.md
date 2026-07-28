# Accessibility and inclusion matrix

Authority: `PRODUCT.md` (WCAG 2.2 AA floor), `docs/design/component-contracts.md`, Phase 4 pass report.

| Concern | Requirement | Where enforced | Status |
| --- | --- | --- | --- |
| Keyboard | All core routes operable without pointer | Primitives + Radix Dialog/Select; E2E keyboard check | Pass (Phase 4) |
| Visible focus | `focus-visible` accent steel outline | `globals.css`, `ui/*`, CTA classes | Pass |
| Touch targets | `min-h-11` (44px) or documented hit-pad | Button/Select/Switch/Slider contracts | Pass (A-04/A-05) |
| Contrast | Text ≥ 4.5:1 on paper | Token sample check in `test-token-lint.mjs` | Pass (A-09 sample) |
| Color independence | Status never color-only | Badge text; assumption labels + dots | Pass (A-06) |
| Reduced motion | Global short-circuit + JS skip | `globals.css`, `use-animated-number` | Pass (A-08) |
| Screen reader | Landmarks, labels, live regions | Skip link, shell nav, assumption live, axe PR gate | Pass |
| Dialogs | Focus trap + Escape | Radix Dialog on Case/Reviews modals | Pass (A-03) |
| Assumption status | 44px Select, not micro-buttons | `assumption-board.tsx` | Pass (A-01/A-02) |

Full findings and walkthrough notes: [`accessibility-compliance-pass.md`](./accessibility-compliance-pass.md).
