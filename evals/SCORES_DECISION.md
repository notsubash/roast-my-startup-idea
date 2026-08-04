# Hidden scores: keep for internal eval

**Decision (2026-07-31): retain numeric scores for internal eval and schema compatibility; keep them demoted from founder progress surfaces; stop injecting averages into memory prompts.**

## Evidence used

- Appeal discrimination (`evals/scorers/appeal.py`) still uses score deltas to detect weak vs strong evidence movement. Qualitative invariants alone do not cover that regression class.
- Reliability score↔verdict band checks (`evals/scorers/reliability.py`) catch schema/prompt drift that proof-bar and lens scorers miss.
- Trust scorers (proof specificity, citation hygiene, counterfactual) do not yet have enough human labels to replace score gates in CI.

## What this means

| Surface | Action |
|---------|--------|
| `Verdict.score` schema | Keep |
| Golden `expected_panel_avg_range` | Keep for eval expectations |
| Memory prior-idea summaries | **Remove avg score injection** (done in `src/memory/context.py`) |
| Founder-facing history / primary UI | Stay demoted; do not re-elevate |
| Product copy | Prefer panel agreement / evidence state over “confidence %” |

## Removal path (if later data says so)

1. Confirm trust scorers + human labels catch regressions that score gates catch today.
2. Drop `expected_panel_avg_range` gates and appeal score-delta gates behind a versioned eval schema bump.
3. Migrate `Verdict.score` to optional / internal-only with a compatible default for old runs.
4. Do **not** delete scores from stored runs without a migration that preserves appeal/history reads.

## Open follow-up

Re-run `python -m evals.compare_debate` on a labeled set after ~20 human decision-quality labels; revisit this decision if score gates add no unique catch over trust invariants for two consecutive monthly audits.
