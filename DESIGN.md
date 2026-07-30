---
name: Gavel
description: Precision Workbench — calm designed SaaS for founder idea validation
colors:
  ink: "#0a0a0b"
  ink-muted: "#3f3f46"
  ink-subtle: "#52525b"
  on-ink: "#ffffff"
  ink-hover: "#27272a"
  ink-pressed: "#000000"
  paper: "#f4f4f5"
  paper-2: "#e4e4e7"
  surface: "#ffffff"
  rule: "#d4d4d8"
  rule-strong: "#a1a1aa"
  accent: "#0c4a6e"
  accent-fg: "#ffffff"
  pass: "#15803d"
  fail: "#b91c1c"
  conditional: "#a16207"
  info: "#0369a1"
  status-untested: "#71717a"
  status-testing: "#0369a1"
  status-supported: "#15803d"
  status-contradicted: "#b91c1c"
  status-retired: "#a1a1aa"
  judge-vc: "#b45309"
  judge-engineer: "#0369a1"
  judge-pm: "#6d28d9"
  judge-customer: "#0f766e"
  judge-competitor: "#9f1239"
  judge-moderator: "#0a0a0b"
typography:
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.3
  headline:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.2
  display:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.15
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.01em"
  mono:
    fontFamily: "Geist Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  none: "0px"
  sm: "6px"
  md: "8px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  "2xl": "48px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.ink-hover}"
    textColor: "{colors.surface}"
  button-primary-active:
    backgroundColor: "{colors.ink-pressed}"
    textColor: "{colors.surface}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
    height: "40px"
  button-accent:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-fg}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
    height: "40px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
    height: "40px"
---

# Design System: Gavel

<!-- impeccable:design-schema 1 -->
<!-- Direction seed: Precision Workbench · key 314d0c80 · assigned index 3 · locked 2026-07-28 -->
<!-- Tokens landed in web/src/styles/tokens.css (Phase 2, 2026-07-28) -->

## Overview

**Creative North Star: "Precision Workbench"**

Gavel’s visual system is calm, optical product UI for an operator tool. It should feel like software a founder trusts when logging real experiments at a desk — by day and at night — not like a document template, a roast theater, or a vibecoded Notion clone.

The system is **Restrained**: cool neutrals carry almost all surface area; one accent and semantic status colors appear only where they earn attention (primary actions, selection, verdicts, assumption lifecycle). Hierarchy comes from type weight, spacing, and hairline structure, not cards-on-cards or decorative texture.

**Rejected (anti-reference):** Path A warm cream paper / Lean Notion; purple neon AI dark; gamified / toy metaphors; cork-board or sticky-note cosplay; dense Bloomberg terminal chrome; courtroom / gavel literalism.

**Key Characteristics:**
- Cool zinc neutrals, never warm cream
- One family (Geist) for UI + mono for scores/IDs
- Flat surfaces by default; elevation only for overlays
- One primary job and one primary CTA per surface
- Semantic color is status truth, not decoration

## Colors

Cool zinc neutrals with ink-forward actions. Accent is a deep sky steel used sparingly for emphasis links and secondary highlights; primary buttons prefer ink for authority.

