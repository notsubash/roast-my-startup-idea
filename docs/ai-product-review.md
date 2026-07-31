# Gavel AI Product Review

> Working brief for phased implementation. This is a code, prompt, schema, route, and UI wiring audit, not a user-research finding. Product-risk claims below are reasoned from shipped behavior. They still need founder interviews and product telemetry for validation.

## 0. Executive verdict

Gavel has a better AI product hiding underneath its advertised one. The useful system turns a founder's thesis into explicit risks, proof bars, and a next experiment, then carries selected outputs back into a durable Case. The loud system grades the idea, stages a multi-round argument, moves scores without new founder evidence, and presents the movement as learning. That second system is expensive ceremony and can create false confidence. The code already says the anti-job is "vanity scores" and the AI job is "falsification advice that seeds Case" (`PRODUCT.md:13-27`), but scores still dominate prompts, schemas, history, confidence fallbacks, re-vote, appeal outcomes, and end-to-end tests. The strategic move is not to add more AI. It is to make the evidence loop the product and make the panel serve it.

**Sharpened AI value proposition:** Gavel turns an unproven startup thesis into the next falsifiable proof step, keeps the evidence ledger, and shows exactly which belief changed after the founder does the work.

**Score recommendation: Demote.** Remove numeric scores, averages, radar charts, and deltas from the primary founder experience. Keep them temporarily backstage for schema compatibility, guardrails, regression evaluation, and migration. Replace score-led progress with five primary success objects:

1. the claim or assumption under review;
2. its evidence state: unknown, weak signal, supported, or contradicted;
3. the highest-risk gap and why it matters;
4. the concrete proof bar and next experiment;
5. the belief update after new evidence: strengthened, weakened, unchanged, or reframed.

The reason is structural, not aesthetic. Debate and re-vote can move scores based only on another model's argument (`src/prompts/revote_judge_prompt.jinja2:13-19`), history calls a higher average an improvement (`web/src/lib/lineage/version-diff.ts:74-106`), and appeal evidence is marked "Evidence met" or "Not met" from score movement (`src/appeal/coaching.py:170-184`). None of those prove that the founder learned anything true about customers, willingness to pay, feasibility, or defensibility.

**What not to build:** more judge personas, a general startup chatbot, autonomous outreach, pitch-deck generation, social roast sharing, a startup-success probability, or a more elaborate agent framework. These amplify the theatrical layer before Gavel has made its evidence and belief-update layer reliable.

The highest-leverage 90-day bet is **from grade to belief update**: make every AI interaction end in an inspectable proof target or durable state change, and make every re-run explain what new evidence changed rather than how an average moved.

## 1. AI Capability Inventory

### 1.1 System shape

The primary web path is:

`workspace state` → deterministic readiness → optional research policy/search → five structured judge calls → multi-round LangGraph debate → five structured re-votes → structured moderator synthesis → durable run/events/memory → selectable handoff into Case → optional five-judge appeal.

The validation workbench is a second AI system:

`worksheet + assumptions + evidence + experiments + interviews` → narrowly scoped DeepSeek assists → founder review → selective writes into workspace state.

These systems meet at two points:

- Judge inputs are composed from the worksheet plus up to 20 assumptions and 30 evidence items (`src/validation/compose.py:46-86`).
- Judge outputs become proposed assumptions, evidence targets, and experiments through handoff (`src/validation/ingest.py:22-85`, `src/api/run_manager.py:337-346`).

Experiments and interview notes do not go directly into judge context. Their results matter only when represented as evidence or worksheet changes. That is defensible for context size, but the UI does not explain the boundary.

### 1.2 Prompt and model surface

#### Prompt inventory

All 47 Jinja templates under `src/prompts/` are accounted for below.

| Cluster | Templates | Product role |
|---|---|---|
| Judge personas | `vc_judge_prompt.jinja2`, `engineer_judge_prompt.jinja2`, `pm_judge_prompt.jinja2`, `customer_judge_prompt.jinja2`, `competitor_judge_prompt.jinja2` | Lens-specific system prompts, score rubric, tone, and allowed evidence |
| Shared judge assembly | `judge_user_prompt.jinja2`, `judge_deliverables.jinja2`, `judge_lens_isolation.jinja2` | Injects idea, memory, research; prioritizes concern, fix, proof bar, evidence quality, then roast |
| Debate and synthesis | `speaker_node_prompt.jinja2`, `revote_judge_prompt.jinja2`, `moderator_node_prompt.jinja2`, `moderator_node_prose_prompt.jinja2` | Multi-round arguments, score revision, structured decision, prose fallback |
| Appeal | `appeal_judge_prompt.jinja2`, `appeal_synthesis_structured_prompt.jinja2`, `appeal_synthesis_prompt.jinja2` | Re-evaluates all judges and summarizes revised confidence |
| General research | `web_search_policy_prompt.jinja2`, `web_search_policy_fallback_prompt.jinja2`, `research_query_prompt.jinja2`, `research_context_prompt.jinja2` | Decides whether to search, builds Tavily query, formats sources for judges |
| Competitor research | `competitor_scan_research.jinja2`, `competitor_scan_evidence.jinja2` | Builds scan query and converts findings into evidence candidates |
| Worksheet assists | `validation_draft_system.jinja2`, `validation_draft_user.jinja2`, `validation_clarify_system.jinja2`, `validation_clarify_user.jinja2`, `validation_extract_assumptions_system.jinja2`, `validation_extract_assumptions_user.jinja2` | Drafts fields, sharpens one field, extracts assumptions |
| Discovery and experiments | `validation_interview_questions_system.jinja2`, `validation_interview_questions_user.jinja2`, `validation_experiment_system.jinja2`, `validation_experiment_user.jinja2` | Mom-Test-style questions and lean experiment cards |
| Evidence processing | `validation_summarize_interview_system.jinja2`, `validation_summarize_interview_user.jinja2`, `validation_map_evidence_system.jinja2`, `validation_map_evidence_user.jinja2` | Summarizes notes and links evidence to known assumptions |
| Guidance and revision | `validation_coach_system.jinja2`, `validation_coach_user.jinja2`, `validation_revise_system.jinja2`, `validation_revise_user.jinja2`, `readiness_briefing_system.jinja2`, `readiness_briefing_user.jinja2`, `validation_weekly_review_system.jinja2`, `validation_weekly_review_user.jinja2` | Narrative guidance, evidence-backed field patches, readiness explanation, weekly digest |
| Experimental orchestration | `startup_orchestrator_prompt.jinja2`, `deepagent_user_prompt.jinja2` | DeepAgents-only dispatch path |
| Evaluation | `eval_grader_system.jinja2`, `eval_grader_user.jinja2` | DeepSeek meta-grading for usefulness and specificity |

Prompt loading is centralized for validation assists through a `StrictUndefined` Jinja environment and shared injection-defense text (`src/validation/llm/prompts.py:11-53`). The pipeline uses the package-level template environment in judge, debate, appeal, and research services (`src/judges/service.py:35-75`, `src/debate/nodes.py:200-212`, `src/appeal/service.py:69-143`, `src/research/service.py:214-286`).

#### Model routing and runtime behavior

| Surface | Model choice | Structured output | Retry/fallback | Evidence |
|---|---|---|---|---|
| Main roast/debate/re-vote/synthesis | Per-run `local` Ollama or `deepseek`; settings supply model names | `Verdict`, `Synthesis`, `AppealSynthesis` via Pydantic/LangChain structured output | Transient retry, schema/guardrail retries, panel retries, synthesis prose fallback | `src/config.py:26-27`, `src/config.py:68-69`, `src/modeling.py:16-48`, `src/api/deps.py:110-125` |
| Validation assists | DeepSeek model from settings, not the run's model choice | Feature-specific Pydantic response schemas | Shared transient retry; most route-level failures return 503 | `src/validation/llm/prompts.py:36-53`, `src/validation/llm/*.py`, `src/api/routes/workspaces.py:329-349`, `src/api/routes/workspaces.py:628-930` |
| Competitor scan | Tavily Research `mini` with a requested JSON schema; local heuristic parsing fallback | `CompetitorScanResponse` and evidence candidates | Returns `available=False` on missing config or Tavily failure; invalid structured content falls back heuristically | `src/validation/competitor_scan.py:24-175` |
| Semantic memory | Local Ollama embeddings when enabled | Stored vector plus normal `IdeaRecord` | Falls back to recent records when disabled or vector load fails | `src/modeling.py:51-66`, `src/memory/store.py:146-198`, `src/memory/retrieval.py:5-17` |
| DeepAgents | Stronger tool-calling model expected | Agent output parsed back into panel | Experimental; local models explicitly unsuitable | `src/orchestrator/deep_agent.py:29-131`, `README.md:219` |

`call_with_llm_retry` retries transient provider failures up to three times (`src/llm_resilience.py:47-82`). A structured judge call wraps that retry inside up to three schema/guardrail attempts (`src/judges/service.py:93-137`). A single judge can therefore cause multiple provider invocations before panel-level retry is considered. The panel runs once and can then retry the full five-judge batch twice, for up to three panel batches (`src/judges/panel.py:23-24`, `src/judges/panel.py:113-160`). In the theoretical worst case, roast alone can reach 135 provider attempts before all nested retry ceilings are exhausted: 3 batches × 5 judges × 3 structured attempts × 3 transient attempts. Reliability is taken seriously, but worst-case cost and latency are not visible at the decision point.

#### Guardrails and verification

The strongest engineering in the AI layer is boundary validation:

- score/verdict alignment and field completeness (`src/judges/guardrails.py:33-105`);
- exact judge identity and bounded re-vote movement (`src/judges/guardrails.py:108-140`);
- degenerate panel and re-vote movement checks (`src/verification/panel.py:28-111`);
- duplicated concerns, duplicate evidence asks, and generic proof asks (`src/verification/lens.py:51-176`);
- score alignment, required fields, and score-change justification (`src/verification/invariants.py:105-183`);
- panel-quality metadata in completed SSE events and a debug-only web badge (`src/api/events.py:99-115`, `web/src/features/run/run-sheet.tsx:627-655`);
- prompt injection boundaries around idea, memory, research, appeal, debate, and worksheet fields (`src/idea_context.py:10-33`, `src/validation/llm/prompts.py:11-31`);
- input limits and safe template rendering (`src/judges/schemas.py`, `src/validation/schemas.py`).

