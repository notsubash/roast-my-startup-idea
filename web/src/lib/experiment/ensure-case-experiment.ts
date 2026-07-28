/**
 * Persist synthesis' weekly experiment as a Case Experiment (Phase 1 loop).
 * Reuses createExperiment / listExperiments; focuses open match by title.
 */
import {
  createExperiment,
  listExperiments,
  updateExperiment,
  type Experiment as CaseExperiment,
} from "../api/workspaces.ts";
import {
  findOpenExperimentByTitle,
  methodFromQuestions,
  padHypothesis,
  passFailThresholdFromSeed,
  type CaseExperimentSeed,
} from "./case-experiment-seed.ts";

export type { CaseExperimentSeed } from "./case-experiment-seed.ts";
export {
  findOpenExperimentByTitle,
  methodFromQuestions,
  normalizeExperimentTitle,
  passFailThresholdFromSeed,
  seedFromRunExperiment,
} from "./case-experiment-seed.ts";

/**
 * Create-or-focus one Case experiment from a synthesis / derived seed.
 * Idempotent per open title match so double-clicks / History re-entry don't spam rows.
 * Backfills pass/fail (and method/target) when an older open row is missing them.
 */
export async function ensureCaseExperiment(
  workspaceId: string,
  seed: CaseExperimentSeed,
): Promise<{ experiment: CaseExperiment; created: boolean }> {
  const title = seed.title.trim().slice(0, 200);
  if (!title) {
    throw new Error("Experiment title is required");
  }

  const existing = await listExperiments(workspaceId);
  const open = findOpenExperimentByTitle(existing, title);
  if (open) {
    const match = open as CaseExperiment;
    const needsThreshold = !match.pass_fail_threshold?.trim();
    const needsMethod = !match.method?.trim() && Boolean(seed.questions?.length);
    const needsTarget = !match.target?.trim() && Boolean(seed.audience?.trim());
    if (needsThreshold || needsMethod || needsTarget) {
      const patched = await updateExperiment(workspaceId, match.id, {
        pass_fail_threshold: needsThreshold
          ? passFailThresholdFromSeed(seed)
          : match.pass_fail_threshold,
        method: needsMethod ? methodFromQuestions(seed.questions) : match.method,
        target: needsTarget ? seed.audience!.trim().slice(0, 1000) : match.target,
      });
      return { experiment: patched, created: false };
    }
    return { experiment: match, created: false };
  }

  const experiment = await createExperiment(workspaceId, {
    title,
    hypothesis: padHypothesis(seed.hypothesis),
    status: "planned",
    assumption_id: null,
    method: methodFromQuestions(seed.questions),
    target: seed.audience?.trim().slice(0, 1000) || null,
    pass_fail_threshold: passFailThresholdFromSeed(seed),
    start_date: null,
    due_date: null,
  });
  return { experiment, created: true };
}
