"""Compare one dissent pass (1 debate round) vs multi-round debate.

Measures unique next actions and estimated cost/latency. Does not change the
product default — writes a keep/drop recommendation into the report.

Usage (live):
  python -m evals.compare_debate --runtime local --ideas smartpatch,metrics_strong
  python -m evals.compare_debate --from-results path_a.json path_b.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]
SRC_ROOT = PROJECT_ROOT / "src"
if str(SRC_ROOT) not in sys.path:
    sys.path.insert(0, str(SRC_ROOT))
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import os

from config import get_settings
from evals import EVAL_RUNTIMES, RESULTS_LOCAL_DIR
from evals.dataset.loader import filter_ideas, load_golden_ideas
from evals.report import utc_timestamp, write_json_report
from evals.runner import run_idea_eval
from evals.scorers.trust import extract_next_actions
from evals.workload import estimate_llm_calls
from modeling import build_chat_model


def compare_action_sets(actions_a: list[str], actions_b: list[str]) -> dict[str, Any]:
    set_a, set_b = set(actions_a), set(actions_b)
    only_b = sorted(set_b - set_a)
    only_a = sorted(set_a - set_b)
    return {
        "unique_a": len(set_a),
        "unique_b": len(set_b),
        "overlap": len(set_a & set_b),
        "only_in_a": only_a,
        "only_in_b": only_b,
        "new_actions_from_b": len(only_b),
        "jaccard": round(len(set_a & set_b) / len(set_a | set_b), 3) if (set_a or set_b) else 1.0,
    }


def recommend_debate_policy(
    *,
    mean_new_actions: float,
    cost_ratio: float,
    latency_ratio: float,
) -> dict[str, Any]:
    """Keep multi-round only if it adds unique actions without exploding cost."""
    # Thresholds are conservative: multi-round must clearly earn its keep.
    earns_keep = mean_new_actions >= 1.0 and cost_ratio <= 2.5 and latency_ratio <= 2.5
    return {
        "recommendation": "keep_multi_round" if earns_keep else "prefer_one_dissent_pass",
        "rationale": (
            f"mean new unique actions={mean_new_actions:.2f}, "
            f"cost_ratio={cost_ratio:.2f}, latency_ratio={latency_ratio:.2f}. "
            + (
                "Multi-round adds actionable diversity within budget."
                if earns_keep
                else "Default stays max_debate_rounds=1 until live labels show lift."
            )
        ),
        "mean_new_actions": mean_new_actions,
        "cost_ratio": cost_ratio,
        "latency_ratio": latency_ratio,
    }


def _mean_ratio(values_a: list[float], values_b: list[float]) -> float | None:
    if not values_a or not values_b or len(values_a) != len(values_b):
        return None
    mean_a = sum(values_a) / len(values_a)
    mean_b = sum(values_b) / len(values_b)
    if mean_a <= 0:
        return None
    return mean_b / mean_a


def compare_debate_results(
    results_one_pass: list[dict[str, Any]],
    results_multi: list[dict[str, Any]],
    *,
    one_pass_rounds: int = 1,
    multi_rounds: int = 3,
) -> dict[str, Any]:
    by_id_a = {row["idea_id"]: row for row in results_one_pass}
    by_id_b = {row["idea_id"]: row for row in results_multi}
    shared = sorted(set(by_id_a) & set(by_id_b))
    per_idea: list[dict[str, Any]] = []
    new_action_counts: list[int] = []
    measured_costs_a: list[float] = []
    measured_costs_b: list[float] = []
    measured_latency_a: list[float] = []
    measured_latency_b: list[float] = []
    for idea_id in shared:
        actions_a = extract_next_actions(by_id_a[idea_id])
        actions_b = extract_next_actions(by_id_b[idea_id])
        cmp = compare_action_sets(actions_a, actions_b)
        new_action_counts.append(cmp["new_actions_from_b"])
        metrics_a = by_id_a[idea_id].get("run_metrics") or {}
        metrics_b = by_id_b[idea_id].get("run_metrics") or {}
        cost_a, cost_b = metrics_a.get("estimated_cost_usd"), metrics_b.get("estimated_cost_usd")
        lat_a, lat_b = metrics_a.get("total_seconds"), metrics_b.get("total_seconds")
        if isinstance(cost_a, (int, float)) and isinstance(cost_b, (int, float)):
            measured_costs_a.append(float(cost_a))
            measured_costs_b.append(float(cost_b))
        if isinstance(lat_a, (int, float)) and isinstance(lat_b, (int, float)):
            measured_latency_a.append(float(lat_a))
            measured_latency_b.append(float(lat_b))
        per_idea.append(
            {
                "idea_id": idea_id,
                "actions": cmp,
                "cost_a": cost_a,
                "cost_b": cost_b,
                "latency_a": lat_a,
                "latency_b": lat_b,
            }
        )

    workload_a = estimate_llm_calls(
        num_ideas=max(len(shared), 1),
        max_debate_rounds=one_pass_rounds,
        include_appeals=False,
    )
    workload_b = estimate_llm_calls(
        num_ideas=max(len(shared), 1),
        max_debate_rounds=multi_rounds,
        include_appeals=False,
    )
    workload_cost_ratio = (
        workload_b["llm_calls_per_idea"] / workload_a["llm_calls_per_idea"]
        if workload_a["llm_calls_per_idea"]
        else 1.0
    )
    workload_latency_ratio = (
        workload_b["sequential_steps_per_idea"] / workload_a["sequential_steps_per_idea"]
        if workload_a["sequential_steps_per_idea"]
        else 1.0
    )
    measured_cost_ratio = _mean_ratio(measured_costs_a, measured_costs_b)
    measured_latency_ratio = _mean_ratio(measured_latency_a, measured_latency_b)
    # Prefer measured run metrics; fall back to call-graph estimates.
    cost_ratio = (
        measured_cost_ratio if measured_cost_ratio is not None else float(workload_cost_ratio)
    )
    latency_ratio = (
        measured_latency_ratio
        if measured_latency_ratio is not None
        else float(workload_latency_ratio)
    )
    mean_new = sum(new_action_counts) / len(new_action_counts) if new_action_counts else 0.0
    decision = recommend_debate_policy(
        mean_new_actions=mean_new,
        cost_ratio=float(cost_ratio),
        latency_ratio=float(latency_ratio),
    )
    decision["cost_ratio_source"] = (
        "measured" if measured_cost_ratio is not None else "workload_estimate"
    )
    decision["latency_ratio_source"] = (
        "measured" if measured_latency_ratio is not None else "workload_estimate"
    )
    return {
        "ideas_compared": shared,
        "one_pass_rounds": one_pass_rounds,
        "multi_rounds": multi_rounds,
        "per_idea": per_idea,
        "workload_one_pass": workload_a,
        "workload_multi": workload_b,
        "decision": decision,
    }


def _run_pair(
    *,
    runtime: str,
    idea_ids: list[str] | None,
    multi_rounds: int,
) -> dict[str, Any]:
    settings = get_settings()
    model = build_chat_model(runtime, settings, os.getenv("DEEPSEEK_API_KEY"))
    ideas = filter_ideas(load_golden_ideas(), idea_ids=idea_ids, limit=None if idea_ids else 3)
    results_a: list[dict[str, Any]] = []
    results_b: list[dict[str, Any]] = []
    for idea in ideas:
        results_a.append(
            run_idea_eval(
                model,
                idea,
                max_debate_rounds=1,
                include_appeals=False,
                model_runtime=runtime,  # type: ignore[arg-type]
            )
        )
        results_b.append(
            run_idea_eval(
                model,
                idea,
                max_debate_rounds=multi_rounds,
                include_appeals=False,
                model_runtime=runtime,  # type: ignore[arg-type]
            )
        )
    return compare_debate_results(
        results_a, results_b, one_pass_rounds=1, multi_rounds=multi_rounds
    )


def _ideas_from_payload(payload: Any) -> list[dict[str, Any]]:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        ideas = payload.get("ideas")
        return ideas if isinstance(ideas, list) else []
    return []


def main() -> None:
    parser = argparse.ArgumentParser(description="One-pass vs multi-round debate comparison")
    parser.add_argument("--runtime", default="local", choices=list(EVAL_RUNTIMES))
    parser.add_argument("--ideas", default=None, help="Comma-separated idea ids")
    parser.add_argument("--multi-rounds", type=int, default=3)
    parser.add_argument(
        "--from-results",
        nargs=2,
        metavar=("ONE_PASS_JSON", "MULTI_JSON"),
        help="Compare two existing Tier 1 result JSON files (ideas[] arrays)",
    )
    args = parser.parse_args()

    if args.from_results:
        path_a, path_b = (Path(p) for p in args.from_results)
        payload_a = json.loads(path_a.read_text(encoding="utf-8"))
        payload_b = json.loads(path_b.read_text(encoding="utf-8"))
        report = compare_debate_results(
            _ideas_from_payload(payload_a),
            _ideas_from_payload(payload_b),
            one_pass_rounds=1,
            multi_rounds=args.multi_rounds,
        )
    else:
        idea_ids = [x.strip() for x in args.ideas.split(",")] if args.ideas else None
        report = _run_pair(runtime=args.runtime, idea_ids=idea_ids, multi_rounds=args.multi_rounds)

    report["timestamp"] = utc_timestamp()
    out = RESULTS_LOCAL_DIR / f"debate_compare_{report['timestamp']}.json"
    RESULTS_LOCAL_DIR.mkdir(parents=True, exist_ok=True)
    write_json_report(out, report)
    decision = report["decision"]
    print(f"Wrote {out}")
    print(f"Recommendation: {decision['recommendation']}")
    print(decision["rationale"])


if __name__ == "__main__":
    main()
