/**
 * Persist synthesis' weekly experiment as a Case Experiment (Phase 1 loop).
 * Reuses createExperiment / listExperiments; focuses open match by title.
 */
import {
  createExperiment,
  listExperiments,
  updateExperiment,
  type AiProvenance,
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

type EnsureCaseExperimentOptions = {
  assumptionId?: string | null;
  passFailThreshold?: string;
  method?: string | null;
  aiProvenance?: AiProvenance;
};

/**
 * Create-or-focus one Case experiment from a synthesis / derived seed.
 * Idempotent per open title match so double-clicks / History re-entry don't spam rows.
 * Backfills pass/fail (and method/target) when an older open row is missing them.
 */
export async function ensureCaseExperiment(
  workspaceId: string,
  seed: CaseExperimentSeed,
  options?: EnsureCaseExperimentOptions,
): Promise<{ experiment: CaseExperiment; created: boolean }> {
  const title = seed.title.trim().slice(0, 500);
  if (!title) {
    throw new Error("Experiment title is required");
  }

  const existing = await listExperiments(workspaceId);
  const open = findOpenExperimentByTitle(existing, title);
  if (open) {
    const match = open as CaseExperiment;
    const threshold = options?.passFailThreshold ?? passFailThresholdFromSeed(seed);
    const method = options?.method ?? methodFromQuestions(seed.questions);
    const needsThreshold = options?.passFailThreshold
      ? match.pass_fail_threshold !== threshold
      : !match.pass_fail_threshold?.trim();
    const needsMethod = Boolean(method) && match.method !== method;
    const needsTarget = !match.target?.trim() && Boolean(seed.audience?.trim());
    const needsAssumption =
      Boolean(options?.assumptionId) && match.assumption_id !== options?.assumptionId;
    if (needsThreshold || needsMethod || needsTarget || needsAssumption) {
      const patched = await updateExperiment(workspaceId, match.id, {
        pass_fail_threshold: needsThreshold ? threshold : match.pass_fail_threshold,
        method: needsMethod ? method : match.method,
        target: needsTarget ? seed.audience!.trim().slice(0, 1000) : match.target,
        assumption_id: needsAssumption ? options!.assumptionId : match.assumption_id,
      });
      return { experiment: patched, created: false };
    }
    return { experiment: match, created: false };
  }

  const experiment = await createExperiment(workspaceId, {
    title,
    hypothesis: padHypothesis(seed.hypothesis),
    status: "planned",
    assumption_id: options?.assumptionId ?? null,
    method: options?.method ?? methodFromQuestions(seed.questions),
    target: seed.audience?.trim().slice(0, 1000) || null,
    pass_fail_threshold: options?.passFailThreshold ?? passFailThresholdFromSeed(seed),
    start_date: null,
    due_date: null,
    ai_provenance: options?.aiProvenance,
  });
  return { experiment, created: true };
}