The gap is that most guardrails verify format, diversity, and score consistency. They do not verify whether a factual claim is supported by a cited source, whether a proof bar is feasible for this founder, or whether a stated evidence item actually supports the linked assumption.

### 1.3 Pipeline AI inventory

| Capability | Trigger | Inputs | Output and founder decision | Durable state | Failure modes |
|---|---|---|---|---|---|
| Readiness gate and AI briefing | Founder opens Judges; briefing mutation runs when model is available | Worksheet, deterministic checks, readiness level | Explains why to run or what to fix | Checks are recomputed; briefing is ephemeral | Structural fields can pass with `"unknown"` and `"none yet"`; `speculative` can still run (`src/validation/readiness.py:75-116`) |
| Web research policy | Automatic before roast when the per-run toggle is enabled | Compiled idea, run model, Tavily | Decides if time-sensitive context is needed; sources appear in run view | Findings are stored in run event/state, not Case evidence | Missing key, policy refusal, provider failure, or empty results silently becomes no research. Roast search ignores `settings.enable_web_search`, while competitor scan additionally requires that server flag, so two similarly named features have different gates (`src/api/deps.py:118-148`, `src/validation/competitor_scan.py:120-175`) |
| Five-judge panel | Automatic after run launch | Worksheet, assumptions, evidence, changes, memory, optional research | Concern, fix, proof ask, evidence quality, roast, label, score | Full panel persists in run and memory | Provider/schema failure, repeated lenses, uniform scores, weak local output; retries increase latency (`src/judges/panel.py:34-112`) |
| Debate graph | Automatic after panel; round count is configurable | Original verdicts, full idea, previous turns | Surfaces cross-lens conflict | Transcript persists in run | Many calls with no new external evidence; later rounds can restate arguments despite prompt constraints (`src/debate/graph.py`, `src/debate/nodes.py:116-230`) |
| Re-vote | Automatic when enabled | Original verdict and debate transcript | Revised score/label and rationale | Revised panel persists and becomes appeal baseline | Movement is caused by model arguments, not founder evidence; bounded delta still implies false precision (`src/debate/revote.py:42-140`) |
| Moderator synthesis | Automatic after debate/re-vote | Initial/current panel and transcript | GO/ITERATE/NO-GO, confidence, strengths, risks, problems, priority, experiment | Structured synthesis persists and feeds handoff | Recommendation is count/score-led; confidence is alignment-led; prose fallback loses structured handoff fields (`src/prompts/moderator_node_prompt.jinja2:20-68`) |
| Post-roast handoff | Automatic generation; full selector is shown on the workspace Judges/Reviews view, while completed Run shows only the synthesis experiment CTA | Judge fixes, proof asks, top problems, moderator experiment | Turns review into Case work | Selected handoff items become assumptions/experiments; Run can persist one recommended experiment | The point-of-decision Run page omits the full 12-item handoff. Judges/Reviews queries the newest run rather than newest completed run, so a failed/cancelled latest run can hide valid prior handoff. Evidence targets are also represented as planned experiments (`src/validation/ingest.py:22-67`, `web/src/features/judges/judges-view.tsx:52-57`, `web/src/features/judges/judges-view.tsx:186-205`, `web/src/features/run/workflow-brief.tsx:143-171`) |
| Appeal coaching | Founder opens evidence dialog | Current panel's concerns/proof asks | Per-judge evidence checklist and targeting | Client state until submission | Matching is heuristic and score-centric (`src/appeal/coaching.py`, `web/src/lib/appeal/coaching.ts`) |
| Appeal re-evaluation | One founder submission per completed run | Idea, original synthesis, baseline panel, appeal text, optional targets, optional experiment context, memory | Revised panel, synthesis, evidence outcome, confidence movement | Appeal result and experiment context persist in the run event; normal memory stores the revised appeal result but not that structured context | All five judges run even when targeted; submitted experiment ID, changed assumption, and artifact links are persisted in the event but never passed to `run_appeal`; outcome status derives from score movement (`src/api/schemas.py:87-133`, `src/api/run_manager.py:466-559`, `src/appeal/service.py:157-231`) |
| Iteration memory | Automatic after completion; retrieved on later runs when project memory is enabled | Full record, parent run, evidence, compact summaries, optional embedding | Reminds judges of past concerns and similar ideas | SQLite record plus optional embedding | Prompt context is compact but score-led; semantic memory is disabled by default and silently falls back to recency; the Settings switch does not disclose that server-side distinction or show what memory influenced a verdict (`src/memory/context.py:27-105`, `src/memory/retrieval.py:5-17`, `.env.example`, `web/src/features/settings/advanced-settings-panel.tsx:168-181`) |
| DeepAgents path | Manual Streamlit choice | Raw pitch and tools | Agent-dispatched panel | Same broad output shape in local reference app | Explicitly rejected by streaming API and absent from web workbench; the Streamlit DeepAgents roast does not receive `memory_context` unless it falls back to the deterministic panel (`src/api/schemas.py:12-36`, `src/orchestrator/deep_agent.py`, `src/ui/streamlit_runner.py`) |
| Streamlit path | Manual local reference UI | Direct pitch, optional details | Roast, debate, radar, metrics, appeal | Idea memory; no validation workspace | Does not include Case/worksheet workbench, so it cannot deliver the intended loop (`README.md:67`) |

### 1.4 Validation assist inventory

| Assist endpoint | Implementation | Trigger and inputs | Output | Writeback status | Main risk |
|---|---|---|---|---|---|
| `draft-from-notes` | `src/validation/llm/draft.py` | Worksheet wizard uses pre-workspace `/api/workspaces/draft-from-notes`; a workspace-scoped `/assist/draft-from-notes` duplicate also exists | Partial `IdeaWorksheet` draft | Durable only after founder saves the draft | Required fields receive honest placeholders, but placeholders can later satisfy structural checks |
| `clarify-field` | `src/validation/llm/clarify.py` | Wizard and editor use pre-workspace `/api/workspaces/clarify-field`; an unused workspace-scoped `/assist/clarify-field` duplicate also exists | Rewritten field | Durable after founder accepts/saves | Local optimization can make prose sound more precise without making the claim more evidenced |
| `extract-assumptions` | `src/validation/llm/assumptions.py` | Workspace-scoped API only; worksheet | Assumption drafts | No extraction client or UI trigger found; a separate bulk-persist helper exists but is unused | Strong backend capability is effectively buried (`src/api/routes/workspaces.py:662-675`, `web/src/lib/api/workspaces.ts:246-253`) |
| `suggest-interview-questions` | `src/validation/llm/interviews.py` | Validation action; worksheet and context | 5-7 behavior-based questions | Session storage only until used in an interview flow | Good scaffolding, weak continuity across devices/sessions (`web/src/features/validation/validation-action-bar.tsx:89-108`) |
| `suggest-experiment` | `src/validation/llm/experiments.py` | Experiment dialog; worksheet plus top assumptions | Experiment card draft with threshold | Durable after founder saves | High-value assist; may test the first assumption rather than the most consequential one |
| `summarize-interview` | `src/validation/llm/summarize.py` | Interview dialog; raw notes | Summary, verbatim quotes, suggested assumption links | Saved with interview after founder submits | Assumption links are suggestions, not belief-status updates |
| `map-evidence` | `src/validation/llm/evidence_map.py` | Evidence dialog; content plus assumptions | Matching assumption IDs | Durable when evidence is saved | Relevance is not support direction; a link can be mistaken for validation |
| `validation-coach` | `src/validation/llm/coach.py` | Case/overview action; full workspace snapshot and deterministic checklist | Narrative, `suggested_actions`, and `focus_stage` | Ephemeral | The live Case shell triggers the mutation but renders none of the response fields. Display logic exists only in the retired overview component (`web/src/features/workspace/workspace-overview.tsx:50-58`, `web/src/features/validation/case-shell.tsx:315-335`) |
| `revise-from-evidence` | `src/validation/llm/revise.py` | Worksheet editor; completed experiments and evidence | Field patches | Durable after explicit apply/save | Correctly conservative, but patch application does not create an explicit belief-update record |
| `readiness-briefing` | `src/validation/llm/readiness.py` | Judges page | Narrative around deterministic readiness | Ephemeral | Can rationalize a weak structural gate rather than improve it |
| `weekly-review` | `src/validation/llm/weekly_review.py` | Case action when the problem-evidence checklist item is complete | Summary, highlights, open questions | Ephemeral | The live Case route only shows a success toast and discards the digest; the full panel exists only in the retired overview component (`web/src/features/workspace/workspace-overview.tsx:60-65`, `web/src/features/validation/case-shell.tsx:315-335`) |
| `competitor-scan` | `src/validation/competitor_scan.py` | Validation action; worksheet | Competitor signals, sources, evidence candidates | Founder can save chosen evidence candidates | Research is one of the few assists with explicit state conversion; per-claim traceability is still weak |

Workspace-scoped assist routes live under `/api/workspaces/{workspace_id}/assist/*` in `src/api/routes/workspaces.py:329-349` and `src/api/routes/workspaces.py:628-930`. Draft and clarify also have active pre-workspace routes used by the creation wizard at `/api/workspaces/draft-from-notes` and `/api/workspaces/clarify-field` (`src/api/routes/workspaces.py:598-622`, `web/src/lib/api/workspaces.ts:434-450`). Most unavailable LLM assists return HTTP 503, while malformed or invalid state can return 4xx. Competitor scan handles expected missing configuration and Tavily failure inside its service by returning `available=False`; only unexpected route exceptions become 503 (`src/validation/competitor_scan.py:120-175`, `src/api/routes/workspaces.py:920-930`). This is operationally clear but not product-aware: an unavailable assist usually leaves the founder with no deterministic fallback beyond the underlying form.

### 1.5 Scoring and judgment artifact inventory

