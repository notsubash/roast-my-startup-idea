# Gavel Product Value & Loop Review

## Verdict (updated 2026-08-10)

Phases 0–4 of the founder loop are shipped per `docs/loop-contract.md`:
Continue on Case persists a workspace Experiment; Reviews launch with
`parent_run_id`; trust rules demote `founder_note` theater; advisor prompts
lead concern → fix → proof.

Remaining post-v1 work is honesty/depth (score demotion further, belief-update
objects, assist writeback), not rebuilding the Case loop. Historical P0
sections below are retained as archaeology — do not treat them as open bugs
without re-checking the code paths named in `docs/loop-contract.md`.

## Intended loop vs actual loop

### Intended (product contract)

```text
Draft worksheet → Case home (one next validation step)
  → Log assumptions / evidence / experiments
  → Pass readiness → Judges review
  → Decision + fixes + proof asks
  → Handoff into Case → run the experiment / log proof
  → Revise worksheet → re-run → see deltas vs prior version
```

Sources: `README.md`, `docs/idea-validation-workspace-research.md`, `docs/specs/idea-validation-workspace-spec.md`, `docs/feature-spec.md`, `docs/product-roadmap-spec.md`.

### Actual (web + API)

```text
Landing → /workspaces/new (core 5 fields)
  → /validation?log_interview=1  OR  /workspaces/[id] (Case overview)
  → Validation board (CRUD) + Overview next-action CTA
  → /judges → readiness modal → POST /api/runs (no parent_run_id)
  → /run/[id]: VerdictCard + WorkflowBrief
       ITERATE → Continue on Case (/validation); appeal secondary (More)
       GO/NO-GO → /worksheet?revise=1
  → Optional: Judges PostRoastHandoff → Add to Case, then work there
  → Manual re-launch from Reviews (new unlinked v1 run)
```

Phase 0 closed the primary CTA target (Case). Phase 1 persists a workspace Experiment from synthesis on Continue on Case and focuses it on Validation. Phase 2 auto-chains `parent_run_id` and surfaces version progress.
### Breaks

| Intended moment | Actual behavior | Break type |
| --- | --- | --- |
| One home for “what next?” after roast | Run CTA, Judges handoff, Case overview, Ideas row KPIs | Dual / multi homes |
| Complete the recommended experiment → evidence in ledger | Primary CTA persists + focuses a Case Experiment; appeal optional | Closed (Phase 1) |
| Re-run shows progress vs prior review | `JudgesView` never passes `parent_run_id`; `VersionComparison` needs it | Missing loop |
| Handoff becomes testable work | Bulk-create; evidence targets → `founder_note`; checklist can advance on weak signals | Theater / false progress |
| Case is source of truth for proof | Appeal text never writes Case evidence; `experiment_context` echoed, not judged | Split brain |
| Panel advises the next falsifiable proof | Prompts maximize roast prose; UI already hides it; proof/fix/experiment under-weighted | AI hired for wrong job |

### Journey stage scores (prose)

Scored on **job clarity**, **decision quality**, **continuity**, and **trust**.

- **Intake / worksheet** — Job clarity strong (core five fields). Decision quality medium (enough to start; deferred placeholders dilute later). Continuity weak after save (toast, no push). Trust medium (structure can look complete while `"Not captured yet."` stubs remain).
- **Case / Validation** — Job clarity medium when Overview vs Validation compete. Decision quality strong *when used* (real evidence/experiment CRUD). Continuity weak as a post-review destination. Trust weak when founder notes and unchecked experiments advance checklist/confidence.
- **Review launch** — Job clarity strong (“Start review”). Decision quality medium (readiness briefing teaches; speculative override allows thin cases). Continuity broken (no `parent_run_id`). Trust medium.
- **Judge panel + synthesis** — Job clarity mixed: UI says “Review / Proof needed”; models still write “roast.” Decision quality medium-strong when structured fields fire (GO/ITERATE/NO-GO, experiment object, lens-isolated proof asks) and drops when fixes/asks collide or meta-summarize. Continuity weak into Case. Trust medium — sharp prose feels authoritative even when the ask is generic.
- **Post-review CTA** — Continuity improved (ITERATE → Case); decision quality still weak until a persisted experiment lands (Phase 1).
- **Re-review / iteration** — Continuity and decision quality fail without lineage and visible deltas; trust suffers when v2 feels like another one-shot roast.

