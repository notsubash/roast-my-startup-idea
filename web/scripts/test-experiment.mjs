import assert from "node:assert/strict";
import test from "node:test";

import {
  deriveExperiment,
  experimentIdForRun,
  formatExperimentLegacy,
  nextExperimentStatus,
  resolveExperimentStatus,
} from "../src/lib/experiment/experiment.ts";
import {
  findOpenExperimentByTitle,
  methodFromQuestions,
  normalizeExperimentTitle,
  passFailThresholdFromSeed,
  seedFromRunExperiment,
} from "../src/lib/experiment/case-experiment-seed.ts";

const KEYBOARD_VERDICTS = [
  {
    judge: "pm",
    verdict: "FAIL",
    score: 2,
    key_concern: "No evidence that any target user segment experiences the wrong keycap legend pain.",
    recommended_fix:
      "Run 15 structured interviews with video editors who own Stream Decks and ask them to timeline their workflow friction points.",
    evidence_to_change_verdict:
      "Show me ten interview transcripts where a clearly defined ICP names forgetting keybindings as a top-three frustration.",
  },
];

const STRUCTURED_WITH_EXPERIMENT = {
  overall_recommendation: "NO-GO",
  confidence: "HIGH",
  top_strengths: ["Visually appealing novelty."],
  top_risks: ["Every single judge independently concluded this product fails."],
  top_problems: [
    "Zero switching costs mean every sale is a one-off transaction with no repeat revenue.",
    "Looking down at keys undermines touch-typing muscle memory for power users.",
    "No validated ICP experiences wrong keycap legend pain as costly enough to buy.",
  ],
  biggest_disagreement: "VC vs Engineer on strategic vs operational fatal flaw.",
  recommended_experiment: {
    title: "Run 15 structured interviews with video editors who own Stream Decks.",
    audience: "Video editors who own Stream Decks",
    hypothesis: "Editors rank forgotten shortcuts across apps as a top-three workflow pain.",
    questions: [
      "Do they rank shortcut friction in their top three pains unprompted?",
      "How often do they switch NLEs mid-task?",
      "Would they pay for a hardware fix versus a software overlay?",
    ],
    effort_minutes: 120,
  },
};

test("deriveExperiment reads moderator recommended_experiment structured output", () => {
  const experiment = deriveExperiment(
    "7cbd5814-45ca-447b-82f7-63f77820bdb1",
    null,
    STRUCTURED_WITH_EXPERIMENT,
    KEYBOARD_VERDICTS,
  );

  assert.equal(experiment.title, STRUCTURED_WITH_EXPERIMENT.recommended_experiment.title);
  assert.equal(experiment.audience, "Video editors who own Stream Decks");
  assert.match(experiment.questions[0], /unprompted/i);
  assert.equal(experiment.effortMinutes, 120);
  assert.equal(experiment.sourceJudge, null);
});

test("deriveExperiment legacy fallback uses first judge fix when structured experiment missing", () => {
  const structured = {
    overall_recommendation: "NO-GO",
    confidence: "HIGH",
    top_problems: ["Zero switching costs block repeat revenue."],
    biggest_disagreement: "Split on wedge.",
  };
  const experiment = deriveExperiment("run-1", null, structured, KEYBOARD_VERDICTS);
  assert.match(experiment.title, /15 structured interviews/i);
});

test("deriveExperiment falls back to generic when no structured or verdict data", () => {
  const experiment = deriveExperiment("abc-123", null, null, []);
  assert.match(experiment.title, /customer discovery/i);
  assert.equal(experiment.questions.length, 3);
});

test("experiment status transitions", () => {
  assert.equal(nextExperimentStatus("suggested", "start"), "in_progress");
  assert.equal(
    resolveExperimentStatus(
      deriveExperiment("run-1", null, STRUCTURED_WITH_EXPERIMENT, KEYBOARD_VERDICTS),
      { hasAppeal: true },
    ).status,
    "reviewed",
  );
});

test("experimentIdForRun is stable prefix", () => {
  assert.equal(experimentIdForRun("7cbd5814-45ca-447b-82f7-63f77820bdb1"), "exp-7cbd5814");
});

test("formatExperimentLegacy includes title and effort", () => {
  const experiment = deriveExperiment("run-1", null, STRUCTURED_WITH_EXPERIMENT, KEYBOARD_VERDICTS);
  const legacy = formatExperimentLegacy(experiment);
  assert.match(legacy, /15 structured interviews/i);
});

test("passFailThresholdFromSeed prefers first question", () => {
  const threshold = passFailThresholdFromSeed({
    title: "Interview buyers",
    hypothesis: "Buyers feel the pain weekly.",
    audience: "Solo founders",
    questions: ["Do they rank this in their top three pains?", "Would they pay?"],
  });
  assert.match(threshold, /Pass if the test answers:/);
  assert.match(threshold, /top three pains/);
});

test("findOpenExperimentByTitle matches planned/active only", () => {
  const rows = [
    {
      id: "done",
      workspace_id: "ws",
      title: "Interview buyers",
      hypothesis: "Buyers feel the pain weekly.",
      assumption_id: null,
      method: null,
      target: null,
      pass_fail_threshold: null,
      start_date: null,
      due_date: null,
      result: "ok",
      decision: "continue",
      status: "completed",
      worksheet_version_id: null,
    },
    {
      id: "open",
      workspace_id: "ws",
      title: "Interview Buyers",
      hypothesis: "Buyers feel the pain weekly.",
      assumption_id: null,
      method: null,
      target: null,
      pass_fail_threshold: "3/5 yes",
      start_date: null,
      due_date: null,
      result: null,
      decision: "pending",
      status: "planned",
      worksheet_version_id: null,
    },
  ];
  assert.equal(findOpenExperimentByTitle(rows, "interview buyers")?.id, "open");
  assert.equal(normalizeExperimentTitle("  Interview   Buyers "), "interview buyers");
});

test("seedFromRunExperiment + methodFromQuestions round-trip display seed", () => {
  const runExp = deriveExperiment("run-1", null, STRUCTURED_WITH_EXPERIMENT, KEYBOARD_VERDICTS);
  const seed = seedFromRunExperiment(runExp);
  assert.equal(seed.title, runExp.title);
  assert.match(methodFromQuestions(seed.questions) ?? "", /1\. Do they rank/);
});
