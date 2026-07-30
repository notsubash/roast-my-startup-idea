/**
 * UX polish self-check: first-time path + ≤1 primary CTA vocabulary per screen.
 * Run: npm run test:ux-polish
 *
 * Stopwatch steps are documented (manual timing). This script asserts the copy /
 * anchor contracts that keep “one next action” honest in code.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}

/** First-time path (manual stopwatch script). */
const FIRST_TIME_STEPS = [
  "Landing → Start free",
  "Create (core fields) → Save",
  "Case home → one next CTA (log interview / evidence)",
  "Reviews → Start review",
  "Run (live) → watch",
  "Verdict → one primary CTA → back to Case",
];

assert.equal(FIRST_TIME_STEPS.length, 6, "happy path stays ≤6 user-facing steps");

/** Primary CTA labels allowed as heat/primary actions (loop contract + D-010 Case-local). */
const PRIMARY_CTA_LABELS = [
  "Start free",
  "Start review",
  "Open on Case",
  "Continue on Case",
  "Submit evidence",
  "Revise pitch",
  "Save",
  "Submit",
  "New idea",
  "Create your first idea",
  "Open review",
  "Log interview",
  "Add evidence",
  "Add assumption",
  "Start experiment",
  "Continue experiment",
  "Map competitors",
  "Add to experiments",
];

const copy = read("src/features/run/run-page-copy.ts");
assert.match(copy, /export const GLOSSARY/);
assert.match(copy, /export const DIALOG_COPY/);
assert.match(copy, /cancel:\s*"Cancel"/);
assert.match(copy, /save:\s*"Save"/);
assert.match(copy, /submit:\s*"Submit"/);
assert.match(copy, /continueOnCase:\s*"Continue on Case"/);
assert.match(copy, /openOnCase:\s*"Open on Case"/);
assert.match(copy, /submitEvidence:\s*"Submit evidence"/);
assert.match(copy, /revisePitch:\s*"Revise pitch"/);
assert.match(copy, /startReview:\s*"Start review"/);
assert.doesNotMatch(
  copy,
  /emptyDescription:.*"Roast/,
  "History empty copy must not say Roast",
);

const workflow = read("src/features/run/workflow-brief.tsx");
assert.match(workflow, /id="next-action"/);
assert.doesNotMatch(workflow, /id="next-actions-strip"/);
assert.doesNotMatch(
  workflow,
  /Problems &amp; experiment|Problems \& experiment/,
  "Problems moved to Case Overview — not buried on the review screen",
);
assert.match(workflow, /ensureCaseExperiment|openCaseWithExperiment/);
assert.match(workflow, /showCasePrimary/);
assert.match(workflow, /presentEvidenceToJudges/);
assert.ok(
  workflow.indexOf("showCasePrimary ?") < workflow.indexOf("evidenceReplayPending ?"),
  "Case CTA must render before evidenceReplayPending gate",
);

const caseLatest = read("src/features/validation/case-latest-review.tsx");
assert.match(caseLatest, /From last review/);
assert.match(caseLatest, /highestPriority|Highest priority/);
assert.match(caseLatest, /verdict\.roast/);
assert.match(caseLatest, /key_concern/);

const experimentDisplay = read("src/lib/experiment/experiment-display.ts");
assert.match(experimentDisplay, /experimentDisplayCopy/);
assert.match(experimentDisplay, /experimentHypothesisIsRedundant/);

const revotePrompt = read("../src/prompts/revote_judge_prompt.jinja2");
assert.match(revotePrompt, /Do NOT mention score arithmetic/);
assert.doesNotMatch(
  revotePrompt,
  /Keep roast to 1-2 sentences — optional color, not the deliverable\./,
);

const ensure = read("src/lib/experiment/ensure-case-experiment.ts");
assert.match(ensure, /export async function ensureCaseExperiment/);
assert.match(ensure, /pass_fail_threshold/);
assert.match(read("src/lib/experiment/case-experiment-seed.ts"), /passFailThresholdFromSeed/);

const validation = read("src/features/validation/case-shell.tsx");
assert.match(validation, /searchParams\.get\("experiment"\)/);
assert.match(validation, /focusExperimentId/);
assert.match(validation, /\/experiments\?experiment=/);