| Artifact | Where it appears | Means or message? | What it does |
|---|---|---|---|
| Judge 1-10 score and PASS/CONDITIONAL/FAIL | Five persona prompts, `Verdict` schema | Both | Forces structured consistency and tells founder they were graded (`src/prompts/*_judge_prompt.jinja2`, `src/judges/schemas.py:32-66`) |
| Score/verdict thresholds | Guardrails and verification | Means | Rejects 1-3 non-FAIL, 4-6 non-CONDITIONAL, 7-10 non-PASS (`src/verification/invariants.py:11-16`, `src/verification/invariants.py:105-127`) |
| Panel score degeneracy | Panel retry/quality audit | Means | Uniform scoring can trigger up to two full panel retries or a low-confidence warning (`src/judges/panel.py:23-33`, `src/judges/panel.py:125-167`, `src/verification/panel.py:28-34`) |
| Re-vote delta | Prompt, guardrail, stream events | Both | Caps movement, explains movement, and shows founder a before/after number (`src/debate/revote.py:42-140`, `web/src/features/run/judge-score-strip.tsx`) |
| GO/ITERATE/NO-GO | Moderator prompt/schema, verdict card | Message with score-led means | Converts panel split into a top-level decision (`src/judges/synthesis.py:49-84`, `web/src/features/run/verdict-card.tsx`) |
| Overall LOW/MEDIUM/HIGH confidence | Moderator prompt/schema | Message | Measures judge alignment more than evidence confidence (`src/prompts/moderator_node_prompt.jinja2:28-29`) |
| Four 0-100 confidence dimensions | Synthesis and appeal | Both | Drives run confidence UI and weakest-dimension action (`src/judges/confidence.py`, `web/src/lib/confidence/confidence.ts:98-181`) |
| Dimension confidence caps | Confidence guardrails | Means | Low judge scores can cap demand/pricing/competition/moat values, coupling ostensibly holistic dimensions back to 1-10 grades (`src/judges/confidence.py`) |
| Deterministic Case confidence chips | Validation overview | Means and message | Labels demand/pricing/competition/moat from evidence types and assumption status (`src/validation/confidence.py`) |
| Appeal evidence outcome | Appeal response/UI | Both | Declares `Evidence met`, `Not met`, or `Already passing` from score change and the original label (`src/appeal/coaching.py:170-184`) |
| Average score | API run summary/history | Both | Lists current score and enables run comparison (`src/api/run_manager.py:61-83`, `src/api/schemas.py:156-162`) |
| Synthesis priority ordering | Moderator helper | Means | Sorts fixes by verdict rank and score when deriving top priorities (`src/judges/synthesis.py`) |
| Version improvement/delta | Lineage helpers and comparison | Message | Treats average increase as improvement and highlights judge deltas (`web/src/lib/lineage/version-diff.ts`, `web/src/features/iteration/version-comparison.tsx`) |
| Streamlit lineage status | Server-side lineage helper | Both | Calls a concern or fix "Likely addressed" when score or verdict rises, despite no evidence link (`src/memory/lineage.py:40-60`, `src/app.py:447-476`) |
| Score strip | Completed run overview | Message | Visible directly below the decision card and before the workflow brief (`web/src/features/run/run-sheet.tsx:378-412`) |
| Radar/lollipop charts | Streamlit plus dev-only Next.js components | Message | Radar is rendered in Streamlit; React radar and lollipop components are explicitly dev-gallery-only, not production web (`src/app.py:526-545`, `web/src/app/(app)/dev/dev-gallery.tsx:938-948`) |
| Harshest-lens default | Judge evidence panel | Means | Chooses the default emphasized judge by lowest score, so score controls attention even when the number is not the headline (`web/src/features/run/judge-evidence-panel.tsx`) |
| Debate consequence statistics | Run debate summary | Both | Computes movements and average delta and uses score-shift copy as the debate consequence (`web/src/lib/debate/debate-consequence.ts`, `web/src/features/run/debate-consequence-block.tsx`) |
| History score and latest delta | Workspace history and workspace cards | Message | Makes numeric movement the cross-run progress shorthand (`web/src/features/history/workspace-history-row.tsx:173-191`, `web/src/features/workspace/workspace-list.tsx:55-74`) |
| Related-review preview | Run context | Message | Appends average `/10` beside pass/conditional/fail counts (`web/src/features/run/related-roasts.tsx:18-39`) |
| Compact memory score summary | Future prompt context | Means | Injects per-judge scores and average into later reviews (`src/memory/context.py:69-105`) |
| Exported average | Workspace Markdown export | Message | Appends `avg_score` to exported run summaries (`src/validation/export.py:35-43`) |
| Confidence fallback from scores | Frontend run confidence | Means | Maps judge average ×10 into a 0-100 dimension when LLM dimensions are absent (`web/src/lib/confidence/confidence.ts:120-175`) |
| Prose fallback score parser | Synthesis/appeal formatting | Message | Extracts "Final score" from fallback prose, preserving numeric presentation even when structured synthesis is unavailable (`web/src/features/run/synthesis-format.ts`, `web/src/features/run/synthesis-block.tsx`) |
| Eval correctness and delta metrics | Eval scorers, grader schemas, appeal eval | Means | Evaluates schema validity, alignment, usefulness, and score movement (`evals/scorers/reliability.py`, `evals/scorers/appeal.py`, `evals/grader/schemas.py`) |
| E2E product assertions | Run/history specs | Means | Tests score strip and score KPIs as intended product contracts (`web/e2e/fixtures/run.ts:104-136`, `web/e2e/specs/history-settings.spec.ts:27-36`) |

Important correction to the product premise: memory retrieval is not ranked by score. It is semantic similarity when enabled and otherwise recency (`src/memory/retrieval.py:5-17`, `src/memory/store.py:146-198`). Scores still shape the prompt summaries of retrieved items, so they influence future judgments even though they do not select the memories.

### 1.6 Product-to-AI wiring conclusions

Five wiring patterns recur:

1. **AI as proposal with confirmation:** worksheet draft, clarify, experiment, evidence mapping, revision, competitor evidence. This is the healthiest pattern because the founder controls state changes.
2. **AI as ephemeral advisor:** readiness briefing, coach, weekly review, interview questions. Useful output is easy to lose and often cannot become work without manual re-entry.
3. **AI as durable judgment:** panel, synthesis, scores, confidence, appeal. These outputs persist automatically despite being less grounded than founder-confirmed workspace state.
4. **AI as context compiler:** research and memory. They affect later output, but the founder cannot inspect which context changed which claim.
5. **AI as ceremony:** debate and re-vote. They generate substantial activity and measurable deltas without new external evidence.

The persistence hierarchy is backwards. Gavel is cautious about writing useful proposed actions into Case, but automatic about writing weakly grounded grades into history and memory.

### 1.7 What Gavel claims versus what it ships

| Claim | Shipped reality | Assessment |
|---|---|---|
| "Validate first. Five AI judges when you're ready." (`README.md:3-5`) | A structurally complete worksheet with no human evidence is `speculative` and still has `can_run_judges=True` (`src/validation/readiness.py:104-116`) | Overstated. It means "specific enough to critique," not ready in an evidentiary sense |
| "Verdicts flow back into validation as concrete next steps" (`README.md:5`) | The completed Run can persist one synthesis experiment, but the full handoff selector is mounted only on Judges/Reviews and can query a failed latest run instead of the latest completed run (`web/src/features/run/workflow-brief.tsx:143-171`, `web/src/features/judges/judges-view.tsx:52-57`, `web/src/features/judges/judges-view.tsx:186-205`) | Materially overstated at the moment of decision; most panel-derived work is generated but not presented on Run |
| "Cited sources in the run view" (`README.md:24`) | Sources are listed, while individual judge claims and evidence asks have no citation field (`src/judges/schemas.py:32-66`) | Technically true, epistemically weak |
| "Debate that moves scores closes the loop" (`README.md:228`) | Re-vote changes scores from model arguments; the founder supplied no new evidence | Wrong loop. It closes an internal model-consensus loop, not the validation loop |
| "Appeal with evidence" (`README.md:5`, `README.md:20`) | Appeal accepts text plus optional experiment ID, changed assumption, artifact links, and target judges. The structured context is persisted but not passed to the appeal model; all judges still run; success status is score-derived | Partially shipped, with a critical dead-wiring defect between evidence capture and model evaluation |
| "Past ideas inform future roasts" (`README.md:22`) | Compact memory is real. Semantic retrieval is disabled by default and falls back to recency; the product switch does not explain which mode the server is using | Shipped, but influence is opaque, score-led, and less semantically personalized than the UI implies |
| Revisit from History at `/history`, grouped by workspace/lineage (`README.md:305`) | `/history` redirects to `/workspaces`; score and delta history is merged into workspace cards (`web/src/app/(app)/history/page.tsx`, `web/src/features/workspace/workspace-list.tsx`) | README describes a dedicated learning surface that no longer exists |
| "AI assists ... and more" (`README.md:109`) | Backend surface is broad; assumption extraction has no direct frontend trigger, and coach/weekly output disappears on child Case routes | Capability breadth exceeds delivered workflow value |
| "Only one production-ready path" (`README.md:183-219`) | DeepAgents is Streamlit-only and rejected by streaming API | Accurately disclosed; do not spend roadmap effort on parity |
| Anti-job: vanity scores (`PRODUCT.md:15`) | Score strip, averages, deltas, history KPIs, confidence fallbacks, and E2E contracts remain | Direct product contradiction |

## 2. Value Proposition Diagnosis

### Situation

The product hypothesis to test is that Gavel's target founders need help turning incomplete beliefs into decisions about what to do next more than they need another opinion about whether an idea sounds good. The repository supports this as an intended strategy, not yet as measured founder behavior: `PRODUCT.md` defines the job as a single high-impact proof step and names vanity scores as an anti-job (`PRODUCT.md:13-21`). Gavel's Case already holds the right primitives: worksheet, assumptions, evidence, experiments, interviews, readiness, version lineage, and handoff (`src/validation/schemas.py`, `src/api/workspace_store.py`). The best prompts also prioritize the right deliverables: key concern, recommended fix, concrete evidence to change the verdict, and evidence quality before a short roast (`src/prompts/judge_deliverables.jinja2:1-35`).

