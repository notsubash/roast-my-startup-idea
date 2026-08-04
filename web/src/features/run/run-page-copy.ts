/**
 * Gavel UI copy deck.
 *
 * Vocabulary (ban dual terms for the same concept):
 *   Idea → Case → Review → Verdict
 * Loop contract (docs/loop-contract.md): Case owns unfinished proof; Run routes there;
 * appeal is optional re-score. Primary buttons:
 *   Start review · Open on Case · Continue on Case · Revise pitch · Save · Cancel · Submit
 *   (+ Submit evidence only when no workspace, or as appeal modal / secondary)
 *
 * Prefer these tokens over ad-hoc strings. Deprecated roast/refine aliases stay
 * for one release so old imports don't break.
 *
 * Case-local heat (D-010, Case Validation only): Log interview · Add evidence ·
 * Add assumption · Start/Continue experiment · Map competitors.
 */

/** Canonical product glossary — one preferred term per concept. */
export const GLOSSARY = {
  idea: "Idea",
  case: "Case",
  pitch: "Pitch",
  review: "Review",
  verdict: "Verdict",
  evidence: "Evidence",
  /** Prefer "review" in user-facing copy; never "roast" as a noun for the product action. */
  bannedRoast: "roast",
  bannedRefine: "refine",
} as const;

/** Dialog footer contract. */
export const DIALOG_COPY = {
  cancel: "Cancel",
  save: "Save",
  submit: "Submit",
  delete: "Delete",
} as const;

export const RUN_PAGE_COPY = {
  reviewEyebrow: "Review",
  overallDecision: "Overall decision",
  coreReason: "Core reason",
  biggestBlocker: "Biggest blocker",
  whyItMatters: "Why it matters",
  whatWouldProveWrong: "What would prove it wrong",
  nextProofStep: "Next proof step",
  debateTimeline: "Debate timeline",
  debateTimelineEmpty: "The debate timeline begins when the judges start arguing.",
  debateTimelineSpeaking: "Speaking…",
  restoringReview: "Restoring saved review",
  reviewInProgress: "Review in progress",
  reviewFailed: "Review failed",
  judgeScores: "Judge scores",
  advancedModelOutput: "Advanced model output",
  topProblems: "Top problems",
  highestPriority: "Highest priority",
  recommendedExperiment: "Recommended experiment",
  experimentAudience: "Audience",
  experimentEffort: "Estimated effort",
  experimentQuestions: "Questions to answer",
  experimentHypothesis: "What you're testing",
  experimentOutcome: "Outcome",
  todaysGoal: "Today's goal",
  continueOnCase: "Continue on Case",
  /** Primary CTA on the Review next-proof card when a Case workspace exists. */
  openOnCase: "Open on Case",
  continueOnCaseLead:
    "Do this week's proof on Case Validation. Asking judges to re-score is optional.",
  presentEvidence: "Present evidence",
  presentEvidenceLead:
    "Completed your experiment? Share results to update this review.",
  /** Secondary: optional appeal re-score (not the experiment workbench). */
  presentEvidenceToJudges: "Present evidence to judges",
  /** @deprecated Prefer continueOnCase when workspace exists; submitEvidence only as no-workspace fallback */
  completeExperiment: "Submit evidence",
  submitEvidence: "Submit evidence",
  evidenceStatusLoading: "Checking evidence status…",
  viewEvidenceResult: "View evidence result",
  judgePanel: "Judges",
  judgePanelPostDebate: "Judges · post-debate verdicts",
  judgeKeyTakeaway: "Key takeaway",
  /** Primary role-local next step (fix, or proof ask when no fix). */
  judgeNextForLens: "Next for this lens",
  /** Secondary proof ask when it differs from the next step. */
  judgeProofToChange: "What would change their mind",
  judgeWhyMoved: "Why it moved",
  judgeReadReasoning: "Read full reasoning",
  debateConsequence: "What the debate changed",
  debateConsequenceLead:
    "The sharpest split, whether arguments changed a lens, and what still blocks a clear next step.",
  debateSharpestSplit: "Sharpest split",
  debateAverageChange: "Argument change",
  debateMostCommonShift: "Most common shift",
  debateSeeScoreChanges: "See argument changes →",
  debateDisagreement: "Point of disagreement",
  debateWhatMoved: "What moved",
  debateNoMovement: "No judge changed their argument after hearing the full debate.",
  debateUnresolvedRisk: "Unresolved risk",
  judgeBeforeDebate: "Before debate",
  judgeFullRead: "Full read",
  judgeProofNeeded: "Proof needed",
  judgeRecommendedFix: "Fix",
  debateTranscript: "Debate transcript",
  viewFullTranscript: "View full transcript →",
  /** Collapsed footer: transcript + related context (not a separate route). */
  deepDive: "Deep dive",
  deepDiveLead: "Full transcript, related reviews, sources, metrics",
  /** @deprecated Prefer the always-visible debate stats strip */
  inspectDebate: "What the debate changed",
  rationaleStrengths: "Strengths",
  rationaleRisks: "Top risks",
  rationaleToggle: "Strengths & risks",
  backToCase: "Back to Case",
  reviewComplete: "Review complete",
  reviewNotFound: "This review does not exist or the link is wrong.",
  submitIdea: "Review an idea",
  /** @deprecated Prefer revisePitch */
  refineIdea: "Revise pitch",
  revisePitch: "Revise pitch",
  openReview: "Open review",
  startReview: "Start review",
  submitAnother: "Review another idea",
  shareExportMenu: "Export…",
  phaseReviewing: "The panel is reviewing your idea",
  reviewCancelled: "You stopped this review before it finished.",
  reviewCancelledRegion: "Review cancelled",
  stopReviewTitle: "Stop this review?",
  stopReviewDescription:
    "The judges will halt between turns. You can always submit a new idea.",
  contextSummary: "Related reviews, sources, metrics",
  latestImprovement: "Since last review",
  sseReconnecting: "Connection interrupted — reconnecting to the live review…",
  sseReconnected: "Live connection restored.",
  metricsTableScrollHint: "Scroll horizontally for the full metrics table.",
} as const;

