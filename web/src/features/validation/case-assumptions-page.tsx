"use client";

import { AssumptionBoard } from "./assumption-board";
import { useCase } from "./case-shell";

export function CaseAssumptionsPage() {
  const {
    data,
    mutations,
    openAddAssumption,
    workspaceId,
    focusAssumptionId,
  } = useCase();
  return (
    <AssumptionBoard
      assumptions={data.assumptions}
      mutations={mutations}
      onAddPrompt={openAddAssumption}
      fullWidth
      showHeading={false}
      workspaceId={workspaceId}
      evidence={data.evidence}
      experiments={data.experiments}
      focusAssumptionId={focusAssumptionId}
    />
  );
}
