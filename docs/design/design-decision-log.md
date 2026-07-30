# Design decision log

Locked decisions for the Gavel UI/UX program. Append-only; supersede with a new dated entry rather than rewriting history silently.

## 2026-07-28 — Phase 1 foundation lock

### D-001 Product context
- **Decision:** `PRODUCT.md` is the product authority.
- **Why:** Intent + Impeccable init require durable user/job/success/ethics before visual work.
- **Success:** Solo founder ships a tighter loop and uses Gavel weekly on real ideas.
- **A11y floor:** WCAG 2.2 AA on core routes (keyboard + visible focus required).

### D-002 Loop contract
- **Decision:** `docs/loop-contract.md` remains the UX loop authority (Case owns unfinished proof; AI job = falsification advice seeding Case).
- **Why:** Product value loop review already named the breaks; Phase 1 must not reopen vocabulary mid-redesign.
- **Founder-facing noun:** **review** (not roast). Schema wire key may remain `roast`.

### D-003 Visual world
- **Decision:** **Precision Workbench** is the visual authority (`DESIGN.md`).
- **Seed:** Impeccable direction key `314d0c80`, assigned index 3, user chose `assigned` after steer “Calm SaaS that still looks designed, not Notion-clone.”
- **Rejected directions (do not revive without explicit reopen):** Critique Wall; Award Neubrutalism; Evidence Ledger; Provenance Ribbon.
- **Anti-reference:** Path A Lean Notion warm paper (`[data-ui-shell-v2]` cream overrides), purple neon AI dark, gamified toys, cork/sticky cosplay, Bloomberg density, courtroom literalism.
- **Color strategy:** Restrained (cool zinc neutrals + sparse accent + semantic status only).
- **Type target:** Geist / Geist Mono (replace Plus Jakarta Sans + JetBrains Mono).

### D-004 Scope boundaries
- **In:** `web/` UX, tokens, components, routes, a11y, governance artifacts.
- **Out:** Backend pipeline rewrites, new judge roles, Streamlit parity, billing/auth/CRM.

### D-005 Provisional tokens
- **Decision:** `DESIGN.md` frontmatter tokens are provisional until Phase 2 lands them in `web/src/styles/tokens.css` and removes warm-paper shell overrides.
- **Why:** World lock precedes implementation; first build settles exact values.

### D-006 Phase 1 exit
- **Decision:** Phase 1 closed (confirmed 2026-07-28).
- **Authorities into Phase 2:** `docs/loop-contract.md` (UX loop) + `DESIGN.md` Precision Workbench (visual). No reopen of Path A warm paper without a new dated decision.

## 2026-07-28 — Phase 2 design system lock

### D-007 Tokens landed
- **Decision:** Precision Workbench tokens are live in `web/src/styles/tokens.css`. `DESIGN.md` frontmatter is no longer provisional (supersedes D-005).
- **Landed:** cool zinc paper `#f4f4f5` / paper-2 `#e4e4e7`; ink `#0a0a0b`; accent/CTA steel `#0c4a6e`; judge-pm `#6d28d9`; ink-based overlay shadows; Geist + Geist Mono via `geist` package.
- **Removed:** `[data-ui-shell-v2]` warm cream overrides; `data-ui-shell-v2` on `<html>`; `--ai-processing` purple; Plus Jakarta / JetBrains.
- **CTA model:** Primary buttons + `heatCtaClass` = ink fill; `--cta` reserved for sparse accent (nav selection, focus ring, links, `heat` badge).
- **Docs:** `docs/design/component-contracts.md`, `motion-system.md`, `content-and-voice-rules.md`.
- **Gates:** `npm run test:token-lint` + `npm run test:copy-lint` (wired into `test:unit`).

### D-008 Contrast spot-check (A-09)
- **Ink on paper / white on ink:** AA for body and UI chrome (near-black on zinc-100).
- **White on accent `#0c4a6e`:** AA for button/link labels on accent fills.
- **Accent on paper:** AA for emphasis text/links.
- **Watch:** `--ink-subtle` (`#71717a`) on paper is tertiary-only (captions/meta); do not use for body or sole status. Re-check any new tinted surfaces in Phase 3.
- **Primary button affordance (follow-up):** hover/press must use `--ink-hover` / `--ink-pressed`, not `--ink-muted` (too close to resting ink).
- **Reduced motion:** globals kill-switch unchanged; documented in `motion-system.md`.

### D-009 Phase 2 exit
- **Decision:** Phase 2 closed (2026-07-28).
- **Next:** Phase 3 surface redesign and alignment (`docs/ui-ux-master-plan.md`).

## 2026-07-28 — Phase 3 surface alignment

### D-010 Case-local heat verbs
- **Decision:** Expand the primary CTA allowlist with Case-only workbench labels: **Log interview**, **Add evidence**, **Start experiment**, **Continue experiment**, **Map competitors**.
- **Why:** Surface ownership already lets Case claim proof work as “what’s next”; forcing those actions onto the short cross-surface list either lied about the job or banned honest Case heat.
- **Scope:** Heat allowed on Case Validation only. Do not use these as ink heat on Run, Reviews, Ideas, or Pitch.

