/**
 * Display-layer de-dupe for review dashboard regions.
 * Run: npm run test:same-copy
 */
import assert from "node:assert/strict";

import { blockerPanelCopy, judgeLensNextCopy, proofChecklist, sameCopy } from "../src/features/run/same-copy.ts";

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

const lois =
  "Signed LOIs from 5 enterprise CISOs confirming they would deploy a software-only behavioral biometric module as a CrowdStrike or Palo Alto integration (not a hardware appliance) at a minimum $50/user/yr price point.";
const lensDup = judgeLensNextCopy({
  recommendedFix: null,
  evidenceAsk: lois,
  changeReason: lois,
});
assert.equal(lensDup.nextAction, lois);
assert.equal(lensDup.proofExtra, null);
assert.equal(lensDup.changeReason, null, "why-it-moved must not restate the next step");

const lensSplit = judgeLensNextCopy({
  recommendedFix: "Pivot to a software-only CrowdStrike module before any hardware.",
  evidenceAsk: lois,
  changeReason: lois,
});
assert.ok(lensSplit.nextAction?.includes("Pivot"));
assert.equal(lensSplit.proofExtra, lois);
assert.equal(lensSplit.changeReason, null);

const dashed =
  "Ship a working demo that captures keystroke-timing differentials from a network tap alone — without any endpoint agent — on a standard enterprise switch.";
assert.deepEqual(proofChecklist(dashed), [dashed], "em dashes must not split one ask");
assert.deepEqual(
  proofChecklist("First ask.\nSecond ask.\nThird ask."),
  ["First ask.", "Second ask.", "Third ask."],
);
assert.deepEqual(proofChecklist("• Alpha • Beta"), ["Alpha", "Beta"]);

console.log("test-same-copy: ok");
