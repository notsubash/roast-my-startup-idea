# Review Decision Dashboard Design

## Status

Approved direction: sample-inspired decision dashboard, adapted to Gavel's locked Precision Workbench system.

## Job and audience

The surface serves a solo founder who has just started or completed a five-judge review and needs to understand:

1. What is happening or what was decided.
2. Why the panel reached that state.
3. What single proof step should happen next.

The page remains the live run surface and the completed review record. Case remains the ledger for unfinished proof.

## Design thesis

Replace the current long, sequential report composition with a state-aware decision dashboard. Preserve the sample's strongest structural ideas:

- progress and status first
- decision and core reason as the primary visual moment
- five-lens consensus visible at a glance
- biggest blocker paired with one recommended next proof step
- judge reasoning and debate detail available through progressive disclosure

The sample is structural inspiration, not visual authority. Gavel keeps cool zinc grounds, flat bordered surfaces, Geist typography, ink primary actions, sparse accent steel, and semantic color only where it communicates state.

## Scope

In scope:

- `/run/[runId]` across loading, running, completed, failed, and cancelled states
- responsive desktop and mobile composition
- existing verdict, judge, debate, version, appeal, and context content
- the primary handoff from review to Case
- aligned skeleton, reconnect, recovery, and disclosure behavior
- focused component and end-to-end test updates
- retirement of the old linear `panel-first` / `iterate-first` fold experiment in favor of one canonical dashboard hierarchy

Out of scope:

- backend or schema expansion
- new judge roles or metrics
- social sharing and bookmark controls from the sample
- a second experiment workbench on the review page
- a redesign of Case Overview's `CaseLatestReview` teaser
- changes to the global app shell or locked visual system

## Information hierarchy

### 1. Compact run header

Keep Back to Case, workspace context, run/version metadata, and Export. Remove redundant title and completion messaging when the dashboard state already communicates it.

### 2. State and phase rail

Use the existing Review, Debate, and Synthesis progression as the stable orientation device for every run state. The rail must expose complete, active, waiting, interrupted, and failed states through text or icons as well as color.

### 3. Decision zone

For completed runs, pair:

- overall recommendation
- confidence
- core reason
- optional low-confidence or quality warning

This is the page's signature visual moment. Use a soft ink card (no recommendation wash), a thin semantic left border, a small SVG stamp, and semantic color on the recommendation word only. Core reason stays ink.

For running, failed, and cancelled behavior, this same region becomes the state focal point described below.

### 4. Five-judge score strip

Show the five judges in a compact, ordered strip with name, lens, score, and stance. Judge color remains a small identity cue. On mobile, use a horizontally readable compact grid or stacked rows without shrinking targets or labels.

When re-vote data exists, show the current score as primary and the delta as secondary. Do not invent a delta when there is no baseline.

### 5. Debate change note

Summarize whether judges converged, shifted, or remained split. Link or disclose the full score-change detail. Quality and hedging warnings remain visible when applicable. When the disclosed "Point of disagreement" restates the sharpest-split summary already shown, omit it.

### 6. Blocker and next proof pair

Desktop uses a two-column region:

- Biggest blocker: falsification checklist and any *distinct* why-it-matters line. Do not restate the hero core reason under this label.
- Next proof step: the recommended experiment, expected outcome, effort or audience when available, and the single primary CTA.

The primary CTA continues to use `resolveVerdictNextAction`. It may continue on Case, present evidence, revise the pitch, or open the relevant result according to existing state. Secondary actions remain in More.

Mobile stacks the next proof step directly after the blocker so the decision-to-action path remains intact.

### 7. Judge evidence and debate timeline

Use a responsive two-column region on wide screens:

- compact judge summaries with `Full read` disclosure for fix, critique, proof, and before-debate detail
- chronological debate timeline with rounds and moderator synthesis

On narrow screens, judge evidence comes first and the timeline follows. The complete transcript stays collapsed by default after completion.

### 8. Progress and context