The AI job Gavel can credibly sell is:

> Convert a founder's current thesis and evidence into the most decision-relevant uncertainty, a falsifiable proof bar, and a durable next step, then explain what changed after the founder brings back evidence.

This is more specific than "AI startup advisor" and more valuable than "five models roast your pitch."

### Complication

The product mechanism still optimizes for judgment theater:

- Every persona starts with a 1-10 rubric, so the model must produce a grade even when evidence is absent (`src/prompts/vc_judge_prompt.jinja2:15-24` and peers).
- The moderator uses verdict counts to choose GO or NO-GO and judge alignment to choose confidence (`src/prompts/moderator_node_prompt.jinja2:22-29`).
- Debate creates 2-4 sentences per judge per round, then a second five-model pass turns arguments into score movement (`src/debate/nodes.py`, `src/debate/revote.py`).
- Appeal status uses movement as a proxy for whether evidence met an ask (`src/appeal/coaching.py:170-231`).
- History calls a higher average an improvement (`web/src/lib/lineage/version-diff.ts:74-106`).

This creates four false-confidence modes.

1. **Consensus confidence:** five outputs from related models and shared context look like independent market evidence. They are independent prompts, not independent observations.
2. **Precision confidence:** a 6→7 or 52→61 movement implies a measured improvement when the underlying judgment is ordinal and model-sensitive.
3. **Decision confidence:** GO/NO-GO turns missing information into a recommendation about the business rather than a recommendation about the next test.
4. **Research confidence:** a source list makes the run feel researched even though verdict claims are not linked to specific sources.

The friction is also disproportionate. With default three debate rounds, the deterministic pipeline can require five panel calls, fifteen debate turns, five re-votes, and one synthesis call, before research policy/query and retry amplification. Yet only the panel fields and synthesis experiment directly seed founder work.

### Resolution

Reframe the panel as a **falsification council**, not a grading panel:

- Each lens names one consequential claim.
- Each claim receives an evidence state and a proof bar.
- The moderator prioritizes one proof step based on impact, uncertainty, and test cost.
- Debate is retained only when it produces a materially different hypothesis or falsification route.
- Re-runs compare beliefs and evidence, not averages.
- Appeal becomes structured evidence review against the exact proof bar.

The roast tone can remain blunt. "Zero sugarcoating" should mean precise about unsupported claims, not numerically certain about startup quality.

### Jobs delivered well today

1. **Turn a complete worksheet into role-specific concerns and proof asks.** Lens-isolation prompts are unusually explicit and ban generic filler (`src/prompts/judge_lens_isolation.jinja2:1-40`).
2. **Turn a top uncertainty into a usable experiment.** Moderator and assist schemas require audience, hypothesis, threshold, questions, and effort (`src/prompts/moderator_node_prompt.jinja2:43-57`, `src/validation/llm/experiments.py`).
3. **Carry review output back into Case.** The handoff engine is a real bridge, not a PDF dead end, and Run can seed the recommended experiment. Delivery is fragmented because the full selector lives on Judges/Reviews rather than the completed Run (`src/validation/ingest.py`, `web/src/features/run/workflow-brief.tsx`, `web/src/features/judges/post-roast-handoff.tsx`).
4. **Protect the founder from silent model-format failure.** Structured output, retry, guardrails, and degraded-quality flags are substantial (`src/judges/service.py`, `src/verification/`).
5. **Preserve a local, versioned validation record.** Workspace and run persistence support iteration rather than one-off chat (`src/api/workspace_store.py`, `src/api/run_manager.py`).

### Founder use cases optimized versus ignored

| Journey | AI strength | Evidence | Gap |
|---|---|---|---|
| Idea spark → worksheet | Strong | Notes draft and one-field clarification | Sounding specific can be mistaken for being validated |
| Worksheet → assumptions | Weak | Extraction backend exists | No direct workbench trigger or bulk review/writeback |
| Assumptions → discovery | Moderate | Interview questions and experiment suggestion | The system does not choose assumptions by impact × uncertainty × testability |
| Discovery → evidence | Moderate | Interview summary and evidence mapping | A mapping does not classify support/contradiction or update belief state |
| Evidence → readiness | Weak to moderate | Deterministic checks plus briefing | Any interview note can complete problem evidence; speculative can run |
| Readiness → roast | Strong operationally | Reliable five-judge pipeline | More reliable generation than reliable truth |
| Roast → next proof | Moderate | Proof asks, synthesis experiment, full handoff backend | Scores compete visually with the proof step; Run exposes one experiment while the full selector is on Judges/Reviews |
| New evidence → belief update | Weak | Worksheet patches and appeal | No explicit before/after claim object; score delta stands in for learning |
| Revise → compare versions | Moderate | Worksheet diff, concern diff, score delta | "Improvement" is numeric, not evidence-based |
| Multi-run learning | Weak | Compact and semantic memory | No founder-facing recurring-pattern or resolved-risk view |
| Weekly operating cadence | Weak | Coach and weekly review exist | Ephemeral, route-dependent, not scheduled, no action writeback |
| Cross-idea portfolio learning | Absent | Similar-idea retrieval exists internally | No reusable insight such as repeated ICP, channel, or founder blind spot |

### Adjacent-tool expectations: satisfy versus reject

This is a strategic product split to validate with founders, not an observed usage finding.

| Expectation learned from adjacent AI tools | Gavel response | Why |
|---|---|---|
| Fast draft and rewrite | Satisfy narrowly inside worksheet fields | Already shipped and attached to durable state |
| Broad answer-anything chat | Reject | It dissolves the evidence and object model into disposable conversation |
| Web research with sources | Satisfy with claim-level traceability | External grounding is strategically relevant; a loose source list is insufficient |
| "Use my prior context" | Satisfy with inspectable, workspace-first memory | Continuity is part of the loop, but opaque cross-idea transfer is risky |
| Revise from new evidence | Satisfy and make the belief change explicit | This is central to the intended job |
| Autonomous customer interviews or synthetic demand | Reject | Another model is not independent customer evidence |
| Instant quality or success score | Reject from the primary UX | Gavel has no outcome-calibrated basis for the precision |
| Explain what changed over time | Satisfy with risk/evidence/belief diffs | Versioning already makes this a natural extension |

Gavel should not chase generic breadth. The adjacent expectations worth serving are traceable citations, evidence-aware revision, persistent decisions, and clear change-over-time because they reinforce Gavel's unique data model.

## 3. Score Audit

### 3.1 What user job does a number perform?

A score can perform three legitimate jobs:

1. compress a complex review for scanning;
2. create a stable comparison across time;
3. drive internal consistency checks and evaluation.

In Gavel, job 3 is real. Jobs 1 and 2 are not reliable enough for founder-facing use.

For scanning, `FAIL`, `CONDITIONAL`, and `PASS` add little beyond the existing key concern, proof bar, and evidence quality. A founder asking "what should I do?" learns more from "obtain three signed LOIs at $50k ACV" than from "VC: 4/10."

For comparison, a score would need a stable rubric, stable model, stable context, and evidence-sensitive calibration. Gavel has none of those guarantees. Model choice can change by run (`src/api/schemas.py:12-27`), research and memory context can change, prompts can evolve, and the rubric collapses several dimensions into one integer. `lineageScoreDelta` still reports the arithmetic as progress (`web/src/lib/confidence/confidence.ts:212-231`).

### 3.2 Does scoring help iteration?

Mostly no. It helps the implementation detect malformed or degenerate output. It hurts the product when it becomes the shorthand for progress.

The founder loop should reward:

- an assumption becoming testable;
- a proof bar being set before an experiment;
- relevant evidence being logged;
- an assumption becoming supported or contradicted;
- a risky belief being reframed;
- the next decision becoming clearer.

Score movement can happen without any of these. Re-vote explicitly allows movement when another judge introduces a new argument (`src/prompts/revote_judge_prompt.jinja2:13-19`). That is useful as internal critique synthesis, but not evidence that the idea improved.

Scoring also turns a falsification product into a rejection machine because low scores are the expected result for early-stage ideas with missing proof. The prompt says to infer conservatively when information is missing (`src/prompts/*_judge_prompt.jinja2`), so the product grades uncertainty as weakness, then invites the founder to optimize the grade.

### 3.3 Where scores drive real behavior versus decoration

**Real system behavior**

- Pydantic contract and score/verdict guardrails;
- schema retry and panel degeneracy retry;
- re-vote movement cap and quality audit;
- moderator recommendation input;
- appeal evidence outcome;
- confidence fallback;
- memory compact summary;
- eval reliability and appeal metrics;
- E2E product contract.

**Founder-facing decoration or harmful shorthand**

- score strip;
- average score in history;
- latest delta and "improved/declined" language;
- radar chart in Streamlit;
- re-vote numeric delta;
- appeal score movement;
- 0-100 confidence values where an ordinal evidence state would be more honest.

The same field can be both. That is why abrupt deletion is high-risk and demotion is the right first move.

### 3.4 What breaks if founder-facing scores change?

#### Nothing fundamental breaks

These high-value parts are already score-independent or can remain so:

- worksheet, assumption, evidence, experiment, and interview CRUD;
- deterministic checklist and next action;
- judge concern, recommended fix, evidence ask, evidence quality, and roast;
- synthesis strengths, risks, problems, highest priority, disagreement, and recommended experiment;
- post-roast handoff;
- research source list;
- worksheet revision patches;
- coach and weekly review.

The core value loop survives score demotion.

#### UI and copy break

- `web/src/features/run/judge-score-strip.tsx`;
- score/delta elements in `web/src/features/run/judge-column.tsx`;
- `web/src/features/history/workspace-history-row.tsx` and `web/src/features/workspace/workspace-list.tsx`;
- `web/src/features/iteration/version-comparison.tsx`;
- `web/src/features/appeal/evidence-progress-delta.tsx`;
- Streamlit radar and score tables in `src/app.py`;
- E2E assertions in `web/e2e/fixtures/run.ts`, `run-view.spec.ts`, and `history-settings.spec.ts`;
- README capability and walkthrough copy.