**Strong but underused:** structured worksheet, deterministic validation ledger, lens-isolated proof asks, synthesis `recommended_experiment` / `highest_priority`, re-vote deltas, compact judge hierarchy (concern + proof over prose).

**Overbuilt relative to the loop:** appeal-as-default experiment completion; multiple next-action homes; debate transcript volume; roast-primary prompt/schema while founders need one experiment.

## What users truly need (jobs)

Primary user: solo / early founder iterating **one** idea this week.

1. **Know the single highest-impact proof step** — not “read five roasts,” not “open transcript,” not “pick among Complete experiment / Revise / Add tasks.”
2. **Do that step in the same ledger that readiness and judges read** — interview, metric, LOI, or experiment with a pass/fail threshold and a recorded outcome.
3. **See whether the idea got stronger** — worksheet field delta + panel score/concern delta after a materially changed, evidence-backed re-review.
4. **Trust that checklist / confidence / readiness measure learning, not form-filling** — placeholders, founder notes, and unchecked “completed” experiments must not masquerade as proof.
5. **First pass value without operator chrome** — draft a specific enough case, get a concrete next test, optionally review when ready (already mostly true on intake; broken after review).
6. **Get advisor-grade AI, not roast theater** — each lens should return a ranked concern, one concrete fix, and one verifiable proof bar that can seed Case; synthesis should name one experiment the founder can run this week. Wit is optional seasoning; falsifiability is the product.

Anti-jobs (confirm): model dashboard, vanity scores, social share, enterprise observability, more AI chat for its own sake, dunking on the founder for entertainment.

## Gaps (ranked by founder impact)

> **Status 2026-08-10:** Closed — see `docs/loop-contract.md` Phase 1.

### P0 — Completed review does not close into Case learning

**User moment:** Run finishes with ITERATE. Founder clicks **Continue on Case** and lands on Validation, but there is still no persisted workspace Experiment seeded from synthesis — they may see an empty board or only handoff items. Appeal is secondary (More → Present evidence to judges) and still does not write Case evidence.

**Evidence:**
- `resolve-verdict-next-action.ts` / `workflow-brief.tsx`: ITERATE + workspace → `/validation` (Phase 0). Remaining gap: no auto-create of a workspace Experiment.
- `web/src/lib/experiment/experiment.ts` `deriveExperiment()`: browser-only entity keyed by run id; marked transitional (`ponytail:`); not a workspace `Experiment`.
- `web/src/features/appeal/complete-experiment-modal.tsx`: optional `POST /api/runs/{id}/appeal`; `experiment_context` is response decoration only.
- `web/src/features/appeal/appeal-section.tsx`: progress shown on Run only; no createEvidence / createExperiment.

**Why it matters:** This is the product’s claimed retention loop (evidence → progress). Diagnosis is strong; prescription still dies without a persisted Case experiment.

**Done looks like:** Primary post-ITERATE CTA creates or focuses one workspace Experiment (with pass/fail) and/or Evidence row on Case; appeal stays optional secondary. Founder can state the experiment without re-reading the run.

---

> **Status 2026-08-10:** Closed — see `docs/loop-contract.md` Phase 2.

### P0 — Iteration / version progress is invisible on the normal path

**User moment:** Founder revises the pitch after a review, launches another review from Reviews, finishes v2, opens “Version comparison,” and sees “no prior version” / no panel delta. Ideas list may show scores, but the run page cannot answer “did my changes move the panel?”

**Evidence:**
- `web/src/features/judges/judges-view.tsx` `createRun({ workspace_id, readiness_override, … })` — no `parent_run_id`.
- `src/api/run_manager.py`: `parent_run_id` increments run `version` when present.
- `web/src/features/iteration/version-comparison.tsx`: comparison requires `parentRunId && version > 1`.
- Worksheet versioning works separately (`POST /workspaces/{id}/versions`, Pitch History) but is not wired as the founder-facing “review got better” story.

**Why it matters:** Without visible v1 → v2 deltas, Gavel remains a one-shot review with optional notes — the exact gap `docs/feature-spec.md` Feature 3 and the research loop were meant to close.