Show version improvement when lineage exists, then appeal/evidence progress when present. Related reviews, sources, metrics, and raw transcript remain lower-priority disclosures.

## State behavior

### Loading and completed-run replay

- Render a dashboard-shaped skeleton so the page does not reflow from a generic header into the final structure.
- During SSE replay, distinguish "restoring saved review" from a new live run.
- Reveal stable regions as data arrives while keeping the decision zone reserved.

### Running

- Keep the same dashboard shell.
- Make the active phase prominent in the rail.
- Replace unavailable result regions with phase-specific progress, judge skeletons, and live debate content.
- Do not show a false recommendation, score, or experiment before synthesis provides it.
- Keep Cancel and reconnect behavior accessible without competing with the active phase.

### Completed

- Show the full decision dashboard.
- Place the single next action above detailed judge reasoning.
- Preserve appeal, version comparison, export, and complete transcript access.

### Failed

- Replace the decision zone with a plain-language failure summary, known cause, recoverability, and one recovery action.
- Preserve any judge outputs or debate turns already received.
- Do not render missing judges or synthesis as zero scores.

### Cancelled

- Replace the decision zone with cancellation status and what was preserved.
- Provide Back to Case or an existing restart/revise route when valid.
- Preserve completed partial output and context.

## Architecture and reuse

The implementation should be a layout refactor over existing contracts:

- `run-sheet.tsx` remains the state and SSE orchestrator.
- `VerdictCard` supplies parsed recommendation, confidence, rationale, and quality messaging.
- `WorkflowBrief` and `resolveVerdictNextAction` retain next-action logic and Case handoff.
- `JudgeColumn` retains progressive judge detail, with a compact summary treatment for the dashboard.
- `DebateConsequenceBlock`, `DebateTranscript`, `LatestImprovement`, `AppealSection`, and `RunContextGroup` retain their data responsibilities.
- `structured-synthesis.ts`, experiment derivation, and API contracts remain unchanged.
- `run-fold-layout.ts`, its query preference, and the corresponding advanced setting can be removed because the approved dashboard no longer has two meaningful linear fold orders.

Prefer a small completed-layout composition extracted from `RunSheetContent` if needed for readability. Do not introduce a generic dashboard framework or new dependency.

## Data flow

1. `RunSheet` bootstraps run metadata through `getRunStatus`.
2. `useRunStream` supplies live or replayed judge, debate, synthesis, appeal, and metric state.
3. Existing parsers derive the recommendation, confidence, blocker, experiment, and score changes.
4. The dashboard composition chooses state-appropriate regions without altering the data source.
5. The primary action continues through the existing verdict resolver and Case experiment handoff.

## Accessibility and responsive requirements

- WCAG 2.2 AA remains the floor.
- All controls retain visible focus and at least 44px targets.
- Status is never color-only.
- Heading order follows page, region, and disclosure hierarchy.
- Live updates use existing polite announcements without repeatedly reading the entire dashboard.
- Reduced motion disables score and verdict entrance animation.
- Mobile uses structural stacking, not compressed desktop columns.
- Long synthesis and judge text must wrap without breaking layout.

## Verification

Update or add the smallest checks that protect the new behavior:

- unit coverage for any new pure layout/state derivation
- `run-view.spec.ts` for phase progress, completed decision hierarchy, recovery states, disclosures, and Case CTA
- `product-loop.spec.ts` to preserve review-to-Case handoff
- `/dev` coverage for completed, running, failed, cancelled, replay-loading, long-content, and mobile-width states
- visual screenshots for representative completed and running states
- accessibility checks for headings, names, focus order, status semantics, and disclosure controls
- existing token, copy, state, fold-layout, reducer, synthesis, and next-action tests

## Success criteria

- A founder can identify the current state or final decision, the core reason, and the next proof step without scrolling on a typical laptop viewport.
- Only one primary action competes for attention.
- Detailed reasoning remains available without dominating the first read.
- Running, failed, and cancelled runs feel like intentional states of the same product surface.
- The review still hands unfinished work to Case rather than creating a parallel ledger.
