"use client";

import { useEffect, useRef, useState } from "react";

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
    focusAssumptionId,
    setCompletingExperimentId,
    setExperimentResult,
    setExperimentDecision,
    setRevisePromptExperimentId,
    onExperimentCompleted,
  } = useCase();

  const [seeding, setSeeding] = useState(false);
  const [seedFailed, setSeedFailed] = useState(false);
  const seedAttempted = useRef(false);

  const runSeed = () => {
    if (seeding) return;
    setSeeding(true);
    setSeedFailed(false);
    mutations.suggestExperimentMutation.mutate(undefined, {
      onSuccess: (res) => {
        mutations.saveExperimentMutation.mutate(
          { ...res.experiment, aiAssisted: true },
          {
            onSuccess: () => {
              try {
                sessionStorage.setItem(`gavel:exp-seeded:${workspaceId}`, "1");
              } catch {
                /* private mode */
              }
            },
            onSettled: () => setSeeding(false),
            onError: () => setSeedFailed(true),
          },
        );
      },
      onError: () => {
        setSeeding(false);
        setSeedFailed(true);
      },
    });
  };

  useEffect(() => {
    if (seedAttempted.current) return;
    if (data.experiments.length > 0) return;
    const testable = data.assumptions.some(
      (a) => a.status === "untested" || a.status === "testing",
    );
    if (!testable) return;
    // ponytail: one-shot when list empty, not a continuous recommender.
    try {
      if (sessionStorage.getItem(`gavel:exp-seeded:${workspaceId}`) === "1") {
        seedAttempted.current = true;
        return;
      }
    } catch {
      /* private mode — still gate with seedAttempted */
    }
    seedAttempted.current = true;
    // Async so setState is not synchronous inside the effect (set-state-in-effect).
    void Promise.resolve().then(() => runSeed());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed once on mount when empty
  }, [workspaceId, data.experiments.length, data.assumptions]);

  const experiments = focusAssumptionId
    ? data.experiments.filter((e) => e.assumption_id === focusAssumptionId)
    : data.experiments;

  return (
    <ExperimentsList
      workspaceId={workspaceId}
      experiments={experiments}
      assumptions={data.assumptions}
      mutations={mutations}
      completingExperimentId={completingExperimentId}
      experimentResult={experimentResult}
      experimentDecision={experimentDecision}
      revisePromptExperimentId={revisePromptExperimentId}
      focusExperimentId={focusExperimentId}
      seeding={seeding}
      seedFailed={seedFailed}
      onSuggest={runSeed}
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
