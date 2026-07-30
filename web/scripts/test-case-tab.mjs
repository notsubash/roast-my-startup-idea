/**
 * Self-check: Case tab slug → chrome title mapping.
 * Run: node --test scripts/test-case-tab.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";

import { caseChildSlug, caseChromeForPath, CASE_TABS } from "../src/features/validation/case-tab.ts";

const WID = "ws-1";

test("caseChildSlug maps overview and children", () => {
  assert.equal(caseChildSlug(`/workspaces/${WID}/validation`, WID), "");
  assert.equal(caseChildSlug(`/workspaces/${WID}/validation/evidence`, WID), "evidence");
  assert.equal(caseChildSlug(`/workspaces/${WID}/validation/experiments`, WID), "experiments");
  assert.equal(caseChildSlug(`/workspaces/${WID}/validation/interviews`, WID), "interviews");
  assert.equal(caseChildSlug(`/workspaces/${WID}/validation/assumptions`, WID), "assumptions");
});

test("caseChromeForPath titles match tab labels", () => {
  assert.equal(caseChromeForPath(`/workspaces/${WID}/validation`, WID).label, "Overview");
  assert.equal(caseChromeForPath(`/workspaces/${WID}/validation/experiments`, WID).label, "Experiments");
  assert.equal(CASE_TABS.length, 5);
});