**Done looks like:** Launching a review after a completed prior run in the same workspace auto-chains `parent_run_id` (when worksheet or human evidence changed). Run fold shows one combined “what changed: evidence / pitch / scores” block.

---

> **Status 2026-08-10:** Closed — see `docs/loop-contract.md` Phase 0.

### P0 — Dual “what next?” after review (Run vs Judges handoff vs Case)

**User moment:** After a review, founder can Complete experiment on Run, Add recommended tasks on Reviews, or follow Case Overview’s next action. Three answers to the same job; none guarantee the others stay in sync.

**Evidence:**
- Run: `WorkflowBrief` / `#next-action` (`run-sheet.tsx`).
- Reviews: `PostRoastHandoff` (`judges-view.tsx`, `post-roast-handoff.tsx`).
- Case: `NextStepHero` + `derivePrimaryAction` (`workspace-overview.tsx`, `derive-primary-action.ts`).
- Ideas rows: `WorkspaceNextActionLink` deep-links back to Run `#next-action` (`workspace-next-action.ts`).

UX simplification already reduced button equality on Run; the **content** of the next step still lives in multiple homes. That still blocks the founder job.

**Why it matters:** Uncertainty about which surface is authoritative kills weekly return. Case should own unfinished validation work; Run should only route into that work (or optional appeal).

**Done looks like:** One resolver: Case Validation is the source of truth for open experiments/evidence asks. Run primary CTA deep-links to that item. Handoff auto-applies (or one button) then navigates to Case — no parallel “do the work here” on Run via fake experiment.

---

### P1 — AI layer still optimizes for roast, not falsification advice

**User moment:** Founder finishes a review. The decision card and compact judge columns already push toward priority + proof, but expanding “Full read” (or reading raw model behavior) still feels like five people dunking in character. Proof asks sometimes overlap or stay generic despite lens isolation. The founder remembers the burn, not the experiment.

**Evidence:**
- Schema: primary prose field is still `roast` with description “sharp plain-prose critique” (`src/judges/schemas.py`); `recommended_fix` / `evidence_to_change_verdict` are optional-shaped secondaries in practice.
- Prompts: every judge template centers “Output format rules for the roast field” and performance tone — VC “ruthless,” customer “impatient,” engineer “skeptical design review” (`src/prompts/*_judge_prompt.jinja2`). `judge_user_prompt.jinja2` still requires `roast` before emphasizing fix/proof.
- Lens isolation (`judge_lens_isolation.jinja2`) is the right idea — proof bars per role — but it rides behind roast-first instructions, so models spend budget on voice.
- UI already corrected hierarchy: compact `JudgeColumn` leads with `key_concern` + “Proof needed”; roast + fix live under `<details>` (`judge-column.tsx`). Product glossary bans roast as the action noun (`run-page-copy.ts`) while pipeline tags/phases/API still say `phase:roast`.
- Synthesis already knows the better job: `recommended_experiment` with audience, hypothesis, questions, effort (`moderator_node_prompt.jinja2`, `judges/synthesis.py`) — but that object often dies in handoff/appeal rather than becoming Case work.
- Quality guards exist (`assessVerdictOutputQuality`, degenerate panel/fixes, meta-summary bans) yet they police sameness more than “is this the highest-value proof step for this week?”

**Why it matters:** Closing the Case loop with weak or theatrical asks just writes better-looking busywork into Validation. The AI layer’s comparative advantage is **specific, lens-true, falsifiable next proof** — not another roast product. Wit can stay; it must not own the objective.

**Done looks like:**
- Prompts hire judges as **reviewers who must change their mind on evidence**: concern → fix → proof bar → (optional) brief rationale. Rename or re-describe `roast` → `rationale` / `critique` in schema + prompts when cheap; until then, demote it in prompt order and length so models write proof/fix first.
- Tone: “blunt and specific” over “ruthless entertainment.” Ban dunking that doesn’t name a testable claim.
- Panel UI: keep compact hierarchy; promote `recommended_fix` beside proof ask (today fix is buried with roast). Synthesis experiment is the page hero after the decision — already partly true via `VerdictCard`.
- Do **not** require a sixth judge, a new chat coach, or a debate-graph rewrite to get this value.

