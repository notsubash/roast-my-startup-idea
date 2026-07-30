# Component contracts

Authority: `DESIGN.md` (Precision Workbench), `PRODUCT.md`, Phase 2 lock (2026-07-28).  
Code: `web/src/ui/*` (Layer 1), named patterns under `web/src/features/*` (Layer 2).  
Gallery: `/dev` — Layer 2 patterns covered including WorkspaceNav, WorkspaceActionBar, ValidationActionBar, VersionComparison (Phase 3).

**Global a11y floor:** WCAG 2.2 AA. Interactive controls: `min-h-11` (44px) unless an intentional hit-pad expansion is documented. Focus: `focus-visible:outline-2 outline-offset-2 outline-cta` (accent steel). Never rely on color alone for status (pair with text or icon).

Legend: **Y** required and shipped · **P** partial · **N** missing / Phase 3–4 · **—** N/A

---

## Layer 1 — Primitives (`web/src/ui/*`)

### Button (`button.tsx`)

- **Purpose:** Primary and secondary actions.
- **Variants:** `default` (ink fill), `secondary`, `outline`, `ghost`, `destructive`.
- **Sizes:** `default` | `sm` | `lg` | `icon` — all keep `min-h-11` / `size-11`.
- **Props:** standard button + `asChild` (Radix Slot).
- **States:**

| default | hover | focus | active | disabled | loading | error | empty |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Y | Y | Y | Y | Y | P | — | — |

- **Loading:** Callers compose `disabled` + spinner; no first-class `loading` prop. Prefer `aria-busy` when busy.
- **Do:** One heat/primary Button per fold. Use ink `default` for the page job.
- **Don’t:** Restyle with off-token colors. Don’t use `destructive` for cancel.

### Input (`input.tsx`) / Textarea (`textarea.tsx`)

- **Purpose:** Form fields on surface fill + rule border.
- **States:** default, hover (border), focus-visible, disabled. **Error:** callers add `border-fail` + `aria-invalid` + helper text (no built-in variant).
- **Do:** Always associate a `Label`. Error never color-only.
- **Don’t:** Shrink below `min-h-11` (Input) / readable `min-h-24` (Textarea).

### Label (`label.tsx`)

- Radix Label; peer-disabled opacity. Required for every Input/Select/Textarea.

### Select (`select.tsx`)

- Radix compound. Trigger `min-h-11` + focus outline. Item focus uses `bg-paper-2` (acceptable; keyboard operable).
- Error: same caller pattern as Input.

### Switch (`switch.tsx`) / Slider (`slider.tsx`)

- Visual track/thumb may be &lt; 44px; **hit area expanded** via `before:-inset-[12px]` (intentional, A-05 mitigated).
- States: default, hover, focus, disabled.

### Card (`card.tsx`)

- Presentational shell (`Card`, `Header`, `Title`, `Description`, `Content`, `Footer`). No elevation on resting cards (Flat-By-Default). Prefer `border-rule-soft` + `bg-card`.

### Badge (`badge.tsx`)

- Variants: `default` | `pass` | `fail` | `conditional` | `heat` (accent tint).
- Non-interactive. Semantic variants use **ink text** on tinted fills (A-06 + AA on 12px type). Color lives in border/tint, not alone.

### Dialog (`dialog.tsx`)

- Radix: trap, Escape, overlay elevation (`shadow-soft`). Footer buttons use `DIALOG_COPY` (Cancel / Save / Submit / Delete).

### Tooltip (`tooltip.tsx`)

- Provider default `delayDuration={0}`. Supplementary only — never the only label for an icon button (`aria-label` required).

### Skeleton (`skeleton.tsx`)

- Loading placeholder for content regions. Prefer over a lone centered spinner.

### EmptyState (`empty-state.tsx`)

- Props: `title`, `description?`, `action?`. Copy must teach the next action in product vocabulary (Case / proof / review).

### ErrorState (`error-state.tsx`)

- Props: `title`, `description?`, `action?`. `role="alert"`. Use for full-region load/query failures with an explicit Retry (or equivalent recovery) action.
- **Do:** Prefer ErrorState over bare `role="alert"` paragraphs on list/page shells.
- **Don’t:** Use for mutation toasts or field validation (those stay inline / Sonner).

### OfflineBanner (`components/offline-banner.tsx`)

- Shell-level `navigator.onLine` signal. Honest copy + Retry (reload) + Dismiss. No write queue in Phase 4.
- Hook: `hooks/use-online-status.ts`.

### MoreMenu (`more-menu.tsx`)

- Overflow actions. Items `min-h-11` + focus. Busy items: `disabled` + `aria-busy`.

### AnimatedScore (`animated-score.tsx`)

- Numeric display; null → em dash. Respects reduced motion via `use-animated-number`.

### DisclosureChevron (`disclosure-chevron.tsx`)

- Decorative (`aria-hidden`); parent owns expand/collapse name.

---

## Layer 2 — Shared product patterns

### WorkspaceNav (`features/workspace/workspace-nav.tsx`)

- **Job:** Switch Case / Pitch / Reviews inside a workspace.
- **Contract:** Labels fixed (`Case`, `Pitch`, `Reviews`). Active: `aria-current="page"`; accent fill today (`bg-cta`). Links `min-h-11` + focus ring.
- **Do:** Keep three tabs only. **Don’t:** Add Overview as a fourth competing “what next” home.
- **Gallery:** Covered in `/dev` (Phase 3).