### D-011 Shell create is secondary
- **Decision:** App shell sidebar **New idea** uses `secondaryCtaClass` (bordered), not `heatCtaClass`.
- **Why:** Shell heat competed with every Operate surface’s page job (Ideas duplicate, Case workbench, Pitch Save, Reviews Start review).
- **Page-owned create heat:** Ideas header **New idea** / empty **Create your first idea**; Landing **Start free**.

### D-012 Case fold framing
- **Decision:** Do not revive unused `WorkspaceOverview` as a parallel Case home. Live Case fold = `ValidationPageChrome` next-step strip + `ValidationActionBar` (checklist `next_action` + one heat primary). Keep `NextStepHero` for Ideas rows / `/dev`.
- **Why:** One Case home; Overview was already off the live route.

### D-013 Phase 3 exit
- **Decision:** Phase 3 closed (2026-07-28). Surface CTA hierarchy, Case-local allowlist, Create/Pitch Save labels, Reviews handoff demotion, History empty CTA, and `/dev` Layer 2 gaps (WorkspaceNav, WorkspaceActionBar, ValidationActionBar, VersionComparison) are landed.
- **Report:** `docs/design/phase-3-copy-consistency-report.md`
- **Next:** Phase 4 resilience, accessibility, and verification hardening (`docs/ui-ux-master-plan.md`).

## 2026-07-28 — Phase 4 resilience and verification

### D-014 Offline = banner + retry
- **Decision:** Shell `OfflineBanner` uses `navigator.onLine` with honest copy, Reload retry, and Dismiss. No write queue / service worker in Phase 4.
- **Why:** Founders need clear unavailability, not sync architecture. SSE reconnect remains the run-stream recovery path.

### D-015 ErrorState shell
- **Decision:** Full-region load/query failures use `ErrorState` (`role="alert"` + Retry). Mutation failures stay on Sonner; field validation stays inline.
- **Gate:** `npm run test:state-lint` fails ad-hoc full-page fail alerts that bypass ErrorState.

### D-016 Visual + a11y CI lane
- **Decision:** Playwright `toHaveScreenshot` on `/dev` state panels (`@visual`); axe WCAG tags on Ideas/Case/Run (`@a11y`); named `@core` product-loop spec. PR grep includes `@(core|a11y|visual)`.
- **Why:** Catch regressions before merge without Chromatic/Percy SaaS.

### D-017 Phase 4 exit
- **Decision:** Phase 4 closed (2026-07-28).
- **Reports:** `docs/design/phase-4-resilience-report.md`, `docs/design/accessibility-compliance-pass.md`, `docs/design/accessibility-and-inclusion-matrix.md`
- **Next:** Phase 5a IA + surface craft, then Phase 5b governance.

## 2026-07-28 — Phase 5a IA + surface craft

### D-018 Case hub IA
- **Decision:** Case stays the ledger of truth. Assumptions / Evidence / Experiments / Interviews are **Case sub-routes** with secondary nav under Case — **not** global sidebar items.
- **Why:** Those destinations only exist inside one idea; global sidebar is cross-idea (Ideas). Loop contract: Case owns unfinished proof.
- **Routes:** `/validation` (Overview hub), `/validation/assumptions|evidence|experiments|interviews`.

### D-019 Dismissible menus
- **Decision:** Floating menus (Add…, MoreMenu, Advanced) use shared `Menu` with outside-click + Escape + close-on-select. Content `<details>` stay for inline disclosure.
- **Why:** Raw `<details>` popovers did not dismiss on background click.

### D-020 Actionable Case progress
- **Decision:** Replace static validation badge checklist with an actionable stage list (completed quiet; current focus + CTA).
- **Why:** Non-interactive chips read as decoration and competed with the Next step strip.

### D-021 Logo + landing climax
- **Decision:** Lightweight geometric Gavel mark (ink block + strike + steel accent). Landing verdict visual is a calm climax card (verdict / why / primary CTA), not a tilted admin form mock.

### D-022 Judge chrome quieting
- **Decision:** Judge identity = small color dot + ink labels. Stance/FAIL stamps use paper + status text. Compact columns show concern + proof; Fix / critique / before-debate under Full read.
- **Why:** Loud multicolor borders and dense columns fought scanability.

### D-023 Phase 5a scope vs 5b
- **Decision:** Phase 5a = this IA + craft pass. Phase 5b = governance / handoff freeze from the master plan.
- **Next:** Phase 5b after 5a lands.

### D-024 Review decision dashboard
- **Decision:** `/run/[runId]` uses one canonical decision-dashboard hierarchy across all run states.
- **Why:** Founders need decision, reason, consensus, blocker, and next proof step before detailed judge reasoning.
- **Retired:** `panel-first` / `iterate-first` fold variants and `?fold=` maintainer override.
- **Preserved:** Case owns unfinished proof; one primary CTA; progressive judge and transcript disclosure.