---

### P1 — Handoff and checklist can manufacture false progress

**User moment:** Founder clicks “Add recommended tasks.” Evidence asks become `founder_note` rows; checklist / confidence may tick up; readiness can still be `speculative` and re-run may still block — or stages complete without real interviews/payments.

**Evidence:**
- `post-roast-handoff.tsx`: `evidence_target` → `createEvidence(..., type: "founder_note")`.
- `src/validation/readiness.py`: human evidence = interview_quote / loi / payment / usage / experiment_metric — **not** founder_note.
- `src/validation/checklist.py`: problem_evidence completes on interview **or** interview_quote/founder_note; solution_evidence can complete from a completed experiment with decision continue/retest regardless of result quality; competition_moat completes if worksheet `competitors` list exists.
- `src/validation/ingest.py`: handoff built from **initial** roast panel, not post-revote effective panel.
- Placeholders: `fillDeferredPlaceholders()` (`worksheet-schema.ts`) writes `"Not captured yet."` so structure checks pass while judges still see stubs (`compose.py`).

**Why it matters:** Trust collapses when the product congratulates busywork. Readiness teaching fails if the board looks “done” while the gate still says speculative — or the reverse. Weak AI asks amplify this when they become Case rows.

**Done looks like:** Handoff creates planned experiments / evidence **targets** (not logged proof). Checklist/confidence only advance on typed human outcomes with thresholds. Handoff uses effective (post-revote / post-appeal) panel.

---

### P1 — Pitch save and Case overview don’t push the loop forward

**User moment:** Founder saves a new worksheet version after revise-from-evidence; stays on Pitch with a toast. Or lands on Overview where progress chips are display-only and Validation is a second page sharing the “Case” tab with no sub-nav.

**Evidence:**
- `worksheet-editor.tsx`: save success = toast + invalidate queries; no CTA to Reviews / Validation.
- `ValidationProgressSection` on overview: progress only (confirmed in UX plan as intended for chrome — still a continuity gap if Validation is hard to discover).
- Wizard lands on `/validation?log_interview=1` (good), but later iterations often die on Pitch.

**Why it matters:** Explicit iteration exists in storage; founders don’t get a continuous “you changed the case → start re-review when ready” handrail.

**Done looks like:** After material worksheet save (or experiment decision revise/pivot), one primary CTA: “Continue on Case” or “Start review” based on readiness — reuse `derivePrimaryAction`, don’t add a new home.

---

### P2 — Debate / re-vote underused relative to Case loop (keep; don’t grow)

**User moment:** Founder expands debate for theater; re-vote deltas exist on judge cards; appeal coaching exists — but none of that feeds the weekly experiment.

**Evidence:** Capabilities shipped (`debate-consequence-block.tsx`, revote SSE, `appeal/coaching.py`). Product contract already sidelined debate (`idea-validation-workspace-research.md` §Debate And Re-Vote Sidelining). Underused relative to loop: proof asks and recommended experiment should seed Case, not stay collapsed chrome.

**Done looks like:** Keep debate collapsed; surface one proof ask + one experiment on Case from effective panel. Prompt work should improve **initial** and **re-vote** structured fields, not lengthen transcripts. No new debate UI.

---

### P2 — Assumptions are mostly read-only in UI

**User moment:** Empty assumption board says “No assumptions yet” with no Add; creation is via seed/handoff/extract only.

**Evidence:** `assumption-board.tsx` status moves only; no create CTA in `validation-view.tsx`.

**Done looks like:** Optional lightweight “Add assumption” — only if handoff/seed paths remain insufficient after P0. Prefer auto-seed from worksheet `top_risky_assumption` (already on create) over a new entity surface.

## Explicit non-goals / out of scope for this plan

