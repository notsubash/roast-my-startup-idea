# Evaluation Guide

How to run evals for **Gavel**, what each tier does, and when to use it.

## Overview

| Tier | When | Cost | What it checks |
|------|------|------|----------------|
| **0 — CI** | Every PR | $0 | Orchestration, schema, structural baselines |
| **1 — Local run** | Before prompt/model changes | $0 (Ollama) | Pipeline completes; all judges + debate + appeals run |
| **2 — DeepSeek audit** | Monthly | ~$0.50–2 | Quality via **one LLM-as-judge call per idea** |

Quality judgement uses DeepSeek with prompts in [`src/prompts/eval_grader_*.jinja2`](../src/prompts/) — not keyword heuristics.

---

## Prerequisites

- Python deps: `pip install -r requirements.txt`
- **Tier 1:** Ollama running with your `LOCAL_MODEL` (default `qwen3.5:9b`)
- **Tier 2:** `DEEPSEEK_API_KEY` in `.env` or GitHub secrets

---

## Tier 0 — CI (automatic)

Runs on every push/PR:

```bash
python -m unittest discover -s tests
```

Includes `tests/test_eval_regression.py` — validates golden dataset and structural baselines in `evals/dataset/baselines/latest/`.

---

## Tier 1 — Golden set (local or DeepSeek)

**Run when:** you change prompts, models, or pipeline code.

**What it does:** runs the real production pipeline on ideas from `evals/dataset/golden_ideas.jsonl` and checks structural reliability (all judges returned, debate completed, schema valid). Does **not** judge roast quality.

Choose the pipeline LLM with `--runtime`:

| Runtime | When to use | Requirements |
|---------|-------------|--------------|
| `local` | Default; $0 smoke/regression on Ollama | Ollama + `LOCAL_MODEL` |
| `deepseek` | Faster baseline refresh; same pipeline via API | `DEEPSEEK_API_KEY` in `.env` |

```bash
# Quick smoke — 3 ideas (~30–90 min local; ~5–15 min DeepSeek)
python -m evals.run_eval --runtime local
python -m evals.run_eval --runtime deepseek

# Full golden set — all ideas + appeals
python -m evals.run_eval --runtime local --full
python -m evals.run_eval --runtime deepseek --full

# Refresh the 3 committed baselines (pick runtime)
python -m evals.run_eval --runtime local --ideas smartpatch,metrics_strong,compliance_copilot --write-baselines
python -m evals.run_eval --runtime deepseek --ideas smartpatch,metrics_strong,compliance_copilot --write-baselines

# Same via write_baselines helper
python -m evals.dataset.write_baselines --runtime synthetic   # fast CI fixtures (default)
python -m evals.dataset.write_baselines --runtime deepseek    # live pipeline → baselines/latest/

# Faster smoke: skip appeals and reduce debate rounds
python -m evals.run_eval --runtime local --no-appeals --debate-rounds 2
python -m evals.run_eval --runtime deepseek --no-appeals --debate-rounds 2

# Specific ideas only
python -m evals.run_eval --runtime local --ideas smartpatch,compliance_copilot

# Skip appeals (faster)
python -m evals.run_eval --runtime local --full --no-appeals
```

### Logging

Evals log progress to stderr by default:

```bash
# Verbose debate speaker output
python -m evals.run_eval --runtime local --log-level DEBUG

# Or via environment
LOG_LEVEL=DEBUG python -m evals.run_eval --runtime local
LOG_FILE=evals/results/eval.log python -m evals.run_eval --runtime local --full
```

You'll see per-idea phase transitions (roast → debate → appeals), judge completions, and elapsed time so a long run doesn't look stuck.

Reports: `evals/results/local/<timestamp>.json` and `.md` (gitignored).

**Pass criteria:** `pass_rate` = 1.0 (all ideas structurally complete). Block prompt merges if any idea fails.

Tier 1 also gates **judge lens differentiation** Each idea must pass `metrics.lens.lens_differentiation_passed` when the panel includes `evidence_to_change_verdict` on all five judges. The gate fails when:

