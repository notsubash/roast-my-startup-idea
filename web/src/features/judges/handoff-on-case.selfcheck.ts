/**
 * Self-check for handoff ↔ Case matching.
 * Run: npx tsx src/features/judges/handoff-on-case.selfcheck.ts
 */
import assert from "node:assert/strict";

import { isHandoffItemOnCase, normalizeHandoffText } from "./handoff-on-case";

assert.equal(normalizeHandoffText("  Foo   Bar "), "foo bar");

assert.equal(
  isHandoffItemOnCase(
    { kind: "assumption", title: "Users will pay" },
    [{ statement: "Users will pay" }],
    [],
  ),
  true,
);

assert.equal(
  isHandoffItemOnCase(
    { kind: "assumption", title: "Users will pay" },
    [{ statement: "Something else" }],
    [],
  ),
  false,
);

assert.equal(
  isHandoffItemOnCase(
    { kind: "experiment", title: "Interview 10 buyers" },
    [],
    [{ title: "Interview 10 buyers" }],
  ),
  true,
);

assert.equal(
  isHandoffItemOnCase(
    { kind: "evidence_target", title: "Show LOIs" },
    [],
    [{ title: "Show LOIs" }],
  ),
  true,
);

assert.equal(
  isHandoffItemOnCase({ kind: "experiment", title: "Interview 10 buyers" }, [], []),
  false,
);

console.log("handoff-on-case.selfcheck: ok");