These should change first because they are the message.

#### Runtime behavior breaks only if scores are removed from schemas

- `Verdict.score` and verdict alignment;
- panel degeneracy checks based on score distribution;
- re-vote delta cap and movement reason;
- moderator instructions that use the split;
- API `VerdictSummary.avg_score`;
- confidence fallback;
- appeal evidence outcomes;
- compact memory summaries;
- lineage score helpers;
- eval reliability/composite/appeal scorers;
- TypeScript SSE and API types.

That is a later migration, not a prerequisite for changing the product message.

#### Current data compatibility breaks

Stored run JSON, memory records, event logs, and frontend parsers expect numeric fields. Removing them requires versioned parsing or nullable compatibility. Hiding or demoting them does not.

### 3.5 Recommendation and tradeoffs

**Recommendation: Demote now, replace the progress model, then decide whether to remove scores after evaluation.**

Phase 1:

- Remove average score and latest score delta from primary history/Case surfaces.
- Remove the score strip from the completed-run decision hierarchy or move it behind an "Advanced model output" disclosure.
- Keep each lens's concern, proof bar, evidence quality, and stance. If a compact label is needed, use `blocked`, `needs proof`, or `supported` as an evidence posture, not a startup grade.
- Show re-vote as "argument changed / did not change this lens" without a number. Do not call movement improvement.
- Put highest priority, proof bar, and recommended experiment before all judge metadata.
- Retain backend numeric fields for compatibility and hidden evaluation.

Phase 2-3:

- Introduce a qualitative belief-update object tied to assumption/evidence IDs.
- Compare versions by changed/unchanged/new concerns and evidence changes. Reserve "resolved" for Phase 3, when evidence and belief links exist.
- Make appeal outcome depend on whether the submitted artifact matches the requested proof and changes the evidence state.
- Stop injecting average scores into future memory summaries.

Trust / eval decision:

- **Retained for internal eval** (2026-07-31): score bands and appeal score deltas still catch regressions qualitative invariants miss. See `evals/SCORES_DECISION.md`.
- Removed average-score injection from memory prior summaries.
- Removal from schemas remains a versioned migration only after trust scorers + human labels supersede score gates for two monthly audits.

**Tradeoffs**

- Demotion reduces instant scanability. Replace it with a compact risk/evidence summary, not more prose.
- Some users enjoy a score and may perceive less entertainment. That is acceptable because entertainment is an explicit anti-job (`PRODUCT.md:15`).
- Historical comparisons become less simple. They also become more honest.
- Internal quality checks lose an easy invariant only if scores are later removed. New checks can validate evidence state, proof-bar specificity, lens uniqueness, and belief-update consistency.

### 3.6 GO/ITERATE/NO-GO and confidence

Numeric scores are not the only problem. The top-level decision has the same epistemic risk.

Current moderator rules say:

- GO when most judges PASS;
- NO-GO when two or more judges FAIL;
- confidence based on judge alignment;
- missing proof should often map to Medium confidence in dimension gauges.

These rules are in `src/prompts/moderator_node_prompt.jinja2:22-68`. They conflate panel agreement with reality and absence of evidence with a calibrated midpoint.

Short-term, keep the existing enum for compatibility but change the product hierarchy:

- `GO` means "no currently known blocker to the next bounded step," not "good startup."
- `ITERATE` means "test or revise before committing more."
- `NO-GO` is reserved for a confirmed contradiction or a stated founder constraint that makes the path infeasible.

Long-term, replace it with an action posture such as `PROCEED_TO_TEST`, `REVISE_THESIS`, or `STOP_ON_CONFIRMED_CONTRADICTION`.

Gavel also has two different confidence systems:

- Case confidence chips are deterministic labels from evidence types and assumption status (`src/validation/confidence.py`).
- Run confidence is LLM-generated 0-100 dimensions, with a score-derived fallback (`web/src/lib/confidence/confidence.ts:98-175`).

They should not share the same product noun unless they measure the same thing. Prefer `evidence state` for Case and `panel agreement` for the internal run diagnostic. Do not show panel agreement as confidence in the business.

## 4. Capability Report Cards

Scale: 1 = materially weak, 3 = usable with important limits, 5 = strong. These ratings assess the shipped behavior, not the ambition. `Decision` is decision utility, `Trust` includes calibration, and `Auto` means useful work removed rather than number of model calls.

| Capability | Label | Decision | Specific | Grounded | Continuity | Action | Trust | Personal | Auto | Synthesis |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Worksheet draft and clarify | Keep | 4 | 4 | 4 | 3 | 3 | 4 | 2 | 3 | 3 |
| Assumption extraction | Fix | 4 | 4 | 4 | 1 | 4 | 4 | 2 | 2 | 2 |
| Interview questions and summary | Keep | 4 | 4 | 4 | 3 | 4 | 4 | 2 | 3 | 3 |
| Evidence mapping and revision | Fix | 5 | 4 | 4 | 4 | 4 | 3 | 2 | 3 | 3 |
| Experiment suggestion | Keep | 5 | 4 | 4 | 4 | 5 | 4 | 2 | 3 | 3 |
| Readiness and briefing | Fix | 3 | 3 | 4 | 4 | 4 | 2 | 2 | 4 | 3 |
| Competitor scan and research | Fix | 4 | 3 | 3 | 4 | 4 | 2 | 2 | 3 | 3 |
| Five-judge panel | Fix | 3 | 4 | 3 | 3 | 4 | 2 | 2 | 4 | 3 |
| Multi-round debate and re-vote | Merge | 2 | 3 | 2 | 2 | 2 | 2 | 1 | 1 | 3 |
| Moderator synthesis | Fix | 4 | 4 | 3 | 4 | 5 | 2 | 2 | 4 | 4 |
| Post-roast handoff | Fix | 5 | 4 | 4 | 3 | 4 | 4 | 3 | 3 | 4 |
| Appeal and coaching | Fix | 3 | 3 | 3 | 4 | 3 | 2 | 2 | 3 | 3 |
| Memory and version lineage | Fix | 3 | 3 | 3 | 4 | 3 | 2 | 2 | 3 | 3 |
| Coach and weekly review | Merge | 3 | 3 | 5 | 1 | 3 | 4 | 2 | 2 | 4 |
| DeepAgents product path | Kill | 1 | 2 | 2 | 1 | 1 | 1 | 1 | 1 | 2 |

### Keep

**Experiment suggestion.** It removes real design work and enforces a threshold before results (`src/prompts/validation_experiment_system.jinja2:1-10`). Keep it narrow. Improve assumption selection rather than adding more experiment types.

**Interview planning and summary.** The prompts use past behavior and preserve verbatim quotes (`src/prompts/validation_interview_questions_system.jinja2`, `src/prompts/validation_summarize_interview_system.jinja2`). Keep them as bounded assists, not an autonomous interviewer.

### Fix

**Panel.** Keep five lenses only because lens isolation can expose different proof requirements. Fix the flawed score rubrics, evidence traceability, and output hierarchy. The competitor rubric currently says both "no ease of replication" is a FAIL condition and "ease of replication" is a PASS condition, which is directionally incoherent (`src/prompts/competitor_judge_prompt.jinja2:12-15`). The engineer rubric treats "no existing solutions" as a failure, which can punish novel but feasible paths (`src/prompts/engineer_judge_prompt.jinja2:16-19`).

**Moderator.** Keep its experiment synthesis and priority fields. Fix count-led recommendations, forced exactly-three problems, and alignment-as-confidence (`src/prompts/moderator_node_prompt.jinja2:22-68`).

**Post-roast handoff.** Keep the handoff engine and founder confirmation because they join judgment to durable work. Fix the delivery: mount the full selector on completed Run, merge it with the single-experiment CTA, and query the latest completed run on Judges/Reviews (`src/validation/ingest.py`, `web/src/features/run/workflow-brief.tsx`, `web/src/features/judges/judges-view.tsx:52-57`).

**Evidence mapping and revision.** Mapping an evidence item to an assumption is not enough. The output must state whether it supports, contradicts, or is irrelevant, plus why. Revision should generate an explicit belief update before changing prose.

**Readiness.** Keep deterministic gating. Fix semantics before adding more AI. A non-empty `"none yet"` passes an evidence field check, and a speculative case can run (`src/validation/readiness.py:75-116`). Any interview note currently completes problem evidence regardless of content (`src/validation/checklist.py:45-48`).

**Research.** Keep policy-gated search and founder-approved evidence candidates. Add claim-level citations and a visible "research unavailable / not run / found nothing" distinction.

**Appeal.** Keep one appeal per run and evidence coaching. Structure the submission around requested artifacts and evaluate the artifact directly. Do not infer "met" from a score delta.

**Memory.** Keep compact context and optional semantic retrieval. Replace score summaries with unresolved/resolved claims, evidence state, prior proof bars, and what changed. Surface a short "used from prior work" note.

### Merge

**Debate and re-vote.** Merge them into one bounded dissent pass after the independent panel. Ask only: what consequential claim did another lens make that changes the prioritized risk or proof plan? If none, skip. Keep score re-vote hidden during migration, then evaluate whether it predicts any downstream value.

**Coach and weekly review.** Merge these into one stage-aware review behavior with two entry points: on-demand "What next?" and periodic "What changed?" Both should return proposed state actions, not disposable narrative.

### Kill

**DeepAgents as a roadmap item.** It is not exposed to web/API users, expects stronger tool-calling models, and duplicates a pipeline that already has reliable orchestration (`src/orchestrator/deep_agent.py`, `src/api/schemas.py:12-36`). Keep it as a lab harness only if it helps experiments. Do not fund parity.

## 5. Critical Failures of User Value

### 1. Progress is represented by model opinion movement, not founder learning

**Why critical:** This directly contradicts the intended evidence loop and the stated anti-job of vanity scores.

**Evidence:** Re-vote changes scores from debate (`src/prompts/revote_judge_prompt.jinja2:13-19`); history and lineage compute current and delta averages (`web/src/lib/confidence/confidence.ts:212-231`); version diff labels positive average movement as improvement (`web/src/lib/lineage/version-diff.ts:74-106`).

