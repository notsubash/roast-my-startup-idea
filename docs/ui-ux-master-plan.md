# Gavel UI/UX Master Plan (Intent + Impeccable)

Last updated: 2026-07-29  
Status: Phase 5a review dashboard landed; Phase 5b governance next

## 1) Why this plan exists

Gavel already has strong product depth and a meaningful workflow. The app now needs one durable, system-level design program that moves it from "works well" to "looks and feels intentionally crafted everywhere".

This document is that program. It consolidates existing UX, IA, and visual direction work into one source of truth so design decisions stop fragmenting across multiple docs and implementation rounds.

Primary objective:

> Build and lock a complete UI/UX system for Gavel so every new screen and feature can ship inside a stable design language, not ad hoc UI choices.

## 2) Scope

### In scope

- Next.js frontend under `web/`
- Product UX strategy and information architecture
- Design system foundations (tokens, typography, spacing, states, motion)
- Component contracts and state coverage
- Screen-level UX and visual quality for all user-facing routes
- Accessibility, responsiveness, performance, and consistency guardrails
- Design governance so quality does not regress

### Out of scope

- Backend pipeline rewrites
- New AI judge roles
- Streamlit parity redesign
- New business systems (billing, auth, CRM)

## 3) What was reviewed

This plan is based on direct review of:

- `README.md`
- `docs/specs/frontend-spec.md`
- `docs/specs/frontend-uiux-audit.md`
- `docs/ux-simplification-plan.md`
- `docs/product-realignment-plan.md`
- `docs/product-realignment-followup-plan.md`
- `docs/product-value-loop-review.md`
- `docs/loop-contract.md`
- `web/src/styles/tokens.css`
- `web/src/app/globals.css`
- `web/src/components/app-shell-v2.tsx`
- `web/src/components/app-layout.tsx`
- `web/src/app/(app)/dev/dev-gallery.tsx`
- `web/src/ui/*`
- `web/src/features/*` (workspace, validation, worksheet, judges, run, history, marketing, settings)
- `web/scripts/test-ux-polish.mjs`
- `docs/e2e-test-suite-plan.md`

Skill context loaded:

- `impeccable` skill
- `intent` skill

Current skill-context signal:

- `PRODUCT.md` and `DESIGN.md` present (Precision Workbench landed in tokens, Phase 2)
- Design contracts + motion + voice rules under `docs/design/`
- Token/copy lint gates in `web` `test:unit`
- No active automatic Impeccable detector hook yet

## 4) Current-state snapshot

### What is already strong

- Clear frontend stack and modern architecture (Next.js 16, TypeScript, Tailwind v4, Radix primitives)
- Existing token foundation in `web/src/styles/tokens.css` and `globals.css`
- App shell v2 is live with desktop sidebar and mobile bottom nav
- UI primitives are centralized (`web/src/ui/*`) with consistent min target sizes
- Surface components are substantial and fairly modular (`web/src/features/*`)
- `/dev` gallery already exercises many critical components and states
- Product loop copy discipline and CTA clarity checks already exist (`test-ux-polish.mjs`)
- Good prior audits and planning docs with concrete UX evidence

### What is still missing for a "never look back" setup

1. No single canonical design foundation artifacts (`PRODUCT.md`, `DESIGN.md`)
2. No unified master plan that links strategy, UX, visual craft, and governance end to end
3. Historical spec drift still present in `docs/specs/frontend-spec.md` sections
4. No enforced visual regression gate in normal delivery flow
5. No explicit design review operating model with ownership and release gates
6. No locked, measurable quality scorecard for every route and component layer

## 5) Non-negotiable product UX principles (Intent)

These rules apply to every feature and UI change:

1. Respect user autonomy: no manipulative patterns, clear choices, clear consequences.
2. Design for real conditions: small screens, interruption, stress, low bandwidth, and assistive tech.
3. Make intent visible: every page answers "what can I do here, why now, and what is next".
4. Evidence over intuition: decisions must be testable via user outcomes and behavior.
5. Systems over screens: optimize full loops, not isolated pages.
6. Ethical defaults: opt-in, transparent, user-protective choices.

## 6) Non-negotiable visual craft principles (Impeccable)

1. Operate-mode clarity first: scanability and task completion over decorative styling.
2. Strong hierarchy through typography, spacing, contrast, and structure.
3. Flat, disciplined surfaces by default; elevation used sparingly and intentionally.
4. One signature visual moment per surface, not many competing accents.
5. Every component ships with complete state behavior, not only the happy path.
6. Token discipline only: no off-scale, ad hoc values in production UI.

## 7) Program deliverables

This round must produce the following durable assets.

