import assert from "node:assert/strict";
import test from "node:test";

import {
  assessVerdictOutputQuality,
  experimentGroundsHighestPriority,
  experimentHasThresholdLanguage,
  experimentIsGeneric,
} from "../src/features/run/verdict-quality.ts";

const goodExperiment = {
  title: "Interview ten compliance leads about audit prep pain.",
  audience: "Compliance leads",
  hypothesis: "At least 7 of 10 leads name audit prep as a top-three weekly pain.",
  questions: ["Q1?", "Q2?", "Q3?"],
  effort_minutes: 120,
};

test("threshold language ignores pass/completed noise", () => {
  assert.equal(
    experimentHasThresholdLanguage({
      title: "Interview completed buyers about the workflow.",
      audience: "Recent buyers",
      hypothesis: "Buyers will pass along the product to teammates.",
      questions: ["Did they complete onboarding?", "Would they pass it along?", "Why?"],
      effort_minutes: 60,
    }),
    false,
  );
  assert.equal(experimentHasThresholdLanguage(goodExperiment), true);
});

test("generic title rescued by threshold", () => {
  assert.equal(
    experimentIsGeneric({
      ...goodExperiment,
      title: "Talk to users about audit prep friction.",
    }),
    false,
  );
  assert.equal(
    experimentIsGeneric({
      title: "Talk to users about the product idea this week.",
      audience: "Potential customers",
      hypothesis: "Users might like the product if we validate the market.",
      questions: ["Do they like it?", "Would they use it?", "Any other feedback?"],
      effort_minutes: 60,
    }),
    true,
  );
});

test("grounding requires two content tokens", () => {
  assert.equal(
    experimentGroundsHighestPriority(
      goodExperiment,
      "Prove that compliance leads will pay before the next build sprint.",
    ),
    true,
  );
  assert.equal(
    experimentGroundsHighestPriority(
      goodExperiment,
      "Prove willingness to pay before the next build sprint.",
    ),
    false,
  );
});

test("assessVerdictOutputQuality flags missing threshold", () => {
  const quality = assessVerdictOutputQuality(
    [],
    {
      overall_recommendation: "ITERATE",
      confidence: "MEDIUM",
      top_strengths: [],
      top_risks: [],
      top_problems: [],
      highest_priority: "Prove that compliance leads will pay before the next build sprint.",
      biggest_disagreement: "VC vs PM",
      recommended_experiment: {
        title: "Explore buyer interest in the compliance workflow.",
        audience: "Compliance leads at mid-size hospitals",
        hypothesis: "Buyers care about audit prep somehow.",
        questions: [
          "Do they care about audit prep?",
          "What tools do they use today?",
          "Would they try a new workflow?",
        ],
        effort_minutes: 120,
      },
      confidence_dimensions: [],
    },
    false,
  );
  assert.equal(quality.lowConfidence, true);
  assert.ok(quality.reasons.some((reason) => reason.includes("threshold")));
});
