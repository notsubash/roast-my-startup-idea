"use client";

import { useCase } from "./case-shell";
import { ExperimentsList } from "./experiments-list";

export function CaseExperimentsPage() {
  const {
    workspaceId,
    data,
    mutations,
    completingExperimentId,
    experimentResult,
    experimentDecision,
    revisePromptExperimentId,
    focusExperimentId,
    setCompletingExperimentId,
    setExperimentResult,
    setExperimentDecision,
    setRevisePromptExperimentId,
    onExperimentCompleted,
  } = useCase();

  return (
    <ExperimentsList
      workspaceId={workspaceId}
      experiments={data.experiments}
      mutations={mutations}
      completingExperimentId={completingExperimentId}
      experimentResult={experimentResult}
      experimentDecision={experimentDecision}
      revisePromptExperimentId={revisePromptExperimentId}
      focusExperimentId={focusExperimentId}
      onStartComplete={setCompletingExperimentId}
      onCancelComplete={() => setCompletingExperimentId(null)}
      onResultChange={setExperimentResult}
      onDecisionChange={setExperimentDecision}
      onDismissRevisePrompt={() => setRevisePromptExperimentId(null)}
      onExperimentCompleted={onExperimentCompleted}
      showHeading={false}
    />
  );
}