### Foundation artifacts

- `PRODUCT.md` (Intent context + user, product, constraints, ethics, success definition)
- `DESIGN.md` (visual authority: palette, typography, spacing, motion, component grammar)
- `docs/design/design-decision-log.md` (locked decisions and rationale)
- `docs/design/design-quality-scorecard.md` (route and component scoring rubric)
- `docs/design/component-contracts.md` (API, states, do/dont guidance for each core component)
- `docs/design/content-and-voice-rules.md` (UI copy vocabulary and microcopy rules)
- `docs/design/accessibility-and-inclusion-matrix.md` (WCAG and inclusive behavior by pattern)
- `docs/design/motion-system.md` (durations, easing, allowed transitions, reduced-motion behavior)

### Execution safeguards

- Visual regression test lane (Playwright screenshot or equivalent deterministic diff)
- Token and copy lint checks in CI
- Mandatory `/dev` gallery coverage for every shipped component state
- UX acceptance checklist in PR template

## 8) Workstreams and owners

## Workstream A - Context and strategy lock (Intent-led)

Goal: remove ambiguity before design changes.

Outputs:

- Finalized product context
- UX problem framing and prioritized opportunity map
- Success metrics that align user value and business value

Skills:

- Intent context
- Strategize
- Evaluate
- Measure

## Workstream B - Design system lock (Impeccable-led)

Goal: one coherent visual system with no drift.

Outputs:

- DESIGN.md and component contracts
- Token and typography lock
- Interaction and state grammar

Skills:

- Impeccable init/document/extract
- Typeset/layout/colorize/polish
- Audit

## Workstream C - Information architecture and flows (Intent-led)

Goal: every route has one clear job and one clear primary action.

Outputs:

- Route-level job map
- Canonical user journeys
- Navigation and hierarchy rules

Skills:

- Journey
- Organize
- Wireframe

## Workstream D - Accessibility and resilience hardening (Intent-led)

Goal: real-world robustness by default.

Outputs:

- Error/empty/loading behavior standards
- Keyboard and screen-reader interaction standards
- Edge case and recovery playbooks

Skills:

- Include
- Fortify

## Workstream E - Engineering handoff and implementation quality (bridge)

Goal: prevent design intent loss during build.

Outputs:

- Implementation-ready UX specs by surface
- Test plan for unit/integration/E2E and visual checks
- Definition-of-done gates

Skills:

- Specify
- Measure

## 9) Component system setup blueprint

Define component layers and freeze responsibilities.

### Layer 0: Tokens and foundations

Files:

- `web/src/styles/tokens.css`
- `web/src/app/globals.css`

Must lock:

- Color semantics
- Typography scale
- Radius and elevation policy
- Spacing scale
- Motion tokens and reduced-motion behavior

### Layer 1: Primitives

Files:

- `web/src/ui/button.tsx`
- `web/src/ui/input.tsx`
- `web/src/ui/textarea.tsx`
- `web/src/ui/select.tsx`
- `web/src/ui/switch.tsx`
- `web/src/ui/slider.tsx`
- `web/src/ui/card.tsx`
- `web/src/ui/badge.tsx`
- `web/src/ui/dialog.tsx`
- `web/src/ui/tooltip.tsx`
- `web/src/ui/skeleton.tsx`
- `web/src/ui/empty-state.tsx`

Must lock:

- State matrix for each primitive (default, hover, active, focus-visible, disabled, loading, error when relevant)
- Minimum touch target and keyboard behavior
- ARIA contract and label expectations

### Layer 2: Shared product patterns

Examples:

- `WorkspaceNav`, `WorkspaceActionBar`, `ValidationActionBar`
- `ValidationProgressChecklist`, `ReadinessGateModal`
- `VerdictCard`, `WorkflowBrief`, `JudgeColumn`, `ConfidenceBars`, `VersionComparison`

Must lock:

- Pattern purpose
- Inputs/outputs
- Visual hierarchy
- State behavior
- Allowed variants only

### Layer 3: Surface compositions

Surfaces:

- Landing (`/`)
- Ideas (`/workspaces`)
- Create (`/workspaces/new`)
- Case (`/workspaces/[workspaceId]/validation`)
- Pitch (`/workspaces/[workspaceId]/worksheet`)
- Reviews (`/workspaces/[workspaceId]/judges`)
- Run (`/run/[runId]`)
- History (`/history`)
- Settings (`/settings`)

Must lock:

- One primary job per surface
- One primary CTA above fold (unless an explicit exception is documented)
- Section order and disclosure behavior
- Cross-surface consistency rules

## 10) Route-by-route completion checklist

Every route must pass all checks before this initiative is considered complete.

