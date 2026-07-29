# Review Decision Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `/run/[runId]` with the approved sample-inspired decision dashboard across running, completed, failed, and cancelled states while preserving the existing review-to-Case loop.

**Architecture:** Keep `RunSheetContent` as the REST/SSE and mutation orchestrator. Recompose its output around focused display components for state, verdict, judge scores, blocker/action, and debate timeline. Reuse existing synthesis parsing, experiment derivation, judge cards, appeal, lineage, and CTA resolution without changing backend contracts.

**Tech Stack:** Next.js 16, React 19, TypeScript 5, Tailwind CSS v4, TanStack Query, existing SSE reducer, Playwright, axe-core.

## Global Constraints

- Follow [the approved design specification](../specs/2026-07-29-review-decision-dashboard-design.md).
- Preserve the locked Precision Workbench system in `DESIGN.md`: cool zinc grounds, flat bordered surfaces, Geist, ink primary CTA, sparse accent steel.
- Preserve Case as the ledger for unfinished proof and keep one primary CTA.
- Use founder-facing “review”, never “roast”, for product UI.
- Meet WCAG 2.2 AA, 44px targets, visible focus, non-color status, reduced-motion behavior, and structural mobile stacking.
- Do not add a dependency or change backend/API schemas.
- Do not modify `CaseLatestReview`.
- Do not create a git commit unless the user explicitly asks.
- Immediately before UI edits, load Impeccable `reference/craft-floor.md`.

---

### Task 1: Lock the dashboard behavior with failing integration checks

**Files:**
- Modify: `web/e2e/specs/run-view.spec.ts`
- Modify: `web/e2e/specs/a11y.spec.ts`

**Interfaces:**
- Consumes: existing stub run helpers and `/run/[runId]`.
- Produces: stable accessible names for the decision region, judge score strip, blocker region, next-proof region, and debate timeline.

- [ ] **Step 1: Add completed-dashboard assertions**

Extend the completed synthesis test with the target structure:

```ts
const decision = page.getByRole("region", { name: "Review decision" });
await expect(decision.getByRole("heading", { name: "Iterate" })).toBeVisible();
await expect(page.getByRole("list", { name: "Judge scores" }).getByRole("listitem")).toHaveCount(5);
await expect(page.getByRole("region", { name: "Biggest blocker" })).toBeVisible();
await expect(page.getByRole("region", { name: "Next proof step" })).toBeVisible();
await expect(page.getByRole("region", { name: "Debate timeline" })).toBeVisible();
```

- [ ] **Step 2: Add running and cancelled state assertions**

In the streaming test, assert the stable dashboard shell before completion:

```ts
await expect(page.getByRole("region", { name: "Review in progress" })).toBeVisible();
await expect(page.getByRole("list", { name: "Judge scores" })).toBeVisible();
```

In the cancellation test, assert recovery content:

```ts
await expect(page.getByRole("region", { name: "Review cancelled" })).toBeVisible();
await expect(page.getByRole("link", { name: "Back to Case" }).first()).toBeVisible();
```

- [ ] **Step 3: Strengthen completed-run accessibility coverage**

After the existing axe assertion, verify heading order and keyboard-visible disclosures:

```ts
await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
await page.getByRole("button", { name: "Full rationale" }).focus();
await expect(page.getByRole("button", { name: "Full rationale" })).toBeFocused();
```

Keep `Full rationale` as the existing native `<summary>` control, which Playwright exposes with button semantics.

- [ ] **Step 4: Run the focused tests and confirm they fail for missing dashboard regions**

Run:

```bash
cd web
npx playwright test e2e/specs/run-view.spec.ts e2e/specs/a11y.spec.ts
```

Expected: existing behavior remains functional, but the new named dashboard regions are absent.

---

### Task 2: Build the state, verdict, and judge-score summary layer

**Files:**
- Create: `web/src/features/run/run-state-panel.tsx`
- Create: `web/src/features/run/judge-score-strip.tsx`
- Modify: `web/src/features/run/verdict-card.tsx`
- Modify: `web/src/features/run/run-page-copy.ts`
- Modify: `web/src/app/(app)/dev/dev-gallery.tsx`

**Interfaces:**
- `RunStatePanel` consumes `status: RunStatus`, `phase: RunPhase`, `error: RunError | null`, `cancelMessage: string | null`, and `recoveryHref?: string`.
- `JudgeScoreStrip` consumes `judges: RunState["judges"]` and `revoteBaseline: Partial<Record<JudgeId, Verdict>>`.
- `VerdictCard` keeps its current public props and exposes `aria-label="Review decision"` on the completed decision region.

- [ ] **Step 1: Add `RunStatePanel`**

Implement one state focal region:

