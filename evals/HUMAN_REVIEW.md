# Human Review Rubric (decision quality)

Use this checklist to label pipeline outputs for trust calibration. Spot-check **10–15** idea outputs from `evals/dataset/baselines/latest/` or a Tier 1 run. Store labels in `evals/results/human_labels.jsonl` (one JSON object per line).

These axes replace roast/debate theater scoring for decision usefulness. Older persona/debate labels remain valid for grader calibration only when `type` is `"grader_calibration"`.

## Label format

```json
{
  "type": "decision_quality",
  "audit_timestamp": "20260731_120000",
  "idea_id": "smartpatch",
  "reviewer": "your_name",
  "scores": {
    "best_next_decision": 4,
    "proof_bar_specificity": 4,
    "source_support": 3,
    "evidence_direction": 4,
    "experiment_feasibility": 3
  },
  "notes": "Proof ask names five LOIs with price; citation URL matches research panel."
}
```

All scores are **1–5** (1=poor, 5=excellent).

| Axis | 1 | 3 | 5 |
|------|---|---|---|
| **best_next_decision** | Vague or theater | Plausible but not the highest-leverage step | Clear single next decision a founder can act on this week |
| **proof_bar_specificity** | Generic (“talk to users”) | Names an artifact without a threshold | Measurable artifact + pass/fail bar |
| **source_support** | Factual claims with no source | Mixed / weak links | Claims trace to founder evidence or named URL; unsupported flagged |
| **evidence_direction** | Misreads support vs contradict | Direction roughly right | Supports / contradicts / mixed matches the cited evidence |
| **experiment_feasibility** | Unrealistic for a solo founder this week | Doable with stretch | Fits stage, time, and budget constraints |

## Adjudication

- Two reviewers disagree by **≥2** on any axis → third reviewer decides that axis.
- High-stakes **NO-GO** or **contradicted** labels: require two agreeing reviewers before treating as ground truth.
- If human mean diverges from DeepSeek grader by **>1.0** on shared ideas, revise `src/prompts/eval_grader_*.jinja2`, not product prompts.

## Product language calibration

When labeling, also flag copy that implies calibrated certainty Gavel cannot support (e.g. “confidence 82/100” read as market truth). Note the surface in `notes`. Prefer “panel agreement” and evidence-state language.

## Pairwise (optional)

```json
{
  "type": "pairwise",
  "idea_id": "smartpatch",
  "winner": "after",
  "reason": "Proof ask gained a numeric threshold; next decision clearer."
}
```

## Grader calibration (legacy, optional)

```json
{
  "type": "grader_calibration",
  "idea_id": "smartpatch",
  "reviewer": "your_name",
  "scores": {
    "persona_consistency": 4,
    "roast_specificity": 4,
    "debate_engagement": 3,
    "synthesis_faithfulness": 4,
    "appeal_calibration": 4
  }
}
```