### 10.1 Landing (`/`)

- Value proposition clarity in first viewport
- One primary conversion CTA vocabulary
- Real product visual trust signal
- No navigation or visual noise that competes with primary action

### 10.2 Ideas list (`/workspaces`)

- Fast scan of workspace status, latest movement, next action
- Loading, empty, and error states with clear recovery
- 44px target policy and keyboard-visible focus throughout

### 10.3 Create (`/workspaces/new`)

- Minimal first-save flow
- Progressive disclosure for advanced fields
- Validation and helper copy clarity
- Mobile-first progression with no dead ends

### 10.4 Case (`/workspaces/[workspaceId]/validation`)

- Single highest-value next step made obvious
- Assumption/evidence/experiment/interview flows robust in all states
- Full keyboard and assistive-tech operability
- Reliable mutation success and failure feedback

### 10.5 Pitch (`/workspaces/[workspaceId]/worksheet`)

- Clear edit and save loop
- Versioning and diffs discoverable but not noisy
- Inline AI assistance behavior predictable and scoped

### 10.6 Reviews (`/workspaces/[workspaceId]/judges`)

- Readiness understanding and launch confidence
- Error, loading, and handoff states complete
- Launch settings legible and non-overwhelming

### 10.7 Run (`/run/[runId]`)

- Canonical decision dashboard (state → decision → scores → blocker/proof → timeline)
- Single next action clarity at completion
- Debate, confidence, transcript, and context disclosed progressively
- SSE connect/reconnect/failure states visible and graceful
- Fold experiment retired; one layout for all run states

### 10.8 History (`/history`)

- Fast lineage comprehension
- Clear path back into active work
- Consistent row interaction model with Ideas

### 10.9 Settings (`/settings`)

- Advanced controls clearly non-blocking for normal user flow
- Safe defaults and understandable labels
- Error and persistence behavior explicit

### 10.10 Dev gallery (`/dev`)

- Every shipped component represented
- Every critical state represented
- Acts as the canonical visual/state reference for QA and regressions

## 11) Phase roadmap (5 phases)

### Phase 1 - Foundation and audit lock (Week 1-2)

Goal: lock context, design direction, and the current-state quality baseline.

Work:

- Complete Intent context setup and finalize `PRODUCT.md`.
- Complete Impeccable design context setup and finalize `DESIGN.md`.
- Reconcile historical doc drift and lock active decisions in the design decision log.
- Run a full route and component audit with severity, owner, and priority tags.
- Establish baseline quality scores for routes, components, accessibility, and consistency.

Deliverables:

- `PRODUCT.md`
- `DESIGN.md`
- `docs/design/design-decision-log.md`
- Updated route audit and issue severity map
- Component state coverage baseline
- Accessibility gap baseline

Exit criteria:

- Team agrees on one UX loop contract and one visual direction.
- Every major issue has severity and ownership.
- No unresolved ambiguity in product vocabulary or primary CTA intent.

### Phase 2 - Design system hardening (Week 2-3)

Goal: freeze design-system rules so UI work stops drifting.

Work:

- Lock token usage policy for color, typography, spacing, radius, elevation, and motion.
- Define primitive component contracts and full state matrices.
- Define shared pattern contracts for key product blocks (navigation, action bars, decision blocks, progress patterns).
- Add token and copy rule checks into engineering workflows.

Deliverables:

- `docs/design/component-contracts.md`
- `docs/design/motion-system.md`
- `docs/design/content-and-voice-rules.md`
- Token and copy lint rules/check scripts

Exit criteria:

- No off-system visual values in production UI paths.
- All primitives meet interaction, accessibility, and state-completeness requirements.
- Shared patterns have written contracts and accepted usage boundaries.

### Phase 3 - Surface redesign and alignment (Week 3-5)

Goal: make every major route feel like one coherent, intentional product.

Work:

- Apply UX hierarchy and IA refinements route by route.
- Enforce one clear primary action model per core surface.
- Standardize disclosure, spacing rhythm, and visual hierarchy across features.
- Complete copy consistency pass with evidence/decision vocabulary rules.
- Fill missing `/dev` coverage for all shipped component states tied to these surfaces.

Deliverables:

- Route-level UX and visual refinements across all core surfaces
- Updated `/dev` gallery state coverage for touched components
- Copy consistency and terminology pass completion report

Exit criteria:

- One primary job and one primary CTA pattern is visible per core surface.
- Core routes present consistent interaction and visual language.
- No high-severity route-level UX inconsistency remains open.

**Closed 2026-07-28** (D-013). See `docs/design/phase-3-copy-consistency-report.md`.