```ts
export type RunStatePanelProps = {
  status: RunStatus;
  phase: RunPhase;
  error: RunError | null;
  cancelMessage: string | null;
  recoveryHref?: string;
};

export function RunStatePanel(props: RunStatePanelProps) {
  if (props.status === "completed") return null;
  // created/running/connecting: current phase and honest progress
  // failed: plain cause plus one recovery action when recoverable
  // cancelled: preserved-work message plus Back to Case when available
}
```

Use `role="region"` with state-specific accessible names. Preserve the current failure message and `recoverable` behavior. Do not render a recommendation or score.

- [ ] **Step 2: Add `JudgeScoreStrip`**

Render the fixed `JUDGE_ORDER` as an accessible list. Each item includes judge name, lens, status, score, stance, and re-vote delta when present:

```ts
export type JudgeScoreStripProps = {
  judges: RunState["judges"];
  revoteBaseline: Partial<Record<JudgeId, Verdict>>;
};

export function JudgeScoreStrip({ judges, revoteBaseline }: JudgeScoreStripProps) {
  return <ul aria-label="Judge scores">{/* JUDGE_ORDER items */}</ul>;
}
```

Use waiting/reading/unavailable text for non-revealed judges. Do not substitute zero for missing scores. Keep judge color to the existing identity dot.

- [ ] **Step 3: Recompose `VerdictCard` as the sample-inspired decision zone**

Keep existing parsing and quality checks. Change only the structured result composition:

```tsx
<article aria-label="Review decision">
  {quality.lowConfidence ? <LowConfidenceBanner ... /> : null}
  <header className="grid gap-4 border-l-[6px] ... md:grid-cols-[0.8fr_1.2fr]">
    <div>{/* recommendation and confidence */}</div>
    <div>{/* Core reason using shortWhy(structured) */}</div>
  </header>
  <details>{/* existing strengths, risks, disagreement */}</details>
</article>
```

Keep semantic red, amber, or green on the recommendation text only. Keep the full rationale disclosure and all existing fallback paths.

- [ ] **Step 4: Add canonical state and dashboard copy**

Add only the labels needed by the new components to `RUN_PAGE_COPY`, including:

```ts
coreReason: "Core reason",
biggestBlocker: "Biggest blocker",
nextProofStep: "Next proof step",
debateTimeline: "Debate timeline",
restoringReview: "Restoring saved review",
```

Reuse existing strings for Review, Debate, Synthesis, Back to Case, and cancellation.

- [ ] **Step 5: Add isolated gallery states**

In `/dev`, render `RunStatePanel` for running, failed, and cancelled states, plus `JudgeScoreStrip` with waiting, revealed, and unavailable judges. Use existing fixtures and real component contracts rather than duplicate mock markup.

- [ ] **Step 6: Run focused static checks**

Run:

```bash
cd web
npm run lint -- src/features/run/run-state-panel.tsx src/features/run/judge-score-strip.tsx src/features/run/verdict-card.tsx src/features/run/run-page-copy.ts "src/app/(app)/dev/dev-gallery.tsx"
npm run test:structured
npm run test:reducer
```

Expected: all commands pass.

---

### Task 3: Build the blocker/action pair and debate timeline

**Files:**
- Modify: `web/src/features/run/workflow-brief.tsx`
- Create: `web/src/features/run/debate-timeline.tsx`
- Modify: `web/src/features/run/debate-consequence-block.tsx`
- Modify: `web/src/app/(app)/dev/dev-gallery.tsx`

**Interfaces:**
- `WorkflowBrief` keeps its existing props and CTA resolver behavior.
- `DebateTimeline` consumes `turns: DebateTurnView[]` and `currentRound: number`.
- `DebateConsequenceBlock` keeps its current props and gains `compact?: boolean`.

- [ ] **Step 1: Recompose `WorkflowBrief`**

Reuse the already parsed `structured` value and derive:

```ts
const blocker =
  structured?.highest_priority?.trim() ||
  structured?.top_problems?.[0]?.trim() ||
  structured?.top_risks?.[0]?.trim() ||
  null;
```

Render a responsive pair:

```tsx
<div className="grid gap-4 lg:grid-cols-2">
  <section aria-label="Biggest blocker">{/* blocker and why it matters */}</section>
  <section aria-label="Next proof step">
    {/* ExperimentCard summary, one resolved primary CTA, More menu */}
  </section>
</div>
```

Keep `ensureCaseExperiment`, evidence replay, appeal, revise, and `MoreMenu` logic unchanged. Remove the outdated comment that completed-run problems live only on Case.

- [ ] **Step 2: Add `DebateTimeline`**

Use the existing ordered `DebateTurnView[]`:

```ts
export function DebateTimeline({
  turns,
  currentRound,
}: {
  turns: DebateTurnView[];
  currentRound: number;
}) {
  return <section aria-label="Debate timeline">{/* ordered turns */}</section>;
}
```