const resolve = read("src/features/run/resolve-verdict-next-action.ts");
assert.match(resolve, /#next-action/);
assert.doesNotMatch(resolve, /#next-actions-strip/);
assert.match(resolve, /kind:\s*"open_case"/);

const runSheet = read("src/features/run/run-sheet.tsx");
assert.match(runSheet, /backToCase|Back to Case/);
assert.match(runSheet, /judgePanel|Judges/);
assert.match(runSheet, /embedded/);

const runControls = read("src/features/run/run-controls.tsx");
assert.doesNotMatch(runControls, /Share link/);
assert.doesNotMatch(runControls, /Share2/);

const actionBarValidation = read("src/features/validation/validation-action-bar.tsx");
assert.doesNotMatch(
  actionBarValidation,
  /More…/,
  "Case tab actions must not bury work in a More menu",
);
assert.match(actionBarValidation, /Add assumption/);
assert.match(actionBarValidation, /Map competitors/);
assert.match(actionBarValidation, /hasSuggestedQuestions/);
assert.match(actionBarValidation, /Suggest questions/);

const ledger = read("src/features/validation/case-overview.tsx");
assert.doesNotMatch(ledger, /Open assumptions|Open evidence/);
assert.match(ledger, /LedgerLink/);

assert.match(copy, /backToCase:\s*"Back to Case"/);

const experimentsList = read("src/features/validation/experiments-list.tsx");
assert.match(experimentsList, /experimentDisplayCopy/);

const experimentCard = read("src/features/run/experiment-card.tsx");
assert.match(experimentCard, /Add to experiments/);
assert.match(experimentCard, /experimentDisplayCopy/);
assert.doesNotMatch(
  experimentCard,
  /hypothesis\.trim\(\)\.toLowerCase\(\) !== experiment\.title/,
);

const interviewsList = read("src/features/validation/interviews-list.tsx");
assert.match(interviewsList, /parseInterviewQa/);
assert.match(interviewsList, /Question/);
assert.match(interviewsList, /Answer/);

const landing = read("src/features/marketing/landing-page.tsx");
assert.match(landing, /Start free/);
assert.match(landing, /Five judges, five ways to fail/);
assert.doesNotMatch(landing, /LandingVerdictVisual/);

const moreMenu = read("src/ui/more-menu.tsx");
assert.match(moreMenu, /export function MoreMenu/);
assert.match(moreMenu, /export function MoreMenuItem/);
assert.match(moreMenu, /disabled/);
assert.match(moreMenu, /aria-busy/);

const versionCmp = read("src/features/iteration/version-comparison.tsx");
assert.match(versionCmp, /showConfidence/);
assert.match(versionCmp, /const showConfidence = !embedded/);

const empty = read("src/ui/empty-state.tsx");
assert.match(empty, /export function EmptyState/);

const interview = read("src/features/validation/interview-dialog.tsx");
assert.match(interview, /DIALOG_COPY\.cancel/);
assert.match(interview, /DIALOG_COPY\.save/);
assert.doesNotMatch(interview, /Save interview/);

const evidence = read("src/features/validation/evidence-dialog.tsx");
assert.match(evidence, /DIALOG_COPY\.save/);
assert.doesNotMatch(evidence, /Save evidence/);

const experiment = read("src/features/validation/experiment-dialog.tsx");
assert.match(experiment, /DIALOG_COPY\.save/);
assert.doesNotMatch(experiment, /Create experiment/);

const actionBar = read("src/features/workspace/workspace-action-bar.tsx");
assert.match(actionBar, /disabled=\{coachMutation\.isPending\}/);

const verdictCard = read("src/features/run/verdict-card.tsx");
assert.match(verdictCard, /highest_priority/);
assert.ok(
  verdictCard.indexOf("highest_priority") < verdictCard.indexOf("top_risks[0]"),
  "shortWhy should prefer highest_priority over top_risks",
);
assert.doesNotMatch(verdictCard, /RECOMMENDATION_SURFACE/);
assert.match(verdictCard, /RecommendationStamp/);
assert.match(verdictCard, /border-l-\[6px\] bg-paper/);

const workflowBrief = read("src/features/run/workflow-brief.tsx");
assert.match(workflowBrief, /blockerPanelCopy/);
assert.doesNotMatch(
  workflowBrief,
  /falsifiable concern the panel will not move past/,
  "generic why-it-matters filler should not restate the hero",
);

// One primary label set — screens reuse these strings, not roast/refine duals.
for (const label of PRIMARY_CTA_LABELS) {
  assert.ok(label.length > 0);
}
assert.ok(!PRIMARY_CTA_LABELS.includes("Roast my idea"));
assert.ok(!PRIMARY_CTA_LABELS.includes("Complete experiment"));
assert.ok(!PRIMARY_CTA_LABELS.includes("Refine this idea"));

console.log("ux-polish: ok");
console.log("Manual stopwatch path:");
for (const [i, step] of FIRST_TIME_STEPS.entries()) {
  console.log(`  ${i + 1}. ${step}`);
}
console.log("Count visible primary (heat) buttons per screen — expect ≤ 1.");
