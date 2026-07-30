import assert from "node:assert/strict";
import {
  computeConfidenceFromVerdicts,
  confidenceDelta,
  confidenceTier,
  lineageCurrentScore,
  lineageScoreDelta,
  parseConfidenceFromStructuredSynthesis,
  parseConfidenceSnapshot,
  resolveConfidenceSnapshot,
  weakestDimensionAction,
} from "../src/lib/confidence/confidence.ts";
assert.equal(confidenceTier(30), "Low");
assert.equal(confidenceTier(55), "Medium");
assert.equal(confidenceTier(75), "High");

const llmSnapshot = parseConfidenceFromStructuredSynthesis({
  confidence_dimensions: [
    {
      dimension: "demand",
      value: 35,
      driver: "No buyer urgency proof.",
      next_action: "Run five buyer interviews.",
    },
    {
      dimension: "pricing",
      value: 55,
      driver: "Willingness to pay unclear.",
      next_action: "Test two price points.",
    },
    {
      dimension: "competition",
      value: 40,
      driver: "Incumbents are strong.",
      next_action: "Document a wedge.",
    },
    {
      dimension: "moat",
      value: 62,
      driver: "Defensibility is early.",
      next_action: "File provisional IP.",
    },
  ],
});
assert.ok(llmSnapshot);
assert.equal(llmSnapshot.weakest, "demand");
assert.equal(weakestDimensionAction(llmSnapshot), "Run five buyer interviews.");

const resolved = resolveConfidenceSnapshot({
  structuredSynthesis: {
    confidence_dimensions: llmSnapshot.dimensions.map((item) => ({
      dimension: item.dimension,
      value: item.value,
      driver: item.driver,
      next_action: item.nextAction,
    })),
  },
  verdicts: [],
  allowDeterministicFallback: false,
});
assert.ok(resolved);
assert.equal(resolved.source, "llm");

const verdicts = [
  {
    judge: "pm",
    verdict: "CONDITIONAL",
    roast: "ICP unclear.",
    score: 5,
    key_concern: "Who buys this?",
  },
  {
    judge: "customer",
    verdict: "FAIL",
    roast: "Would not pay.",
    score: 3,
    key_concern: "No urgency.",
  },
  {
    judge: "competitor",
    verdict: "FAIL",
    roast: "Crowded.",
    score: 4,
    key_concern: "Incumbents win.",
  },
  {
    judge: "vc",
    verdict: "CONDITIONAL",
    roast: "Small TAM.",
    score: 6,
    key_concern: "Moat unclear.",
  },
  {
    judge: "engineer",
    verdict: "PASS",
    roast: "Buildable.",
    score: 7,
    key_concern: "Ops risk.",
  },
];

const snapshot = computeConfidenceFromVerdicts(verdicts);
assert.ok(snapshot);
assert.equal(snapshot.source, "deterministic");
assert.equal(snapshot.weakest, "pricing");

// Floor: score 1 maps to 25, not 10 (informed low vs empty gauge).
const crushed = computeConfidenceFromVerdicts([
  { judge: "customer", verdict: "FAIL", roast: "No.", score: 1, key_concern: "No demand." },
]);
assert.ok(crushed);
assert.equal(crushed.dimensions.find((d) => d.dimension === "pricing")?.value, 25);

const improved = verdicts.map((verdict) =>
  verdict.judge === "customer" ? { ...verdict, score: 6 } : verdict,
);
const after = computeConfidenceFromVerdicts(improved);
assert.ok(after);
const delta = confidenceDelta(snapshot, after);
assert.equal(delta.pricing, 30);

const apiSnapshot = parseConfidenceSnapshot({
  dimensions: llmSnapshot.dimensions,
  weakest: "demand",
  source: "llm",
});
assert.ok(apiSnapshot);

const lineage = [
  {
    run_id: "a",
    status: "completed",
    idea_preview: "Pitch",
    created_at: "2026-01-01T00:00:00Z",
    version: 1,
    parent_run_id: null,
    verdict_summary: { pass: 1, fail: 2, conditional: 2, avg_score: 4.2 },
  },
  {
    run_id: "b",
    status: "completed",
    idea_preview: "Pitch",
    created_at: "2026-01-02T00:00:00Z",
    version: 2,
    parent_run_id: "a",
    verdict_summary: { pass: 2, fail: 1, conditional: 2, avg_score: 5.4 },
  },
];

assert.equal(lineageCurrentScore(lineage), 5.4);
assert.equal(lineageScoreDelta(lineage), 1.2);

const lineageWithGap = [
  lineage[0],
  {
    run_id: "failed",
    status: "failed",
    idea_preview: "Pitch",
    created_at: "2026-01-01T12:30:00Z",
    version: 2,
    parent_run_id: "a",
    verdict_summary: null,
  },
  lineage[1],
];
assert.equal(lineageScoreDelta(lineageWithGap), 1.2);

const partialPanel = verdicts.filter((verdict) => verdict.judge !== "customer");
const partialSnapshot = computeConfidenceFromVerdicts(partialPanel);
assert.ok(partialSnapshot);
assert.equal(
  partialSnapshot.dimensions.find((item) => item.dimension === "pricing"),
  undefined,
);

const partialStructured = resolveConfidenceSnapshot({
  structuredSynthesis: { confidence_dimensions: [] },
  verdicts,
  allowDeterministicFallback: !parseConfidenceFromStructuredSynthesis({
    confidence_dimensions: [],
  }),
});
assert.ok(partialStructured);
assert.equal(partialStructured.source, "deterministic");

console.log("test-confidence: ok");