export const HOME_COPY = {
  eyebrow: "Startup iteration review",
  headline:
    "Five AI judges review your startup idea, debate it, and recommend your next step.",
  lead: "Submit your pitch. Watch five distinct critics score, challenge, and argue in real time.",
} as const;

export const SETTINGS_COPY = {
  intro:
    "Defaults for new Gavel reviews. Stored in this browser only — founders can ignore this page and use the simple submit flow on",
  newReviewDefaults: "New review defaults",
  newReviewDescription:
    "Applied every time you submit or revise an idea. The submit form no longer shows these controls.",
  webSearchLabel: "Enable web search for new reviews",
  projectMemoryLabel: "Use past project memory for new reviews",
} as const;

export const HISTORY_COPY = {
  eyebrow: "Gavel",
  title: "Ideas you've put on trial",
  description:
    "Each row is one idea in Gavel — versions and your open next action.",
  emptyTitle: "No reviews yet",
  emptyDescription:
    "Start your first idea in Gavel — it shows up here when a review finishes.",
  versionCount: (count: number) => `${count} ${count === 1 ? "version" : "versions"}`,
  currentScore: "Score",
  latestDelta: "Delta",
  openNextAction: "Next action",
  nextActionOpenReview: "Open review",
  nextActionViewFailed: "View failed review",
  nextActionViewCancelled: "View cancelled review",
  olderVersions: (count: number) => `${count} older version${count === 1 ? "" : "s"}`,
} as const;

export const VERSION_COPY = {
  comparisonTitle: "What changed since last version",
  fullComparison: "Full version comparison",
  comparisonLead: (version: number, chainNote: string) =>
    `Comparing v${version} to the prior version${chainNote}.`,
  scoreDeltaReason: "Summary",
  removed: "Removed",
  added: "Added",
  changed: "Changed",
  evidenceAdded: "Evidence noted",
  noPriorVersion:
    "No prior version to compare yet. Revise your pitch after you update it to see what changed.",
  confidenceTitle: "Panel agreement by dimension",
  confidenceWhy: "See why panel agreement looks like this",
  confidenceNextAction: "Address weakest panel-agreement dimension",
} as const;

export const EVIDENCE_COPY = {
  modalTitle: "Submit evidence",
  modalLead:
    "Tell the panel what you learned running this experiment. We route your update to the judges most tied to your top blocker.",
  modalSubmit: "Submit evidence",
  experimentFocus: "Your experiment:",
  experimentHypothesis: "Hypothesis:",
  changedAssumptionLabel: "Key assumption that changed",
  changedAssumptionPlaceholder:
    "We assumed power users would look at key labels — interviews showed they rely on muscle memory instead.",
  artifactLinksLabel: "Links or artifacts",
  artifactLinksPlaceholder:
    "Paste one URL per line (interview notes, Loom demo, spreadsheet, pre-order page…)",
  artifactLinksHint: "Optional — http and https links only.",
  autoTargetJudges: "Auto-selected judges",
  evidenceAsk: "Needs to hear:",
  attachmentsLabel: "Supporting notes",
  attachmentsPlaceholder:
    "File uploads coming soon — paste links or summaries in the text field for now.",
  evidenceLabel: "What happened?",
  evidencePlaceholder:
    "We completed two validation studies, signed LOIs with pilot customers, and filed a provisional patent…",
  submitting: "Submitting evidence — the panel is revising their verdicts.",
  submitFailed: "Evidence submission failed",
  submitFailedDetail: "Could not submit evidence.",
  resultTitle: "Evidence result",
  resultLead:
    "Updated verdicts after your evidence. Outcome badges show whether each judge's proof ask matched your artifact — not whether a score moved.",
  progressTitle: "Progress update",
  panelScore: "Panel score",
  confidence: "Panel agreement",
  confidenceDimensions: "Panel agreement by dimension",
  confidenceUnchanged: "Panel agreement by dimension unchanged after this evidence.",
  yourEvidence: "Your evidence:",
  minLengthError: (min: number) => `Evidence must be at least ${min} characters.`,
  maxLengthError: (max: number) => `Evidence must be at most ${max} characters.`,
} as const;

export const EMPTY_COPY = {
  ideasTitle: "No ideas yet",
  ideasDescription: "Start with a short pitch or explore a full example loop.",
  ideasCta: "Create your first idea",
  interviews:
    "No interviews logged yet. Use “Log interview” or suggest questions to get started.",
  evidence: "No evidence yet. Summarize an interview and accept assumption links, or complete an experiment, to seed the ledger.",
  experiments: "No experiments yet.",
  reviews: "No reviews yet for this idea.",
} as const;