### Primary
- **Ink** (#0a0a0b): Primary buttons, strongest text, moderator lens, key chrome.
- **Accent Steel** (#0c4a6e): Sparse emphasis (text links, selected nav, secondary highlight). Not a page wash.

### Semantic
- **Pass / Supported** (#15803d), **Fail / Contradicted** (#b91c1c), **Conditional** (#a16207), **Info / Testing** (#0369a1): Verdict and assumption lifecycle only.
- **Judge lenses:** VC amber, Engineer blue, PM violet, Customer teal, Competitor rose, Moderator ink — identity chips only, never full-bleed backgrounds. Competitor rose is deliberately distinct from fail crimson.

### Neutral
- **Paper** (#f4f4f5): App ground (cool zinc-100).
- **Paper-2** (#e4e4e7): Nested wells, sidebar/panel differentiation.
- **Surface** (#ffffff): Content panels and inputs.
- **Rule** (#d4d4d8) / **Rule-strong** (#a1a1aa): Hairline structure.
- **Ink-muted / Ink-subtle**: Secondary and tertiary text.

### Named Rules
**The Cool Ground Rule.** Never use warm cream, parchment, or ivory as app ground. If a mock looks “Notion-like,” it fails.
**The One Accent Rule.** Accent + semantic colors together should stay well under ~15% of any viewport. Rarity is the point.
**The Status Honesty Rule.** Green/red/amber mean evidence state or verdict — never marketing flourish.

## Typography

**UI Font:** Geist (fallback: ui-sans-serif, system-ui, sans-serif)  
**Mono Font:** Geist Mono (fallback: ui-monospace, Menlo, monospace)  
**Incumbent (replaced Phase 2):** `Plus_Jakarta_Sans` + `JetBrains_Mono` — migrated to Geist / Geist Mono in `web/src/app/layout.tsx`.

**Character:** One optical grotesk for the whole product. No display serif pairing. Mono is for scores, IDs, timestamps, and compact metrics only.

### Hierarchy (Operate fixed rem scale)
- **Display** (600, 2.25rem / 36px): Marketing hero only (`/`). Not used inside the workbench.
- **Headline** (600, 1.75rem / 28px): Rare page titles.
- **Title** (600, 1.375rem / 22px): Section headings in-app.
- **Body** (400, 1rem / 16px): Default reading and forms. Prose measure ~65–75ch where applicable.
- **Label** (500, 0.8125rem / 13px): Meta, table headers, nav.
- **Caption** (400, 0.75rem / 12px): Timestamps, helper.

### Named Rules
**The Product Type Rule.** No fluid clamp headings inside authenticated surfaces. No decorative italics for “personality.”

## Layout

- **Shell:** Sidebar desktop + bottom nav mobile (app shell v2). Content column readable; avoid full-bleed marketing layouts inside the workbench.
- **Rhythm:** 8px base (`spacing.sm`). Prefer `8 / 16 / 24 / 32 / 48`.
- **Density:** Operate-medium — enough air to scan, tight enough to log experiments quickly.
- **Disclosure staging (Precision Workbench):** mid altitude = lists/status (Ideas, History); close range = full Case/Worksheet tooling; do not dump every control into list views.
- **Responsive:** Structural collapse (sidebar → bottom nav, tables → stacked rows). Not fluid display type.

## Elevation & Depth

Flat by default. Depth is tonal (paper → surface → paper-2), not shadow stacks.

### Shadow Vocabulary
- **Overlay** (`0 1px 2px rgb(10 10 11 / 0.06), 0 8px 24px rgb(10 10 11 / 0.08)`): Dialogs, popovers, toasts only.
- **Optional highlight:** Avoid on resting content cards.

### Named Rules
**The Flat-By-Default Rule.** If a surface is not floating above the page (modal/toast/popover), it gets no drop shadow.

## Shapes

- **Radius:** 6–8px for controls and panels (`rounded.sm` / `rounded.md`). No pill-everything.
- **Borders:** 1px hairlines in `rule` / `rule-strong`. Prefer border + tone over shadow for containment.
- **Geometry:** Rectilinear workbench. No sticker clusters, no floating badge piles in the hero or Case fold.

## Components

Character: refined and restrained. Familiar affordances; optical polish.

### Buttons
- **Shape:** 6px radius, min height 40px (44px touch on mobile targets).
- **Primary:** Ink fill, white label (`text-on-ink` / `--on-ink`). Never `text-card` on ink fills (Links inherit body ink and labels disappear). Hover uses `--ink-hover`; active uses `--ink-pressed`.
- **Accent:** Accent steel sparingly when ink primary already exists on-screen and a second emphasis is required.
- **Secondary / Ghost:** Surface or transparent with rule border; ink label.
- **States:** default, hover, active, focus-visible, disabled, loading — all required.

### Inputs
- Surface fill, rule border, 40px height, visible focus ring (ink or accent at 2px, offset).
- Error: fail border + text; never color alone.

### Cards / Containers
- Prefer bordered surface or tonal wells over shadowed cards.
- Case “next proof” block may use a stronger rule or paper-2 well — one signature moment per surface, not many.

### Badges / Status
- Pill only for true status chips; use semantic colors at AA contrast on paper/surface.
- Judge lenses: small labeled chips, not large colored panels.

### Navigation
- Quiet. Current item = ink weight + accent indicator, not loud fills.
- Mobile bottom nav: same labels as desktop IA.

### Feedback
- Toasts/overlays use Overlay elevation.
- Skeletons for loading content regions; avoid centered spinners as the only feedback.
- Empty states teach the next action in product vocabulary (Case, proof, review).

## Do's and Don'ts

### Do
- Answer “what can I do here / why now / what’s next” above the fold on every core route.
- Keep Case as the ledger of unfinished proof; route Run/Reviews there.
- Use cool zinc grounds and ink-forward primary actions.
- Ship every interactive component with the full state matrix.
- Prefer hairlines and typography for hierarchy.

### Don't
- Don’t use warm cream / parchment grounds or Notion-like document chrome.
- Don’t decorate with purple glow, neon, glassmorphism, or multi-layer shadow stacks.
- Don’t invent a second “home” for next actions outside Case.
- Don’t use roast theater styling; founder-facing noun is **review**.
- Don’t treat semantic greens/reds as brand decoration.
- Don’t add gamified streaks, toys, or metaphor cosplay that fights Operate clarity.