- Normalized evidence asks collide (exact or Jaccard ≥ 0.85)
- `key_concern` text overlaps across judges
- More than 40% of evidence asks match generic filler phrases

Implementation: `evals/scorers/lens.py` (wraps `src/verification/lens.py`). Legacy baselines without evidence fields skip the gate (`lens_legacy: true`).

Naming: Tier 1 reports use `metrics.lens.lens_differentiation_passed`; runtime/SSE uses `panel_quality.lens_uniqueness_passed` (same boolean, different keys).

Aggregate reports include `lens_differentiation_pass_rate`. Per-idea markdown reports list duplicate judges and generic rates when the gate fails.

**Maintainer debug on live runs:** append `?debug=1` to any `/run/[id]` URL to surface a non-founder lens-quality badge (uses `panel_quality` from the `run_completed` SSE payload).

### Refresh committed baselines

After prompt changes that intentionally alter outputs:

```bash
# Live pipeline (choose runtime)
python -m evals.run_eval --runtime local --full --write-baselines
python -m evals.run_eval --runtime deepseek --ideas smartpatch,metrics_strong,compliance_copilot --write-baselines

# Or regenerate fast synthetic CI fixtures (no LLM):
python -m evals.dataset.write_baselines --runtime synthetic
git add evals/dataset/baselines/latest/
```

Commit baseline JSON so the monthly audit and CI have inputs to grade.

---

## Tier 2 — Monthly DeepSeek audit

**Run when:** once a month (or after refreshing baselines post-prompt-change).

**What it does:** sends each idea's full output to DeepSeek in **one structured call** — persona, debate, synthesis, and appeal quality graded together. Cost-effective vs multiple calls per phase.

```bash
# Estimate tokens/calls without spending
python -m evals.run_audit --dry-run --no-reuse-last-local --baseline-only

# Grade committed baselines (recommended default — 3 ideas, ~3 API calls)
python -m evals.run_audit --no-reuse-last-local --baseline-only

# Grade latest local run instead of baselines
python -m evals.run_audit --reuse-last-local

# Re-run pipeline on full golden set, then grade (slow + costs more)
python -m evals.run_audit --refresh-local --runtime local
python -m evals.run_audit --refresh-local --runtime deepseek
```

Reports: `evals/results/audits/<timestamp>.json` (gitignored).

**Regression signals:** compare to prior audit — any dimension drop ≥ 0.5, or a gate newly failing. See report `regressions` array.

Scheduled automatically on the **1st of each month** via `.github/workflows/eval-audit.yml` (requires `DEEPSEEK_API_KEY` secret).

---

## Decision tree

```
Changed code?
├─ Yes → Tier 0 (CI) must pass
├─ Changed prompts/models?
│   ├─ Yes → Tier 1 full local eval
│   │        └─ Pass? → refresh baselines → commit
│   └─ Monthly or post-baseline refresh → Tier 2 audit
└─ No → nothing required
```

---

## Human calibration (decision quality)

See [HUMAN_REVIEW.md](HUMAN_REVIEW.md). Label **decision quality** axes (best next decision, proof specificity, source support, evidence direction, experiment feasibility). Store labels in `evals/results/human_labels.jsonl`.

Hidden-score policy: [SCORES_DECISION.md](SCORES_DECISION.md).

Debate cost/lift: `python -m evals.compare_debate --runtime local --ideas smartpatch,metrics_strong`

Prompt provenance: runs stamp `prompt_version` as a content hash of `src/prompts/*.jinja2` (`prompt_bundle_id()`). No manual bumps.

---

## File map

```
evals/
  dataset/
    golden_ideas.jsonl       # Facets: stage, evidence_profile, business_model, adversarial
    baselines/latest/        # Committed outputs for CI + monthly audit
  compare_debate.py          # One-pass vs multi-round debate comparison
  run_eval.py                # Tier 1 CLI
  run_audit.py               # Tier 2 CLI
  scorers/trust.py           # Proof/citation/counterfactual invariants
  SCORES_DECISION.md         # Keep scores for eval; demote from memory/UI
  HUMAN_REVIEW.md            # Decision-quality human label rubric
```