- Do **not** re-litigate UX polish already marked done or “don’t re-litigate” in `docs/ux-simplification-plan.md`, `docs/product-realignment-plan.md`, `docs/product-realignment-followup-plan.md`: token/shell polish, collapsed run metrics/transcript, Settings for launch knobs, More actions menus, dialog footers, landing imagery, History/Settings demotion from peer nav, Path A Notion shell.
- No new brand system, auth, billing, CRM, cloud sync, multi-tenant, or Streamlit workspace parity.
- No rewrite of LangGraph debate graph, judge **count**, or core 1–10 scoring bands — unless Phase 4 dogfood proves a specific lens is dead weight (cut before add).
- No standalone score charts, founder-facing cost dashboards, or social sharing.
- No new “coach chatbot” surface; reuse Case + Run CTAs and existing judge fields.
- No semantic auto-merge of ideas into versions.
- Chrome-only IA renames (Case/Pitch/Reviews labels) only if required to close a loop break — prefer behavior over rename.
- **In scope for AI quality (not a non-goal):** prompt rewrites, Verdict field rename/reweight (`roast` → rationale/critique), panel field hierarchy, synthesis/experiment grounding, stronger evidence-ask specificity. That is content value, not chrome.

## Phased work plan

### Phase 0 — Clarify the loop + AI job (no new features if possible)

**Status:** Done — see `docs/loop-contract.md`.

**Goal:** One written contract for “what next?” and what the panel is hired to do.

**Changes:**
- Document in-product / eng note: **Case Validation owns unfinished proof work; Run routes into it; Judges launch + past runs; appeal is optional re-score.** → `docs/loop-contract.md`
- AI contract: **Judges produce concern → fix → proof bar; synthesis produces one weekly experiment; roast/critique is optional color, not the deliverable.** Align eng naming toward “review” (keep API compatibility aliases as needed).
- Align primary button copy on Run with that contract: ITERATE + workspace → **Continue on Case** (`/validation`); appeal demoted to More → “Present evidence to judges.”
- Judges handoff copy: **Add to Case, then work there** — only story (`PostRoastHandoff`).
- Ephemeral `deriveExperiment` marked transitional / incorrect for the founder loop (`ponytail:` comment + loop contract).

**Acceptance:**
- Team can state the loop in one sentence matching the Verdict section.
- Team can state the AI job in one sentence: falsification advice that seeds Case, not roast entertainment.
- Moderated user: after a completed run, points to **one** place they would do next week’s work (Case).

**Out of scope:** New routes, schema migrations, or IA tab merge.

---

### Phase 1 — Close the biggest value gap

**Status:** Done — Continue on Case calls `ensureCaseExperiment` (create-or-focus by title), navigates to `/validation?experiment=`, Validation scrolls/highlights the row. Appeal remains More-only.

**Goal:** Post-review primary path creates real Case work and returns there; appeal demoted.

**Changes:**
1. On run complete (or first handoff view), ensure the highest-priority item from synthesis / proof asks becomes a **workspace Experiment** (or focuses an existing open one) with hypothesis + pass/fail threshold — reuse `createExperiment` / handoff ingest (`src/validation/ingest.py`, `PostRoastHandoff`, Validation `ExperimentDialog`). Prefer auto-create once over parallel UIs. Prefer `recommended_experiment` from synthesis over ad-hoc roast quotes.
2. Deep-link / focus that experiment on Case Validation (Phase 0 already routes ITERATE → `/validation` + appeal-in-More; Phase 1 adds persist + focus, not a second CTA redesign).
3. When founder completes a Case experiment, keep existing revise prompt; do **not** auto-appeal.
4. Optional: after experiment complete, offer “Ask judges to reconsider” only if they pasted outcome text — still secondary.

**Acceptance:**
- Completing the Run primary CTA lands on Case with a persisted experiment (DB row in `workspaces.db`).
- Appeal is reachable but not required to “complete an experiment.”
- Founder can name the experiment without re-reading synthesis prose.

**Out of scope:** Run lineage, readiness rule changes, debate UI, full prompt rewrite (starts in Phase 4; tiny prompt order tweaks allowed if they unblock handoff quality).

---

### Phase 2 — Make iteration real

**Status:** Done — Judges launch passes `parent_run_id` from latest completed run; run page surfaces compact “Since last review” progress; worksheet version bump shows `derivePrimaryAction` CTA; parent-linked runs inject prior concerns + Case evidence into judge memory.

**Goal:** v1 → evidence/revise → v2 review shows visible deltas.