**Founder harm:** Optimizing wording or model consensus can look like progress while risky assumptions remain untested.

### 2. The system changes its apparent belief without new external evidence

**Why critical:** Debate is framed as learning, but all participants are transforming the same input.

**Evidence:** The graph feeds idea, verdicts, and prior model turns into repeated judge calls (`src/debate/nodes.py:116-230`). Re-vote uses the transcript as the reason to move. README calls this "debate that moves scores" and says it closes the loop (`README.md:228`).

**Founder harm:** Correlated model persuasion is mistaken for an update about the market.

### 3. "Ready" is structurally permissive, then judgment is semantically harsh

**Why critical:** Gavel allows an evidence-free run, then judges conservatively grade missing information.

**Evidence:** `"unknown"` pricing and `"none yet"` evidence satisfy non-empty checks; `speculative` can run (`src/validation/readiness.py:75-116`). Judge prompts say missing information should be inferred conservatively and map low ranges to FAIL (`src/prompts/*_judge_prompt.jinja2`).

**Founder harm:** The product invites a predictable low grade and calls it insight. Readiness should set expectations: "specific enough for a hypothesis review" versus "supported enough for a decision."

### 4. The full handoff is missing where the founder makes the decision

**Why critical:** Handoff is the bridge from review to the validation loop and one of Gavel's strongest differentiated assets.

**Evidence:** The backend creates up to 12 assumptions, evidence targets, fixes, and experiments. Completed Run renders only the synthesized experiment CTA; the full `PostRoastHandoff` selector is mounted on Judges/Reviews. That view queries `runs[0]`, not the latest completed run (`src/validation/ingest.py:22-67`, `web/src/features/run/run-sheet.tsx:378-423`, `web/src/features/judges/judges-view.tsx:52-57`, `web/src/features/judges/judges-view.tsx:186-205`).

**Founder harm:** A founder follows the primary Run → Case path and receives one experiment while most panel proof asks and fixes remain behind a different route. A failed latest run can also hide a prior valid handoff.

### 5. Appeal success is score theater unless evidence is structured

**Why critical:** Appeal is the moment Gavel claims evidence changes belief.

**Evidence:** The UI and API collect `experiment_id`, `changed_assumption`, and artifact links, but `RunManager.appeal` persists that context without passing it to `run_appeal`; all judges run; evidence outcomes are calculated from score delta (`web/src/features/appeal/complete-experiment-modal.tsx:116-128`, `src/api/run_manager.py:466-559`, `src/appeal/coaching.py:170-231`).

**Founder harm:** A persuasive rebuttal can be rewarded like proof, while a valid artifact can be missed if the model does not move numerically.

### 6. Confidence means incompatible things in Case and Review

**Why critical:** Confidence is a high-trust word.

**Evidence:** Case uses deterministic evidence-category labels (`src/validation/confidence.py`); Review uses LLM 0-100 dimensions and score-based fallback (`web/src/lib/confidence/confidence.ts:98-175`); moderator overall confidence is judge alignment (`src/prompts/moderator_node_prompt.jinja2:28-29`).

**Founder harm:** The interface can imply confidence in demand where it only has model agreement or a mapped competitor list.

### 7. Useful assists stop before becoming operating state

**Why critical:** The workbench has more AI capability than workflow value.

**Evidence:** Assumption extraction has a backend route but no frontend integration found; coach and weekly review results disappear on child Case routes; interview questions use session storage (`src/api/routes/workspaces.py:662-675`, `web/src/features/validation/case-shell.tsx:315-335`, `web/src/features/validation/case-shell.tsx:136-146`, `web/src/features/validation/case-shell.tsx:207-217`).

**Founder harm:** The founder must translate advice back into the system, so continuity depends on memory and copy-paste.

### 8. Research is visible but not attributable

**Why critical:** Web research is the main path from model opinion toward external grounding.

**Evidence:** Research sources are packaged and shown, but `Verdict` has no citation or claim-source field (`src/research/service.py:327-406`, `src/judges/schemas.py:32-66`).

**Founder harm:** A founder cannot tell which factual claim came from which source, whether a source was stale, or whether a judge ignored it.

### 9. Quality evaluation is broad in invariants and thin in real founder outcomes

**Why critical:** Guardrails can make unreliable advice look polished.

**Evidence:** Verification checks schema, alignment, overlap, and movement (`src/verification/`). The golden set and tracked baseline directory each contain 12 ideas, but the default quick Tier 1 run evaluates only three. Quality audits are DeepSeek-graded, the human-label file is empty, and `evals/README.md:59` is stale when it calls the baselines a three-item set (`evals/dataset/golden_ideas.jsonl`, `evals/dataset/baselines/latest/`, `evals/run_eval.py:82-87`, `evals/README.md:129-174`, `evals/results/human_labels.jsonl`).

**Founder harm:** Gavel can know that all five judges spoke without knowing whether the next experiment was the best use of a founder's week.

## 6. Opportunity Backlog

This is intentionally short. Every item compounds an existing Gavel object.

| Rank | Opportunity | User problem | Why this stack makes it cheap or hard | Proposed AI behavior | Value hypothesis | Risk | Effort | Priority | Phase |
|---:|---|---|---|---|---|---|---|---|---|
| 1 | Evidence-first decision hierarchy | Founder sees grade before proof plan | Cheap: synthesis already has priority, problems, evidence asks, experiment | Reorder and rewrite existing output so claim, evidence state, proof bar, and experiment are primary; scores become advanced metadata | More founders open or create the recommended experiment instead of rereading judges | Reduced entertainment/scanability | M | P0 | 1 |
| 2 | Complete Run-to-Case handoff | Full panel actions are generated but absent from the completed Run | Cheap: endpoint, selector, and persistence handlers already exist | Mount the full handoff selector on Run, merge the single-experiment CTA, and use latest completed run on Judges/Reviews | More proof asks become Case work without route hunting | Duplicate or overwhelming actions | S | P0 | 1 |
| 3 | Durable AI action proposals | Coach, weekly review, and assumption extraction end as text | Cheap: Case CRUD and mutation patterns exist | Return typed proposals for assumptions, experiment updates, evidence targets, and worksheet patches with accept/edit/reject | More AI calls produce a saved next step in the same session | Over-writing founder intent | M | P0 | 2 |
| 4 | Belief update object | Re-runs show score movement, not learning | Moderate: versioning, evidence links, and run lineage exist; new schema/UI needed | Compare prior claim/evidence state with new state and explain strengthened/weakened/unchanged/reframed | Founders can state what they learned and why | Model overclaims causality | L | P0 | 3 |
| 5 | Structured falsification planner | Suggested tests are useful but not prioritized across assumptions | Cheap: assumption and experiment schemas already exist | Rank top assumptions by consequence, uncertainty, and cheapest decisive test; generate one thresholded experiment | Shorter time to first disconfirming signal | False precision in ranking | M | P1 | 3 |
| 6 | Claim-level research trace | Sources do not prove individual judge claims | Harder: needs citation schema and source-span handling | Attach source IDs and quoted support to factual claims; mark unsupported/time-sensitive claims | Higher trust and faster source checking | Citation mismatch, stale pages | L | P1 | 3 |
| 7 | Stage-aware operating review | Generic coach does not use cadence or founder constraints | Moderate: complete workspace snapshot exists | At trigger points, propose the smallest stage-appropriate action and explain why now | Higher weekly return and experiment completion | Nagging or premature automation | M | P1 | 4 |
| 8 | Compounding memory without grades | Prior work is opaque and score-led | Moderate: memory and lineage already exist | Retrieve recurring unresolved claims, accepted proof bars, and outcomes; show what context was used | Less repeated advice and visible learning across runs | Incorrect cross-idea transfer | L | P1 | 4 |
| 9 | Trust/eval harness for proof quality | Format reliability masks weak advice | Moderate: eval runner, graders, metrics, and verification exist | Score citation support, proof-bar specificity, evidence-state correctness, counterfactual consistency, and experiment feasibility | Safer prompt/model changes and less theater | Meta-grader bias | L | P0 | 5 |

Backlog exclusions:

- No generic chat. Existing objects should be the interaction boundary.
- No automatic evidence status change without founder confirmation.
- No autonomous outreach or experiments. Gavel should design and track the work, not impersonate customers.
- No new judge role until existing lenses show distinct, measured value.

## 7. Five Implementation Phases (working plan)

### Phase 1 — Fix what already ships (no new AI surface)

**Goal**

Make the shipped review tell the truth about uncertainty and point to the next proof step before it shows model judgment.

**In scope**

- Demote numeric score, average, radar, and delta surfaces. Keep fields in API/storage for compatibility.
- Reorder completed Review around highest priority → proof bar → recommended experiment → strengths/risks → lens detail.
- Replace "improved/declined" score copy with changed/new/unchanged concern language derivable from existing verdict text. Use `unknown` when the relationship cannot be established; do not claim `resolved` before Phase 3 evidence links exist.
- Rewrite moderator rules so GO/ITERATE/NO-GO is evidence-aware and NO-GO requires a confirmed contradiction or infeasible constraint, not two low grades.
- Rename or separate Case evidence state, panel agreement, and run confidence.
- Fix persona rubric defects, especially competitor replication direction and engineer novelty assumptions.
- Stop appeal UI from labeling evidence met solely from a score increase; use neutral "judge changed/unchanged" until Phase 3.
- Forward the already-collected experiment context into appeal judge and synthesis prompts; today it is persisted but ignored by the model.
- Compress debate to one dissent pass by default or skip rounds with no new claim; retain configuration for evaluation.
- Fix current wiring gaps where coach/weekly output is generated but not rendered on child Case routes.
- Mount the full handoff selector on completed Run, merge it with the one-experiment CTA, and make Judges/Reviews use the latest completed run.
- Distinguish research `not requested / policy skipped / unavailable / no findings` and align or clearly explain the different roast-search and competitor-scan gates.
- Explain in Settings whether project memory is using semantic retrieval or recency fallback.
- Update README/PRODUCT language to distinguish "specific enough to critique" from evidence-ready.

