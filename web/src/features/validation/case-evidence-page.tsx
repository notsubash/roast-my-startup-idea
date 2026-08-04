"use client";

import { useCase } from "./case-shell";
import { EvidenceLog } from "./evidence-log";

export function CaseEvidencePage() {
  const {
    data,
    workspaceId,
    focusEvidenceId,
    focusAssumptionId,
    focusInterviewId,
    focusExperimentId,
  } = useCase();
  return (
    <EvidenceLog
      evidence={data.evidence}
      assumptions={data.assumptions}
      interviews={data.interviews}
      experiments={data.experiments}
      workspaceId={workspaceId}
      showHeading={false}
      focusEvidenceId={focusEvidenceId}
      filterAssumptionId={focusAssumptionId}
      filterInterviewId={focusInterviewId}
      filterExperimentId={focusExperimentId}
    />
  );
}