**Changes:**
1. `JudgesView.launchMutation`: pass `parent_run_id` = latest **completed** run for the workspace when launching a subsequent review (reuse `listWorkspaceRuns`).
2. Keep readiness `rerun_delta` as the honesty gate (evidence or worksheet change).
3. On completed run with parent: surface one compact progress block (reuse `VersionComparison` / `LatestImprovement` / worksheet diff) — evidence added count + panel score delta + top concern change. Prefer collapsing three widgets into one founder-facing story rather than adding a fourth.
4. After material worksheet save (`willBumpVersion`), show primary CTA from `derivePrimaryAction` (Continue validation / Start review).
5. On parent-linked runs, user prompt should call out prior criticism + new evidence (`judge_user_prompt.jinja2` memory path already sketches this — wire Case delta / prior key concerns when available).

**Acceptance:**
- Second completed review in a workspace has `version >= 2` and `parent_run_id` set.
- Founder answers “what changed since last review?” from the run page without opening transcript.
- ≥50% of re-reviews in dogfood are parent-linked.

**Out of scope:** Full text pitch diff; branching forks.

---

### Phase 3 — Tighten trust & consequence

**Status:** Done — handoff proof asks → planned experiments; checklist ignores founder_note / bare completed experiments / worksheet-only competitors; handoff uses effective panel; speculative Overview warns about missing human evidence.

**Goal:** Status chips and readiness teach falsifiability; handoff stops looking like proof.

**Changes:**
1. Handoff `evidence_target` → planned experiment or labeled “proof target” note that does **not** complete checklist stages; stop using `founder_note` as stand-in for judge asks (`post-roast-handoff.tsx` + checklist rules).
2. Checklist: require experiment `pass_fail_threshold` + non-empty `result` before `solution_evidence` completes from experiments; don’t complete `competition_moat` from worksheet competitors alone when no research/interview signal exists (or label it “mapped claim” vs completed stage — prefer stricter complete rules).
3. Build handoff from **effective** panel (post-revote / post-appeal when present), matching what the UI shows (`run_manager._effective_panel_for_run` / ingest).
4. Gate first-run `speculative` messaging: keep override, but Case next-action copy must say judges will treat missing human evidence as risk (readiness briefing already can; Overview should echo it when level is speculative).

**Acceptance:**
- Adding handoff tasks alone does not move readiness to `ready` or complete problem_evidence.
- Completing an experiment without result/threshold does not complete solution_evidence.
- Handoff items match the scores the founder just saw after re-vote.

**Out of scope:** New confidence ML; new judge personas.

---

### Phase 4 — Judge panel & prompt value (first-class, after loop spine)

**Status:** Done — prompts/schema reweight concern→fix→proof; compact UI promotes fix; synthesis soft-flags threshold/grounding gaps. Wire key stays `roast` (critique alias accepted).

**Goal:** Rehire the AI layer as a falsification advisor. Do this **after** Phases 1–3 so better asks land in Case and get measured — but treat it as planned work, not optional polish.

**Changes (smallest diffs first):**
1. **Prompt reweight (all five judge templates + user prompt + revote/appeal):** Lead with key_concern, recommended_fix, evidence_to_change_verdict, evidence_quality. Critique/rationale last and shorter (1–2 sentences). Replace “ruthless / roast / dunk” framing with “blunt, specific, evidence-gated.” Keep lens isolation bars; strengthen “forbidden generic fillers.”
2. **Schema:** Rename `roast` → `critique` or `rationale` when migration cost is low (alias in parsers/SSE); update Field descriptions so structured output steers the model. Keep length caps tight on critique; do not raise them.
3. **Panel UI:** In compact columns, show recommended_fix next to proof ask (not only under Full read). Keep roast/critique collapsed. No new cards.
4. **Synthesis:** Require `recommended_experiment.pass` style threshold language in hypothesis or questions when missing; ground experiment in `highest_priority`, not panel politics. Soft-reject meta / duplicate evidence asks (extend existing guardrails / `assess_appeal_coaching` patterns).
5. **Only if metrics still fail:** map proof asks → assumption ids; cut a dead-weight lens rather than adding judges; consider skipping debate when initial panel already converges (save cost, reduce theater).