**Out of scope**

- New AI endpoints.
- New persistent belief-update schema.
- Autonomous writes into Case.
- Full score removal from `Verdict`.
- New model providers or agent framework.

**Dependencies on prior phases**

None. Capture baseline funnel and latency data before changing the hierarchy.

**Suggested success metrics**

- Share of completed reviews that open or save the recommended experiment.
- Median time from review completion to first Case action.
- Share of founders who can identify the top proof bar in a short usability task.
- Fewer review sessions ending after only reading score/judge surfaces.
- Debate/re-vote latency and cost per completed actionable handoff.

**Open questions before build**

- Is any founder segment using scores as a meaningful scan aid, or only as entertainment?
- Should per-lens stance remain visible as `blocked / needs proof / supported`, or be omitted from the summary?
- What confirmed conditions justify NO-GO for an early-stage idea?
- Can debate be reduced to one dissent pass without reducing unique concerns in the eval set?
- Should Run lead with one recommended experiment and place the remaining handoff behind expansion, or show a ranked multi-select immediately?

**Exit criteria**

- No primary web route uses average score or score delta as the headline for progress.
- The first actionable element after a completed decision is the proof step, not the score strip.
- Moderator output can distinguish missing proof from contradictory proof.
- Appeal prompts receive the experiment ID, changed assumption, and artifact links already collected by the UI/API.
- Existing coach/weekly actions display their output on every route where they can be triggered.
- Completed Run exposes all generated handoff items, and failed/cancelled runs cannot hide the latest completed handoff.
- Requested-but-skipped research and recency-only memory are visible product states rather than silent fallbacks.
- Prompt and E2E tests enforce the new hierarchy and terminology.

### Phase 2 — Make AI write into the product loop

**Goal**

Turn existing AI advice into founder-approved, durable Case state without copy-paste.

**In scope**

- Add a direct workbench trigger for existing assumption extraction with bulk accept/edit/reject.
- Return typed action proposals from coach and weekly review using existing assumption, experiment, and worksheet patch shapes.
- Allow one-click conversion of a proof ask into a linked experiment threshold or assumption disconfirming criterion.
- Preserve interview question sets with the interview draft or planned interview rather than session-only storage.
- Make interview summary links explicit proposals for support/contradiction review, not silent validation.
- Ensure competitor scan evidence candidates carry source URL/title/date into saved evidence.
- Record provenance on AI-created or AI-revised state: assist type, source run/evidence IDs, founder confirmation.
- Record provider, model, and prompt version with AI-created or AI-revised state so later comparisons are interpretable.
- Fix handoff semantics so an evidence target is not represented as a generic planned experiment without method and threshold.

**Out of scope**

- Automatic acceptance of AI proposals.
- New autonomous agent.
- Cross-workspace personalization.
- Belief-update generation across versions.

**Dependencies on prior phases**

- Phase 1 terminology for evidence state and proof bars.
- Stable existing CRUD contracts and dedupe behavior.

**Suggested success metrics**

- Accepted AI proposal rate, segmented by assist type.
- Share of assist calls that produce a durable object in the same session.
- Edit distance between proposal and saved object, used as a quality signal rather than a vanity metric.
- Experiment completion rate for handoff-created versus manually created experiments.
- Reduction in duplicate assumptions/evidence targets.

**Open questions before build**

- Which proposals should support bulk acceptance, and which require one-at-a-time review?
- Is an evidence target best stored as an experiment threshold, an assumption criterion, or both with a link? **Default for this phase:** store it as an assumption criterion plus a linked experiment threshold when a method exists; do not add a standalone evidence-target table.
- What provenance must remain visible to preserve trust without clutter?
- How should rejected AI proposals inform future suggestions, if at all?

**Exit criteria**

- Every existing assist either has an intentional ephemeral role or a clear accept/edit/reject path into Case.
- Assumption extraction is usable in the web workbench.
- Coach and weekly review can create at least one typed next action without manual re-entry.
- Saved AI-assisted state is attributable and reversible.

### Phase 3 — Add high-leverage AI extensions

**Goal**

Add only the missing intelligence required to show real belief change and choose the cheapest decisive next test.

**In scope**

- Add a belief-update object tied to assumption, evidence, experiment, worksheet version, and run IDs.
- Generate `strengthened / weakened / unchanged / reframed` updates only when cited new state supports the change.
- Add a falsification planner that ranks current assumptions by consequence, uncertainty, and testability, then proposes one experiment.
- Add claim-level citations for research-backed judge and synthesis claims.
- Add support-direction classification for mapped evidence: supports, contradicts, mixed, irrelevant, with rationale.
- Replace version "score improvement" with resolved risks, new risks, unchanged blockers, evidence added, and decision changed.
- Use the existing structured appeal context in criterion-to-artifact evaluation instead of merely persisting it.
- Define deterministic eligibility guards for later proactive triggers, such as meaningful new evidence, a completed experiment, or a changed worksheet version.

**Out of scope**

- General web research reports.
- Predictive startup-success scoring.
- Fully autonomous research agents.
- More judges or unrestricted chat.

**Dependencies on prior phases**

- Phase 1 evidence-first hierarchy.
- Phase 2 typed state proposals, provenance, and links.

**Suggested success metrics**

- Percentage of re-runs with at least one evidence-cited belief update.
- Human agreement with AI support/contradiction classification.
- Time from risky assumption selection to thresholded experiment creation.
- Percentage of appeal outcomes with an inspectable criterion-to-artifact match.
- Founder-reported clarity on "what changed and why" after a re-run.

**Open questions before build**

- Should belief updates be immutable events or the latest state plus audit trail? **Default:** immutable update events with a derived latest state, so evidence history is never overwritten.
- What minimum evidence warrants `strengthened` versus `supported`?
- How should conflicting evidence be represented without collapsing it into a single status?
- What citation granularity is feasible across Tavily responses and saved evidence?

**Exit criteria**

- A re-run can explain change without using any numeric score.
- Every generated belief update cites the exact new evidence or version change.
- The top experiment is tied to a ranked assumption and pre-committed threshold.
- Appeal success no longer depends on score movement.

### Phase 4 — Personalization, automation, and compounding memory

**Goal**

Reduce babysitting while keeping the founder in control, and make Gavel improve from the founder's accumulated evidence rather than accumulated grades.

**In scope**

- Stage-aware coach behavior based on active experiment, stale assumptions, evidence gaps, founder constraints, and prior accepted/rejected proposals.
- Event-triggered reviews after experiment completion, meaningful evidence addition, or worksheet revision.
- Optional scheduled weekly review that opens with changed state and proposes one action.
- Memory summaries centered on unresolved/resolved claims, proof bars, evidence outcomes, and recurring blind spots.
- Cross-run and, with explicit consent, cross-idea insights such as repeated ICP ambiguity or channel assumptions.
- Personalize experiment effort and method to founder budget, time, access, business model, and risk tolerance.
- Explain memory use: which prior run/evidence influenced the recommendation.

**Out of scope**

- Automatic external messaging, scraping, purchases, or experiment execution.
- Silent state changes.
- Team/enterprise workflow unless separately validated.
- Personality simulation for judges.

**Dependencies on prior phases**

- Typed, attributable state from Phase 2.
- Belief updates and evidence links from Phase 3.
- Phase 3 grounding rules and deterministic trigger guards. Phase 5 later calibrates their thresholds.

**Suggested success metrics**

- Weekly return rate among founders with an active experiment.
- Percentage of triggered reviews that result in an accepted next action.
- Reduction in repeated proof asks already satisfied in prior runs.
- Median age of the highest-risk untested assumption.
- Founder overrides of personalized effort/method recommendations.

**Open questions before build**

- What founder constraints are worth explicitly collecting?
- Which events justify proactive AI versus a deterministic notification?
- What memory should be workspace-only by default?
- How should Gavel forget or quarantine a wrong prior inference?

**Exit criteria**

- Recommendations demonstrably change with stage, constraints, and prior outcomes.
- Recurring reviews summarize state changes, not generic encouragement.
- Memory influence is inspectable and can be excluded by the founder.
- Automation never mutates belief or evidence state without confirmation.

### Phase 5 — Trust, eval, and anti-theater hardening

**Goal**

Prove that Gavel's advice is grounded, specific, stable enough to act on, and worth its cost. Remove any remaining ceremony that does not improve founder decisions.

**In scope**

- Expand eval cases across business model, stage, evidence quality, contradictory evidence, and adversarial input.
- Add human-labeled criteria for best next decision, proof-bar specificity, source support, evidence-direction correctness, and experiment feasibility.
- Test counterfactual consistency: changing only new evidence should change only relevant beliefs.
- Calibrate evidence-state and confidence language against human reviewers.
- Evaluate one dissent pass versus multi-round debate and remove calls that do not improve unique actionable output.
- Track provider/model/prompt version with each run and belief update.
- Add claim-level unsupported/stale-source flags and empty-research states.
- Set latency/cost budgets per useful saved action, not per run.
- Decide whether hidden numeric scores provide predictive eval value; remove them from prompts/schemas if they do not.
- Harden prompt-injection, structured-output, cancellation, and provider fallback tests.

**Out of scope**

- Model fine-tuning before a sufficiently large labeled dataset.
- A public benchmark optimized for marketing.
- More observability chrome in the founder UI.
- "AI confidence" percentages without calibration evidence.

**Dependencies on prior phases**

- Stable primary success objects and belief-update schema.
- Provenance and model/prompt versioning.
- Enough real, consented examples for evaluation.

**Suggested success metrics**

- Human agreement on evidence-direction and top proof step.
- Unsupported factual claim rate.
- Proof asks with a measurable artifact and threshold.
- Recommendation stability under irrelevant wording changes.
- Relevant sensitivity when contradictory evidence is added.
- Cost and latency per accepted/saved action.
- Rate of degraded output reaching founder-facing surfaces.

**Open questions before build**

- Who supplies expert labels, and how are disagreements adjudicated?
- What failure rate is acceptable for a high-stakes NO-GO or contradicted label?
- Do hidden scores detect regressions better than qualitative invariants?
- Which local-model quality floor is required for each assist?

