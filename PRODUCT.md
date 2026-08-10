# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: solo / early founders iterating **one** idea this week, usually under time pressure, often on a laptop between other founder work.

Job: know the single highest-impact proof step, do that step in Case, revise the pitch, re-run, and see whether the idea got stronger.

Anti-jobs: model dashboards, vanity scores, social share, enterprise observability chrome, dunk-for-entertainment.

## Product Purpose

Gavel is a founder workbench for stress-testing startup ideas. Capture a structured Idea Validation Worksheet, log assumptions and evidence on Case, and run a five-lens review only when a readiness gate says the pitch is specific enough to critique. That is not the same as evidence-ready: speculative pitches can still run with clear risk. Verdicts become falsifiable next steps on Case (proof step and experiment first), not a one-shot roast show or vanity score dashboard.

Success (90-day product outcome, confirmed 2026-07-28): a solo founder ships a tighter evidence → review → proof → revise loop and uses Gavel weekly on real ideas.

## Positioning

**Validate first. Five AI judges when you're ready. Zero sugarcoating.**

Meaningfully different mechanism: five independent lenses (VC, engineer, PM, customer, competitor) debate and synthesize a GO / ITERATE / NO-GO with proof asks that seed Case. GO means no known blocker to the next bounded step; NO-GO requires a confirmed contradiction or infeasible constraint. The AI job is **falsification advice that seeds Case**, not roast entertainment or startup grading.

Authoritative unfinished work lives on Case Validation. Run and Reviews route there; they do not host a second copy of the weekly experiment.

## Operating Context

Core loop (authoritative: `docs/loop-contract.md`):

Draft worksheet → Case (one next validation step) → log assumptions / evidence / experiments → pass readiness → Judges review → decision + proof step + experiment → handoff into Case → run the experiment / log proof → revise worksheet → re-run → see concern changes vs prior version.

Surfaces in scope for the UI/UX program: Landing, Ideas, Create, Case/Validation, Pitch/Worksheet, Reviews, Run, History, Settings, Dev gallery. Streamlit is reference-only and out of redesign scope.

## Capabilities and Constraints

Confirmed:

- Next.js frontend under `web/` (primary product UI)
- FastAPI backend; local Ollama or cloud LLM providers
- Structured worksheet, validation ledger, readiness gate, five-judge pipeline with debate/re-vote, appeal, post-roast handoff, versioned worksheet + linked runs
- Founder-facing copy prefers **review** over **roast**; schema wire key may remain `roast`

Constraints for this design program (`docs/ui-ux-master-plan.md`):

- In scope: UX strategy, IA, design system, component contracts, route quality, a11y, governance
- Out of scope: backend pipeline rewrites, new AI judge roles, Streamlit parity redesign, billing/auth/CRM

Open / transitional (do not invent around these in UI):

- Post-v1 depth (score demotion, belief-update objects, assist writeback) — see `docs/product-value-loop-review.md` Verdict
- Schema/SSE wire key may remain `roast`; founder-facing copy uses **review**

## Brand Commitments

- Product name: **Gavel**
- Tagline posture: validate first; judges when ready; no sugarcoating
- Visual world: **Precision Workbench** (locked 2026-07-28). Optical product-UI craft for operator tools: cool near-white / soft gray grounds, hairline structure, one restrained accent, no document-paper metaphor. Incumbent Path A “Lean Notion” warm paper is anti-reference. Do not regress to cream paper, Notion-clone chrome, neon AI dark, or decorative metaphor cosplay.

## Evidence on Hand

- Live product + docs: README, loop contract, product value loop review, frontend specs, UX simplification / realignment plans
- Token and shell implementation in `web/src/styles/tokens.css`, app shell v2, `web/src/ui/*`, feature surfaces under `web/src/features/*`
- `/dev` gallery and `web/scripts/test-ux-polish.mjs` for copy/CTA discipline
- No fabricated testimonials, customers, or benchmarks; do not invent them in marketing or UI copy

## Product Principles

1. **One next proof step** beats five competing CTAs.
2. **Case is the ledger of truth**; reviews diagnose, Case records learning.
3. **Falsifiability over theater** — concern → fix → proof bar; wit is optional.
4. **Make intent visible** — every surface answers what I can do, why now, what’s next.
5. **Ethical defaults** — no dark patterns; honest readiness; trust metrics that reward real evidence, not form-filling.

## Accessibility & Inclusion

Floor locked for Phase 1 (default accepted 2026-07-28; confirm/raise later if needed): **WCAG 2.2 AA** on core routes, including keyboard operability and visible focus. Design for real conditions: small screens, interruption, stress, and assistive tech.