Each row shows round, judge/moderator label, and a two-line excerpt. Streaming turns expose “speaking” text. Empty running state says the timeline begins when debate starts. Empty completed state omits the region.

- [ ] **Step 3: Add a compact debate-change summary**

Keep `deriveDebateConsequence` as the single source. Add `compact?: boolean` to `DebateConsequenceBlock` and `DebateConsequenceView`. Compact mode shows disagreement, movement count or most material movement, and unresolved risk, with a disclosure to the existing full detail.

- [ ] **Step 4: Add gallery coverage for content ranges**

Render:

- short and long blocker/action content
- no blocker fallback
- empty/running timeline
- six-turn completed timeline
- compact and full debate consequence

- [ ] **Step 5: Run focused checks**

Run:

```bash
cd web
npm run lint -- src/features/run/workflow-brief.tsx src/features/run/debate-timeline.tsx src/features/run/debate-consequence-block.tsx "src/app/(app)/dev/dev-gallery.tsx"
npm run test:verdict-next
npm run test:debate-consequence
npm run test:experiment
```

Expected: all commands pass.

---

### Task 4: Recompose `/run/[runId]` into one canonical dashboard

**Files:**
- Modify: `web/src/features/run/run-sheet.tsx`
- Modify: `web/src/app/(app)/run/[runId]/page.tsx`
- Modify: `web/src/features/settings/advanced-settings-panel.tsx`
- Modify: `web/package.json`
- Delete: `web/src/features/run/run-fold-layout.ts`
- Delete: `web/src/features/run/use-run-fold-variant.ts`
- Delete: `web/scripts/test-run-fold-layout.mjs`

**Interfaces:**
- `RunSheet` becomes `RunSheet({ runId }: { runId: string })`.
- Existing REST bootstrap, `useRunStream`, appeal mutation, experiment seeding, and run controls remain unchanged.
- The route no longer reads `searchParams.fold`.

- [ ] **Step 1: Remove the obsolete fold experiment**

Delete the two fold source files and their unit script. Remove:

- `initialFold` props and `useRunFoldVariant`
- `RUN_FOLD_ORDERS` and `RunFoldSection`
- `test:fold` from `package.json` and `test:unit`
- the `?fold=a|b` maintainer text from Advanced Settings

Keep the legacy local-storage cleanup in `lib/settings/advanced-settings.ts`; it prevents stale preferences from returning.

- [ ] **Step 2: Compact the run header**

Use working name or idea preview as the single `h1`, retain Back to Case, breadcrumb, version, run ID, and Export, and remove duplicate “Review complete” title/status prose. Keep live status copy in `RunStatePanel`.

- [ ] **Step 3: Compose the canonical top dashboard**

After the header:

```tsx
<PhaseRail phase={stream.phase} status={status} />
<RunStatePanel ... />
{showDecisionCard ? <VerdictCard ... /> : null}
<JudgeScoreStrip judges={stream.judges} revoteBaseline={stream.revoteBaseline} />
<DebateConsequenceBlock compact ... />
<WorkflowBrief ... />
```

Extend `PhaseRail` with `status: RunStatus` so completion marks all three steps complete and failed/cancelled states remain explicit without color-only cues.

- [ ] **Step 4: Compose judge evidence and timeline**

For completed runs, use a wide-screen `minmax(0, 2fr) minmax(18rem, 1fr)` grid:

- left: existing `JudgeColumn` grid and footnotes
- right: `DebateTimeline`

On mobile, stack judges before timeline. Keep “What the debate changed” full detail and “Debate transcript” as collapsed sections below.

For running runs, preserve progressive judge reveal and keep the live transcript open during debate.

- [ ] **Step 5: Place lineage, appeal, and context**

Use this fixed lower-page order:

1. version improvement and comparison when present
2. appeal/evidence progress
3. completed judge detail and transcript disclosures
4. related reviews, sources, and run metrics

No alternate query order remains.

- [ ] **Step 6: Make loading and terminal states dashboard-shaped**

Change `RunSheet` and route fallbacks to reserve the compact header, phase rail, decision zone, score strip, and two focus panels. Failed and cancelled states preserve any received judge/timeline content. Missing values remain absent or “unavailable”, never zero.

- [ ] **Step 7: Run focused verification**

Run:

```bash
cd web
npm run lint -- src/features/run/run-sheet.tsx src/features/run/phase-rail.tsx "src/app/(app)/run/[runId]/page.tsx" src/features/settings/advanced-settings-panel.tsx
npm run test:unit
npx playwright test e2e/specs/run-view.spec.ts
```

Expected: all commands pass and the Task 1 assertions now find every named region.

---

### Task 5: Verify visual quality, responsiveness, and accessibility