**Exit criteria**

- Eval coverage represents real founder stages and evidence conditions, not only clean idea briefs.
- High-stakes claims are traceable to founder evidence or named external sources.
- Debate/re-vote survives only if it measurably improves selected next actions.
- Remaining numeric scores are either justified as internal eval signals or removed through a compatible migration.
- Product language no longer implies calibrated certainty Gavel cannot support.

## 8. 90-Day Bet

**Theme: From grade to belief update.**

The bet to validate is that founders return to Gavel when it reliably tells them what to test next and remembers what the result changed, not merely because five models judged them.

This 90-day cut assumes a small dedicated team of roughly two product engineers plus a product/design lead. With one engineer, stop after Phase 3 and run Phase 5 evaluation continuously rather than piloting Phase 4.

### Days 0-30

Land Phase 1 and establish the Phase 5 baseline:

- demote scores and deltas in the web hierarchy;
- put proof step and experiment first;
- put the full handoff on completed Run and fix latest-completed selection on Judges/Reviews;
- correct moderator/readiness/confidence language;
- fix persona rubric defects and route-level dead outputs;
- expose research and memory fallback modes instead of silently degrading;
- default debate to the smallest useful dissent pass;
- instrument review → Case action, experiment open/save, and latency/cost;
- capture baseline eval output on a broader frozen case set.

Expected outcome: Gavel stops presenting model movement as founder progress.

### Days 31-60

Land Phase 2 and the smallest Phase 3 core:

- typed accept/edit/reject proposals for assumptions, coach actions, weekly actions, and handoff;
- provenance and reversible writeback;
- evidence support-direction proposal;
- first belief-update schema and version comparison without averages;
- structured appeal artifacts.

Expected outcome: most valuable AI calls end in durable, reviewable Case state.

### Days 61-90

Complete Phase 3, pilot Phase 4, and harden with Phase 5:

- falsification planner;
- research claim citations;
- stage-aware review triggers and inspectable memory;
- human-labeled quality evaluation;
- one-pass versus multi-round debate decision;
- final decision on internal-only scores.

Expected outcome: a founder can move from new evidence to an explicit belief update and next test, while Gavel can show why the recommendation is trustworthy.

The 90-day product outcome should be behavioral: founders with an active idea return weekly, complete experiments, log evidence, and make an explicit revise/proceed/stop decision. It should not be "more AI calls," "higher average scores," or "more debate watched."

## 9. Anti-Roadmap

### More judges

Five lenses already require runtime overlap detection and up to two full retries to remain distinct (`src/judges/panel.py`, `src/verification/lens.py`). Add no legal, growth, design, or "contrarian" judge until a real founder decision is shown to be systematically missed.

### General startup chat

Chat dissolves the structured worksheet/evidence/experiment advantage and competes with generic AI tools. Add contextual actions on objects, not an empty conversation box.

### Startup success or funding probability

The code has no outcome dataset or calibration basis. A probability would turn existing score theater into a stronger false claim.

### Autonomous customer discovery

An AI agent cannot supply independent customer evidence by interviewing another model. It can plan outreach and process founder-collected notes, but should not synthesize fake demand.

### Autonomous outreach and experiment execution

Sending messages, buying ads, or recruiting participants introduces brand, consent, budget, and legal risk. Gavel's near-term job is to design and track the experiment.

### Pitch-deck and landing-page factory

These are easy to demo and weakly connected to the evidence loop. Generate an experiment asset only when a specific saved experiment requires it and its success threshold is set.

### Social roast sharing, leaderboards, and score badges

These optimize dunk entertainment and vanity comparison, both explicit anti-jobs (`PRODUCT.md:15`).

### DeepAgents parity

The production pipeline already provides predictable orchestration. An agent framework does not solve grounding, continuity, or calibration.

### Fine-tuning now

The current eval set is too small and the product success object is still changing. First collect accepted/rejected proposals, belief updates, and human judgments.

### Always-on broad web research

Research should answer a decision-relevant claim. More sources without claim traceability increase confidence theater and latency.

### Judge personality customization

Founders need different evidence standards by business model and stage, not cosmetic personas or harsher voices.

## 10. Appendix

### A. Notable prompt and schema excerpts

These excerpts are the highest-leverage evidence for Phase 1.

**Scores precede evidence in every judge rubric**

> "1-3: FAIL ... 4-6: CONDITIONAL ... 7-10: PASS"  
> `src/prompts/vc_judge_prompt.jinja2:15-18` and peer persona prompts

**The best current product contract**

> "Priority order: key_concern, recommended_fix, evidence_to_change_verdict, evidence_quality, then roast"  
> `src/prompts/judge_deliverables.jinja2:1-9`

**Re-vote changes belief from argument**

> "Only move if another judge introduced a NEW argument in the transcript..."  
> `src/prompts/revote_judge_prompt.jinja2:13-19`

**Moderator decision is vote-count-led**

> "Use GO when most judges are PASS..."  
> "Use NO-GO when two or more judges are FAIL..."  
> `src/prompts/moderator_node_prompt.jinja2:22-27`

**Moderator confidence is alignment**

> "confidence ... based on how aligned the judges were"  
> `src/prompts/moderator_node_prompt.jinja2:28-29`

**Speculative still runs**

> `can_run = level in ("speculative", "ready")`  
> `src/validation/readiness.py:104-116`

**Appeal evidence result is a score delta**

> positive delta → `Evidence met`; negative or unchanged non-PASS → `Not met`  
> `src/appeal/coaching.py:170-184`

**Lineage improvement is an average**

> average delta > 0 → `improved`; < 0 → `declined`  
> `web/src/lib/lineage/version-diff.ts:74-106`

**Confidence fallback is score ×10**

> judge scores are averaged by mapped dimension and multiplied by ten  
> `web/src/lib/confidence/confidence.ts:120-160`

### B. Evidence limits and unresolved research questions

No product analytics or founder-research corpus was found in the audited repository. Before treating behavioral hypotheses as facts, answer:

1. After a completed review, what do founders click first: score details, judge detail, proof bar, or experiment?
2. Can founders accurately explain what a 6 versus 7 means?
3. Does showing a low score increase useful validation work, abandonment, or pitch rewriting without evidence?
4. Which judge lenses produce unique accepted actions rather than duplicate concerns?
5. Does multi-round debate change the experiment founders choose?
6. Do appeal submissions contain real artifacts, links, and metrics, or mostly rebuttal prose?
7. How often are AI proposals accepted, edited, rejected, or ignored?
8. Which evidence mappings do founders later reverse?
9. Does semantic memory reduce repeated advice or introduce irrelevant transfer?
10. What is the weekly return pattern for workspaces with an active experiment?

Recommended research:

- 5-8 task-based sessions using the same idea with score-forward and evidence-forward Review variants;
- event instrumentation for review-to-action and assist-to-save funnels;
- blind expert ranking of generated proof asks and experiments;
- retrospective coding of 20-30 real runs for duplicate concerns, unsupported claims, and genuine belief updates.

### C. Phase 1 follow-up Agent prompt

> Use `docs/ai-product-review.md` as the source of truth. Implement only Phase 1. First inventory every founder-facing score, delta, confidence, and GO/ITERATE/NO-GO surface and map it to the existing proof-step objects that can replace its hierarchy. Preserve backend score fields for compatibility. Update moderator and persona prompts, completed-run hierarchy, full Run-to-Case handoff, latest-completed handoff selection, history/version language, Case route output wiring, research/memory fallback states, README copy, tests, and eval expectations. Do not add endpoints or a belief-update schema. Verify that the first completed-review action is the proof step, all generated handoff items are reachable there, and missing evidence is not presented as a calibrated low startup grade.

### D. Phase 2 follow-up Agent prompt

> Use `docs/ai-product-review.md` and the completed Phase 1 implementation as constraints. Implement only Phase 2. Add founder-approved accept/edit/reject writeback for existing assumption extraction, coach, weekly review, handoff evidence targets, interview planning, and evidence mapping. Reuse existing Case schemas and CRUD where semantically correct; add only minimal provenance needed for attribution and rollback. No autonomous acceptance, personalization, or new generative capability. Measure assist-to-saved-object conversion and preserve founder control.

### E. Phase 3 follow-up Agent prompt

> Use `docs/ai-product-review.md` and completed Phases 1-2. Implement only Phase 3. Design the smallest durable belief-update contract tied to existing assumptions, evidence, experiments, worksheet versions, and runs. Add evidence support-direction proposals, qualitative version comparison, structured appeal criterion matching, a one-experiment falsification planner, and claim-level research citations. Every belief change must cite state that changed. Do not add chat, more judges, or autonomous research.

### F. Phase 4 follow-up Agent prompt

> Use `docs/ai-product-review.md` and completed Phases 1-3. Implement only Phase 4. Make coaching and reviews stage-aware, event-triggered, constraint-aware, and memory-aware. Use accepted/rejected proposals, active experiments, belief updates, and unresolved proof bars. Add inspectable memory influence and optional weekly cadence. Never mutate evidence or belief state without explicit founder confirmation. Keep automation inside the existing Case loop.

### G. Phase 5 follow-up Agent prompt

> Use `docs/ai-product-review.md` and completed Phases 1-4. Implement only Phase 5. Expand the eval corpus and human-labeling workflow around evidence direction, proof specificity, citation support, experiment feasibility, counterfactual consistency, and decision usefulness. Compare one dissent pass with multi-round debate on accepted next actions, latency, and cost. Calibrate product language, harden injection/provider failures, and decide with evidence whether hidden scores remain useful for internal eval or should be removed through a compatible schema/data migration.

### H. Decision principles for later chats

1. New AI output must attach to an existing founder decision or durable object.
2. A model argument is not new market evidence.
3. Consensus among related models is not confidence in the business.
4. Missing evidence means unknown or needs proof, not automatically bad.
5. Every high-stakes recommendation needs provenance.
6. Founder confirmation is required before AI changes evidence or belief state.
7. Prefer one decisive experiment over a richer narrative.
8. Remove an AI call when it does not improve the founder's selected next action.
