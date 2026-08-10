# Gavel loop + AI job contract

One-sentence loop: **after a review, do one falsifiable proof step on Case, revise the pitch, re-run, and see whether the idea got stronger.**

One-sentence AI job: **falsification advice that seeds Case — not roast entertainment.**

## Surface ownership (“what next?”)

| Surface | Owns | Does not own |
| --- | --- | --- |
| **Case Validation** | Unfinished proof work: experiments, evidence, assumptions | Live judge theater, appeal re-score |
| **Run** | Decision + routing into Case (revise pitch secondary) | A parallel experiment workbench |
| **Reviews (Judges)** | Launch reviews + past runs; optional handoff *into* Case | Doing the weekly experiment |
| **Appeal** | Optional: ask judges to re-score after real-world proof | Completing an experiment |

Authoritative unfinished work lives on Case. Run and Judges route there; they do not host a second copy of the work.

## AI deliverables

Judges produce, in priority order:

1. **key concern**
2. **recommended fix**
3. **proof bar** (`evidence_to_change_verdict`)
4. brief rationale / critique (optional color — never the product)

Synthesis produces **one weekly experiment** (audience, hypothesis with pass/fail threshold language, questions, effort), grounded in `highest_priority`. That object is the seed for Case work, not appeal theater.

Eng naming prefers **review** over **roast** in founder-facing copy. Schema wire key stays `roast` (accepts `critique` / `rationale` aliases); prompts and field order hire concern → fix → proof first.

## Transitional debt (do not extend)

- `deriveExperiment()` still builds a **browser-only** display entity for Run (Problems & experiment + appeal targeting). **Continue on Case** persists via `ensureCaseExperiment` → workspace Experiment + `?experiment=` focus. Do not add new Run-only experiment workbench UI on top of `deriveExperiment`.
- Appeal-as-default “complete experiment” stays demoted: primary ITERATE path → Case Validation (with persisted experiment); “Present evidence to judges” stays secondary.

## Iteration (Phase 2)

- Reviews launch with `parent_run_id` = latest completed run in the workspace.
- Completed parent-linked runs show a compact **Since last review** block (score delta + concern/proof-ask summary); full comparison stays collapsed.
- Parent-linked judge prompts receive prior key concerns + Case evidence delta via memory context.

## Trust (Phase 3)

- Handoff proof asks become **planned Case experiments** (not `founder_note` “proof”).
- Checklist: `founder_note` does not complete problem_evidence; experiments need pass/fail + result for solution_evidence; worksheet competitors alone do not complete competition_moat.
- Confidence chips ignore `founder_note` (same honesty as readiness/checklist).
- Handoff is built from the **effective** panel (post-revote / post-appeal).
- Speculative Case Overview copy warns that judges treat missing human evidence as risk.
- Completing a Case experiment requires a non-empty result in the UI.

## Advisor prompts (Phase 4)

- Judge templates + user/revote/appeal lead with concern → fix → proof; critique last and short.
- Compact panel shows recommended fix beside proof ask; critique stays under Full read.
- Synthesis soft-flags experiments missing threshold language, generic asks, or ungrounded from `highest_priority` — mirrored on web `assessVerdictOutputQuality` and Python `assess_verdict_output_quality`.
- Wire key stays `roast` (accepts `critique` / `rationale`); markdown parser treats Critique/Rationale as field boundaries.

## Related

- Full gap analysis: `docs/product-value-loop-review.md`
- Phase plan: Phase 0–3 done → Phase 4 (prompt/schema rehire) done; item 5 (cut lens / skip debate) only if dogfood metrics fail.
