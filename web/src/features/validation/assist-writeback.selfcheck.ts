import assert from "node:assert/strict";

import { competitorEvidenceSource, confirmProvenance } from "./assist-writeback";

const confirmed = confirmProvenance({
  assist_type: "validation_coach",
  founder_confirmed_at: null,
});
assert.equal(confirmed.assist_type, "validation_coach");
assert.match(confirmed.founder_confirmed_at ?? "", /^\d{4}-\d{2}-\d{2}T/);

assert.equal(
  competitorEvidenceSource([
    {
      competitor: "Primary",
      positioning: "Direct source",
      gap_vs_us: null,
      source_url: "https://primary.example",
      source_title: "Primary research",
      signal_strength: "strong",
    },
    {
      competitor: "Secondary",
      positioning: "Alt source",
      gap_vs_us: null,
      source_url: "https://secondary.example",
      source_title: "Secondary note",
      signal_strength: "weak",
    },
  ]),
  "Primary research — https://primary.example; Secondary note — https://secondary.example",
);
assert.equal(
  competitorEvidenceSource([
    {
      competitor: "No source",
      positioning: "Unknown",
      gap_vs_us: null,
      source_url: null,
      source_title: null,
      signal_strength: "none",
    },
  ]),
  null,
);

const withRun = confirmProvenance(
  { assist_type: "handoff" },
  { source_run_id: "run-123" },
);
assert.equal(withRun.source_run_id, "run-123");

console.log("assist-writeback.selfcheck: ok");
