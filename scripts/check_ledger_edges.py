"""ponytail: one runnable check for Case ledger edges (interview_id + extract cache)."""

from __future__ import annotations

from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from api.workspace_store import WorkspaceStore
from validation.schemas import (
    AssumptionLinkProposal,
    CreateAssumptionRequest,
    CreateEvidenceRequest,
    CreateExperimentRequest,
    CreateInterviewRequest,
    IdeaWorksheet,
    UpdateExperimentRequest,
)


def _worksheet() -> IdeaWorksheet:
    return IdeaWorksheet(
        working_name="Ledger Check",
        audience="Founders validating B2B ideas weekly with little spare time.",
        problem_statement="Cannot tell which assumption to falsify first before building.",
        current_workaround="Spreadsheets and memory of the last customer call.",
        solution_statement="A Case ledger that links interviews, experiments, and evidence.",
        secret_sauce="Founder-gated AI links with durable FKs across the ledger.",
        pricing_hypothesis="unknown",
        existing_evidence="none yet",
        competitors=[],
        top_risky_assumption="Founders will log interviews if quotes stay visible after save.",
        disconfirming_evidence="Not captured yet.",
        trigger_event=None,
    )


def main() -> None:
    tmpdir = tempfile.TemporaryDirectory()
    try:
        store = WorkspaceStore(db_path=Path(tmpdir.name) / "ledger.db")
        workspace, version, _seed = store.create_workspace(_worksheet())
        wid = workspace.id
        version_id = version.id

        assumption = store.create_assumption(
            wid,
            CreateAssumptionRequest(
                statement="ICP will switch from ChatGPT+Notion for a durable case ledger.",
                type="demand",
            ),
        )

        interview = store.create_interview(
            wid,
            CreateInterviewRequest(
                person_label="Maya, design partner",
                segment="B2B founders",
                notes="She uses ChatGPT and Notion today and wants history that survives.",
                quotes=["I would switch for a durable Case ledger."],
                ai_summary="Maya would switch from ChatGPT+Notion for persistent evidence.",
                assumption_ids=[assumption.id],
            ),
        )

        evidence = store.create_evidence(
            wid,
            CreateEvidenceRequest(
                type="interview_quote",
                content="I would switch for a durable Case ledger.",
                source=interview.person_label,
                assumption_ids=[assumption.id],
                assumption_links=[
                    AssumptionLinkProposal(
                        assumption_id=assumption.id,
                        direction="supports",
                        rationale="Direct quote",
                    )
                ],
                interview_id=interview.id,
            ),
        )
        assert evidence.interview_id == interview.id, "evidence must retain interview_id"

        try:
            store.create_evidence(
                wid,
                CreateEvidenceRequest(
                    type="interview_quote",
                    content="orphan quote",
                    source="nobody",
                ),
            )
            raise AssertionError("interview_quote without interview_id should fail")
        except ValueError as exc:
            assert "interview_id" in str(exc)

        experiment = store.create_experiment(
            wid,
            CreateExperimentRequest(
                title="Competitor switching interviews",
                hypothesis="ICP names ChatGPT+Notion and cites ledger as switch reason.",
                assumption_id=assumption.id,
                pass_fail_threshold="≥5/8 name ChatGPT+Notion and cite ledger/history",
            ),
        )
        store.update_experiment(
            wid,
            experiment.id,
            UpdateExperimentRequest(
                status="completed",
                result="6/8 named ChatGPT+Notion. 5/8 cited ledger.",
                decision="continue",
            ),
        )
        metric = store.create_evidence(
            wid,
            CreateEvidenceRequest(
                type="experiment_metric",
                content="6/8 named ChatGPT+Notion. 5/8 cited ledger.",
                source=experiment.title,
                assumption_ids=[assumption.id],
                assumption_links=[
                    AssumptionLinkProposal(
                        assumption_id=assumption.id,
                        direction="supports",
                        rationale="Experiment decision: continue",
                    )
                ],
                experiment_id=experiment.id,
            ),
        )
        assert metric.experiment_id == experiment.id

        drafts = [
            assumption.model_copy(
                update={"id": "draft-1", "statement": "Fresh draft not on board yet."}
            )
        ]
        store.set_extract_assumption_cache(wid, version_id, drafts)
        cached = store.get_extract_assumption_cache(wid, version_id)
        assert cached is not None and len(cached) == 1
        assert cached[0].statement.startswith("Fresh draft")
        assert store.get_extract_assumption_cache(wid, "other-version") is None

        from validation.llm.summarize import _SummarizeResult, format_interview_summary

        formatted = format_interview_summary(
            _SummarizeResult(
                situation="Maya, B2B design partner",
                pain="No durable ledger of validation evidence",
                workaround="ChatGPT + Notion",
                signal="Would switch for a durable Case ledger",
                objections="None noted.",
            )
        )
        assert formatted.startswith("Situation:")
        assert "Pain:" in formatted and "Workaround:" in formatted
        assert "Signal:" in formatted and "Objections:" in formatted

        store.close()
        print("ledger-edges: ok")
    finally:
        tmpdir.cleanup()


if __name__ == "__main__":
    main()