### WorkspaceActionBar (`features/workspace/workspace-action-bar.tsx`)

- **Job:** Workspace-level overflow (coach, export, optional weekly).
- **States:** idle / mutation pending (`aria-busy` on busy items) / error toast.
- **Do:** Secondary to the surface primary CTA. **Don’t:** Compete with Case’s next proof step.

### ValidationActionBar (`features/validation/validation-action-bar.tsx`)

- **Job:** One primary action from Case overview + Add… menu.
- **Contract:** ≤1 heat primary from overview; pending disables primary.
- **Do:** Derive label from overview. **Don’t:** Invent a second primary beside NextStepHero.

### ValidationProgressChecklist (`features/validation/validation-progress-checklist.tsx`)

- **Job:** Show readiness progress toward a reviewable pitch.
- **States:** happy / loading / error+retry.
- **Do:** Retry control ≥44px + focus. Honest checklist (no `founder_note` theater).

### ReadinessGateModal (`features/judges/readiness-gate-modal.tsx`)

- **Job:** Block or allow review launch with honest readiness.
- **States:** ready / blocked / loading / error / override ack / launch busy.
- **Do:** Explain blockers in plain language. **Don’t:** Shame the founder into overriding.

### VerdictCard (`features/run/verdict-card.tsx`)

- **Job:** Decision region for a completed review (`aria-label="Review decision"`).
- **States:** empty / unstructured prose / structured GO|ITERATE|NO-GO / low-confidence banner.
- **Composition:** Split recommendation + core reason header; Full rationale disclosure for strengths, risks, disagreement.
- **Do:** Decision before debate chrome. Semantic color on the recommendation word only. **Don’t:** Lead with roast theater styling.

### RunStatePanel (`features/run/run-state-panel.tsx`)

- **Job:** Focal status for non-completed runs (running / failed / cancelled / restoring).
- **States:** in progress (phase lead) / failed (+ recoverable CTA) / cancelled (+ Back to Case) / null when completed.
- **Do:** Named regions (`Review in progress`, `Review failed`, `Review cancelled`). **Don’t:** Invent a recommendation or fake scores.

### JudgeScoreStrip (`features/run/judge-score-strip.tsx`)

- **Job:** Compact five-judge consensus strip (`aria-label="Judge scores"`).
- **States:** waiting / reading / revealed (score + stance) / unavailable; optional re-vote delta.
- **Do:** Em dash for missing scores. Color only on the identity dot and stance text. **Don’t:** Substitute zero for unknown.

### DebateTimeline (`features/run/debate-timeline.tsx`)

- **Job:** Ordered debate turns beside or below judge detail (`aria-label="Debate timeline"`).
- **States:** empty running message / streaming “Speaking…” / completed turns; omit when completed and empty (`allowEmpty={false}`).
- **Do:** Two-line excerpts. **Don’t:** Duplicate the full transcript.

### WorkflowBrief (`features/run/workflow-brief.tsx`)

- **Job:** Biggest blocker + next proof step pair (`#next-action`).
- **Contract:** When workspace exists, primary = Continue on Case (before evidence-replay gates). Secondary = Present evidence to judges in More.
- **Do:** Seed Case experiment via `ensureCaseExperiment`. Keep one primary CTA. **Don’t:** Host a parallel experiment workbench on Run.

### Run dashboard (`features/run/run-sheet.tsx`)

- **Job:** Canonical `/run/[runId]` composition across created / running / completed / failed / cancelled.
- **Order:** PhaseRail → RunStatePanel → VerdictCard → JudgeScoreStrip → compact DebateConsequence → WorkflowBrief → lineage/appeal → judges + DebateTimeline → disclosures → context.
- **Retired:** `panel-first` / `iterate-first` fold variants and `?fold=` override (legacy localStorage key still cleared).
- **Do:** Progressive disclosure for debate/transcript. Missing values stay absent or “unavailable”. **Don’t:** Alternate query layouts.

### Decision panel family

| Pattern | File | Purpose | Key states |
| --- | --- | --- | --- |
| JudgeColumn | `features/run/judge-column.tsx` | Per-lens score + concern/fix/proof | idle / thinking / revealed / failed (+ delta) |
| ConfidenceBars | `features/iteration/confidence-bars.tsx` | Trust in evidence vs worksheet | default / why-open / compact |
| VersionComparison | `features/iteration/version-comparison.tsx` | Lineage vs prior | v1 / parent / embedded |
| DebateConsequenceBlock | `features/run/debate-consequence-block.tsx` | What the debate changed | compact summary / full detail |

- **Do:** Progressive disclosure for debate/transcript. Reduced-motion safe fills.
- **Don’t:** Color-only confidence. VersionComparison covered in `/dev` (Phase 3).
- **Gallery:** `/dev` ships completed / running / failed / cancelled / long-content dashboard compositions (`data-testid="dev-review-dashboard-*"`).

---

## CTA helpers (`lib/cta-classes.ts`)

- `heatCtaClass` — ink primary (same grammar as Button `default`).
- `secondaryCtaClass` — bordered surface.
- Prefer `Button` or these helpers; don’t fork one-off primary styles.

---

## Change control

Contract changes require a dated entry in `docs/design/design-decision-log.md`. Token values live in `web/src/styles/tokens.css` only.
