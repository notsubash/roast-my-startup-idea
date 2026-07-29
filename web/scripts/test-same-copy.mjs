/**
 * Display-layer de-dupe for review dashboard regions.
 * Run: npm run test:same-copy
 */
import assert from "node:assert/strict";

import { blockerPanelCopy, sameCopy } from "../src/features/run/same-copy.ts";

const long =
  "Prove that keystroke cadence and mouse acceleration can be measured from a network-layer appliance at all because the keyboard USB stack processes input interrupts below the networking layer.";

assert.equal(sameCopy(long, long), true);
assert.equal(sameCopy(long, long.slice(0, 80)), true);
assert.equal(sameCopy("short a", "short b"), false);

const dup = blockerPanelCopy({
  heroReason: long,
  blocker: long,
  whyCandidate: long,
});
assert.equal(dup.headline, null, "hero owns the shared paragraph");
assert.equal(dup.whyItMatters, null, "why must not restate hero");

const distinctWhy = blockerPanelCopy({
  heroReason: long,
  blocker: long,
  whyCandidate:
    "Buyers will not rip out Palo Alto for an unproven appliance even if the sensor worked.",
});
assert.equal(distinctWhy.headline, null);
assert.ok(distinctWhy.whyItMatters?.includes("Palo Alto"));

const distinctBlocker = blockerPanelCopy({
  heroReason: "Distribution is the fatal flaw.",
  blocker:
    "Enterprise CISOs refuse agentless appliances without a 90-day SOC pilot. That alone kills the wedge before technical feasibility matters.",
  whyCandidate: null,
});
assert.ok(distinctBlocker.headline?.includes("Enterprise CISOs"));

console.log("test-same-copy: ok");