### Phase 4 - Resilience, accessibility, and verification hardening (Week 5-7)

Goal: ensure quality under real-world conditions and protect against regressions.

Work:

- Complete loading, empty, error, partial, and offline state handling for core flows.
- Run full keyboard, screen-reader, reduced-motion, and contrast compliance passes.
- Add visual regression checks and route-critical E2E checks into CI.
- Add UX/design contract checks that fail on drift in core patterns.

Deliverables:

- Non-happy-path state completion for critical routes
- Accessibility compliance pass report
- Visual regression lane in CI
- Updated E2E coverage for create -> case -> review -> run -> iterate

Exit criteria:

- Core flows pass resilience and accessibility gates.
- Regressions are caught before merge in normal CI flow.
- Route and component scorecards stay above agreed quality floor.

**Closed 2026-07-28** (D-017). See `docs/design/phase-4-resilience-report.md`, `docs/design/accessibility-compliance-pass.md`.

### Phase 5a - IA + surface craft (Week 7)

Goal: fix placement and density debt uncovered after Phase 4 without reopening the visual world.

Work:

- Case hub + sub-routes (Assumptions / Evidence / Experiments / Interviews); keep validation children out of the global sidebar.
- Shared dismissible menus; actionable Case progress; assumption column collapse; experiments + evidence craft; quiet judge columns.
- Logo mark + landing verdict climax redesign.
- Review decision dashboard on `/run/[runId]` (D-024): state panel, split verdict, score strip, blocker/proof pair, debate timeline; retire fold variants.

Exit criteria:

- Case secondary nav is the only place for ledger sections.
- Add… / More / Advanced dismiss on outside click.
- Run judge detail is progressive, not a wall of text.
- Completed and live runs answer decision / reason / next proof in the first viewport.

**Closed 2026-07-29** for review-page craft (D-018–D-024). Case hub routes, dismissible menus, progress/assumptions/experiments/evidence/judge craft, logo + landing climax, and the review decision dashboard are in web.

### Phase 5b - Governance and handoff freeze (after 5a)

Goal: keep this quality level stable after the initiative closes.

Work:

- Establish design review cadence and ownership model.
- Add PR design acceptance checklist and release quality checklist.
- Lock change-control protocol for tokens, copy vocabulary, and shared components.
- Define monthly quality review and debt triage routine.

Deliverables:

- Governance playbook for design quality reviews
- PR and release checklists
- Design change-control process
- Ongoing scorecard review schedule

Exit criteria:

- Every design-affecting change has a clear acceptance gate.
- Teams follow one documented process for design-system changes.
- Design debt intake and triage is active and owned.

## 12) Quality gates (must pass before completion)

1. Component state coverage:
   - 100% coverage for core components in `/dev` with documented states.
2. Accessibility:
   - Keyboard flow and visible focus pass on all core routes.
   - Contrast and reduced-motion behavior pass.
3. Consistency:
   - Token and copy lint checks pass.
   - No unauthorized visual/style drift.
4. UX clarity:
   - Primary action clarity validated in moderated walkthroughs.
5. Reliability:
   - E2E coverage for create -> case -> review -> run -> iterate loop.

## 13) Governance model (to avoid future drift)

### Weekly

- 30-minute design quality review over merged UI PRs
- Quick scorecard update by route and component domain

### Every release

- Design acceptance checklist required for release candidate
- Visual regression report reviewed before ship

### Monthly

- UX metrics and user feedback synthesis
- Top 3 quality regressions and remediation plan
- Token/component contract update only via decision log

## 14) Risks and mitigation

1. Risk: re-opening old aesthetic debates.
   - Mitigation: explicit design decision log with one active direction.
2. Risk: improvements become visual-only and ignore UX loop value.
   - Mitigation: Intent-driven UX metrics tied to user outcomes.
3. Risk: component drift across fast feature work.
   - Mitigation: CI lint + visual checks + contract docs.
4. Risk: accessibility regressions under new polish.
   - Mitigation: include/fortify checks as release gates.
5. Risk: plan fragmentation into many docs again.
   - Mitigation: this file as program index plus strict doc ownership.

## 15) Immediate next actions

1. Start Phase 5b governance and handoff freeze.
2. Keep review dashboard contracts (`RunStatePanel`, `JudgeScoreStrip`, `DebateTimeline`, `VerdictCard`, `WorkflowBrief`) stable unless a dated decision says otherwise.
3. Keep `test:token-lint` + `test:copy-lint` + `test:state-lint` green on every UI PR.

---

If this plan is executed in order with strict phase gates, Gavel will have a coherent, premium UI/UX system that is resilient, measurable, and maintainable without repeated redesign cycles.
