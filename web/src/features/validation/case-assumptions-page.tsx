"use client";

import { AssumptionBoard } from "./assumption-board";
import { useCase } from "./case-shell";

export function CaseAssumptionsPage() {
  const { data, mutations, openAddEvidence } = useCase();
  return (
    <AssumptionBoard
      assumptions={data.assumptions}
      mutations={mutations}
      onAddPrompt={openAddEvidence}
      fullWidth
    />
  );
}