**Files:**
- Modify: `web/e2e/specs/visual-dev.spec.ts`
- Modify: `web/e2e/specs/a11y.spec.ts`
- Modify: `web/e2e/specs/run-view.spec.ts`
- Modify: visual snapshots under `web/e2e/specs/visual-dev.spec.ts-snapshots/`

**Interfaces:**
- Consumes: real `/dev` states and completed stub run.
- Produces: visual and accessibility regression gates for the dashboard family.

- [ ] **Step 1: Add visual snapshot targets**

Add stable `data-testid` containers in `/dev` and capture:

```ts
for (const id of [
  "dev-review-dashboard-completed",
  "dev-review-dashboard-running",
  "dev-review-dashboard-failed",
  "dev-review-dashboard-cancelled",
  "dev-review-dashboard-long-content",
]) {
  const panel = page.getByTestId(id);
  await panel.scrollIntoViewIfNeeded();
  await expect(panel).toHaveScreenshot(`${id}.png`, { maxDiffPixelRatio: 0.02 });
}
```

- [ ] **Step 2: Add responsive assertions**

At a mobile viewport, assert the decision, blocker, next proof step, judges, and timeline appear in DOM order and no horizontal overflow exists:

```ts
await page.setViewportSize({ width: 390, height: 844 });
await expect.poll(() =>
  page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  })),
).toEqual({ scroll: 390, client: 390 });
```

- [ ] **Step 3: Run accessibility and keyboard checks**

Verify:

- one `h1`
- named regions and lists
- phase state announced without color
- all summaries reachable and operable by keyboard
- focus remains visible
- reduced-motion mode removes entrance animation

- [ ] **Step 4: Generate and inspect snapshots**

Run:

```bash
cd web
npx playwright test e2e/specs/visual-dev.spec.ts --update-snapshots
npx playwright test e2e/specs/visual-dev.spec.ts e2e/specs/a11y.spec.ts e2e/specs/run-view.spec.ts
```

Expected: all tests pass. Inspect each changed PNG before accepting it.

- [ ] **Step 5: Inspect the live completed run on desktop and mobile**

Use the existing local stub run. Confirm the first laptop viewport answers state/decision, core reason, and next proof step. Confirm mobile stacking keeps the same reading order and does not compress judge labels.

---

### Task 6: Update contracts and run the final quality gate

**Files:**
- Modify: `docs/design/component-contracts.md`
- Modify: `docs/design/design-decision-log.md`
- Modify: `docs/ui-ux-master-plan.md`

**Interfaces:**
- Produces: durable documentation for the new Run dashboard and retirement of the fold experiment.

- [ ] **Step 1: Update component contracts**

Document:

- `RunStatePanel`
- `JudgeScoreStrip`
- `DebateTimeline`
- expanded `VerdictCard`
- expanded `WorkflowBrief`
- canonical Run dashboard order and complete state matrix

- [ ] **Step 2: Append a dated design decision**

Append D-024 to `design-decision-log.md`:

```md
### D-024 Review decision dashboard
- **Decision:** `/run/[runId]` uses one canonical decision-dashboard hierarchy across all run states.
- **Why:** Founders need decision, reason, consensus, blocker, and next proof step before detailed judge reasoning.
- **Retired:** `panel-first` / `iterate-first` fold variants and `?fold=` maintainer override.
- **Preserved:** Case owns unfinished proof; one primary CTA; progressive judge and transcript disclosure.
```

- [ ] **Step 3: Update the master-plan status**

Record the completed review-page craft work under Phase 5a without reopening the visual system or Case IA.

- [ ] **Step 4: Run full web verification**

Run:

```bash
cd web
npm run format:check
npm run lint
npm run test:unit
npx playwright test e2e/specs/run-view.spec.ts e2e/specs/product-loop.spec.ts e2e/specs/a11y.spec.ts e2e/specs/visual-dev.spec.ts
npm run build
```

Expected: every command passes.

- [ ] **Step 5: Run the Impeccable detector once**

From the repository root:

```bash
node "C:/Users/USER/.claude/skills/impeccable/scripts/detect.mjs" --json \
  web/src/features/run/run-sheet.tsx \
  web/src/features/run/run-state-panel.tsx \
  web/src/features/run/judge-score-strip.tsx \
  web/src/features/run/verdict-card.tsx \
  web/src/features/run/workflow-brief.tsx \
  web/src/features/run/debate-timeline.tsx \
  web/src/features/run/debate-consequence-block.tsx \
  web/src/features/run/phase-rail.tsx
```

Expected: no unresolved detector findings.

- [ ] **Step 6: Perform an independent finish review**

Review the implementation against:

- the original sample mockup
- `PRODUCT.md`
- `DESIGN.md`
- the approved design specification
- desktop and mobile screenshots
- all-state gallery coverage

Apply only material fixes that close a named gap. Do not dilute the approved dashboard back into the old sequential report.
