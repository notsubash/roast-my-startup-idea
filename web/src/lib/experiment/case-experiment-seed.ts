/**
 * Pure mapping for synthesis → Case experiment seed (Phase 1).
 * Keep free of API imports so node strip-types tests can load it.
 */

export type CaseExperimentSeed = {
  title: string;
  hypothesis: string;
  audience?: string;
  questions?: string[];
};

export type OpenExperimentLike = {
  id: string;
  title: string;
  status: string;
};

export function normalizeExperimentTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Invent a pass/fail bar when synthesis has none — founders need a threshold on Case. */
export function passFailThresholdFromSeed(seed: CaseExperimentSeed): string {
  const question = seed.questions?.find((q) => q.trim())?.trim();
  if (question) {
    return `Pass if the test answers: ${question}`.slice(0, 1000);
  }
  const audience = seed.audience?.trim();
  if (audience) {
    return `Pass if ${audience} confirms the hypothesis.`.slice(0, 1000);
  }
  return `Pass if the outcome supports: ${seed.hypothesis.trim()}`.slice(0, 1000);
}

export function methodFromQuestions(questions: string[] | undefined): string | null {
  if (!questions?.length) return null;
  const method = questions
    .slice(0, 5)
    .map((q, i) => `${i + 1}. ${q.trim()}`)
    .filter((line) => line.length > 3)
    .join("\n");
  return method ? method.slice(0, 1000) : null;
}

export function findOpenExperimentByTitle(
  experiments: OpenExperimentLike[],
  title: string,
): OpenExperimentLike | undefined {
  const key = normalizeExperimentTitle(title);
  if (!key) return undefined;
  return experiments.find(
    (exp) =>
      (exp.status === "planned" || exp.status === "active") &&
      normalizeExperimentTitle(exp.title) === key,
  );
}

export function padHypothesis(hypothesis: string): string {
  const trimmed = hypothesis.trim();
  if (trimmed.length >= 10) return trimmed.slice(0, 2000);
  // Schema min_length=10 — keep create from failing on short fallbacks.
  return `${trimmed} — test this week.`.slice(0, 2000);
}

export function seedFromRunExperiment(experiment: {
  title: string;
  hypothesis: string;
  audience: string;
  questions: string[];
}): CaseExperimentSeed {
  return {
    title: experiment.title,
    hypothesis: experiment.hypothesis,
    audience: experiment.audience,
    questions: experiment.questions,
  };
}
