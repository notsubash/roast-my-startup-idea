"use client";

import { AssumptionBoard } from "./assumption-board";
import { useCase } from "./case-shell";

export function CaseAssumptionsPage() {
  const { data, mutations, openAddAssumption } = useCase();
  return (
    <AssumptionBoard
      assumptions={data.assumptions}
      mutations={mutations}
      onAddPrompt={openAddAssumption}
      fullWidth
      showHeading={false}
    />
  );
}