**Acceptance:**
- Moderated test: ≥7/10 founders state the next experiment from the decision card alone; roast/critique recall is optional.
- Lens eval / dogfood: evidence asks pass uniqueness checks more often; degenerate identical fixes drop.
- Spot-check: critique without a testable claim is rare; PASS verdicts still name strengthening proof.

**Out of scope:** New personas, chat redesign, orchestration stack rewrite, making debate louder.

## Sequencing notes

```text
Phase 0 (loop + AI job contract)
  → Phase 1 (Case as experiment home; seed from synthesis experiment)
  → Phase 2 (parent_run_id + visible deltas + prior-criticism context)
  → Phase 3 (trust rules / handoff honesty)
  → Phase 4 (prompt/schema/panel rehire: advisor > roast)
```

- **Cut / demote first:** appeal-as-default experiment completion; per-item handoff workbench feel; any new Run-only experiment UI; roast-first prompt ordering; buried fixes.
- **Reuse first:** `createExperiment`, `ExperimentsList` complete flow, `derivePrimaryAction`, `VersionComparison`, `build_run_handoff`, readiness `rerun_delta`, `judge_lens_isolation`, synthesis `recommended_experiment`, compact `JudgeColumn`.
- **Dependency:** Phase 4 prompts without Phase 1 dump better text into a dead end. Phase 1 without Phase 4 can still write vague experiments into Case — acceptable temporarily; tighten in 4.
- **Forced choice:** Prefer Phase 1 before Phase 4. Prefer Phase 4 before any new AI surface.
- **Measure before growing the panel:** if founders complete Case experiments and re-run with deltas, improve prompts; do not add judges.

## Success metrics

Behavioral, founder-facing (local dogfood / moderated sessions; no accounts required):

| Metric | Signal |
| --- | --- |
| Case experiment created from review | % of completed ITERATE runs that produce a workspace Experiment within same session |
| Evidence → revise → re-run | % of workspaces with human evidence (non-founder_note) then worksheet version bump then second completed run within 7 days |
| Parent-linked re-reviews | % of 2nd+ completed runs with `parent_run_id` set |
| Unaided next experiment | In moderated test, ≥7/10 founders state the next experiment in &lt;30s without re-reading transcript or Full read |
| False progress | Handoff-only sessions do not increase readiness to `ready`; checklist solution_evidence requires threshold+result |
| Appeal as optional | Appeal submit rate falls as share of “experiment complete” actions; Case experiment complete rate rises |
| Visible progress | On parent-linked runs, founder correctly reports score or concern direction vs prior without opening debate |
| Advisor > roast | Founders cite proof ask / experiment as the takeaway more often than a dunk line; identical cross-lens fixes/asks decline in dogfood |

---

## Answers to the review questions

1. **Highest-value job this week:** Choose and execute one falsifiable proof step on the Case ledger, then see whether a re-review got stronger — with the AI layer advising that step, not performing a roast show.
2. **Where the flow breaks that job:** Run’s appeal-backed pseudo-experiment; missing `parent_run_id`; multi-home next actions (Run / Judges handoff / Case); prompts still optimizing for roast while UI already wants proof.
3. **What we still don’t deliver (content):** A continuous evidence→revise→re-run narrative with trusted progress, plus advisor-grade proof asks/experiments — not more chrome.
4. **Iterative enough?** Storage and schemas mostly yes; the default website path is still mostly one-shot review + optional Case homework.
5. **Underused vs overbuilt:** Underused — Case experiments/evidence, handoff→Case, worksheet versions, judge proof asks, structured synthesis experiment, compact panel hierarchy. Overbuilt relative to loop — appeal-as-experiment, parallel next-action surfaces, debate transcript volume, roast-primary prompt/schema.
6. **Cut / merge / reorder before new builds:** Demote appeal behind Case experiment completion; merge next-action into Case; auto-chain runs; fix handoff evidence typing; reweight prompts (proof/fix before critique); reorder so validation work happens before re-review by default after ITERATE.
7. **Only 3 changes (if forced):** (1) ITERATE primary → persisted Case experiment + navigate there; (2) auto `parent_run_id` + show deltas; (3) honest handoff/checklist so notes ≠ proof. **Immediate fourth when AI value is in scope:** rehire prompts/schema so concern→fix→proof (and synthesis experiment) outrank roast.
