# Phase 1 baseline audit

Date: 2026-07-28  
Authority: `PRODUCT.md`, `DESIGN.md` (Precision Workbench), `docs/loop-contract.md`, `docs/design/design-decision-log.md`  
Supersedes: Path A “Lean Notion / warm paper” recommendation in `docs/specs/frontend-uiux-audit.md` §A (that audit’s **issue inventory** remains useful; its **visual direction** does not).

Scoring: 1–5 against Precision Workbench + Intent principles (job clarity, hierarchy, states, a11y, consistency). Severity: **S0** blocker · **S1** high · **S2** medium · **S3** low.

---

## 1) Route baseline

| Route | Job | Score | Top issues | Sev | Owner |
| --- | --- | ---: | --- | --- | --- |
| `/` | Enter product | 3 | Redirect/front-door ambiguity for new vs returning | S2 | Product |
| `/workspaces` | Pick/create idea | 4 | Missing error retry; focus mostly global | S2 | Frontend |
| `/workspaces/new` | First save | 4 | Copy leaks; mobile next/validation gaps | S3 | Frontend |
| `/workspaces/[id]` Overview | What next? | **2** | Next step buried; competing CTAs | **S1** | Frontend |
| `…/validation` Case | Log proof | **2** | Kanban a11y; monolith; missing nav consistency | **S1** | Frontend |
| `…/worksheet` Pitch | Edit/version | 4 | Silent query errors; small sharpen targets | S3 | Frontend |
| `…/judges` Reviews | Launch review | 4 | Token drift classes; error/handoff gaps | S2 | Frontend |
| `/run/[runId]` | Decide + route to Case | 4 | Fold-order noise; roast copy leaks; SSE disconnect UX | S2 | Frontend |
| `/history` | Resume lineage | 4 | Retry gaps; small targets; dead code branches | S3 | Frontend |
| `/settings` | Advanced defaults | 4 | Roast copy; padding inconsistency | S3 | Frontend |
| `/dev` | State harness | **2** | Stale copy; missing signature components/states | **S1** | Frontend |

**Visual-system debt (all routes):** incumbent warm-paper shell + Plus Jakarta vs Precision Workbench (cool zinc + Geist). Treat as **S1 program debt** owned by Phase 2 token lock, not per-route polish.

---

## 2) Component state coverage baseline

Legend: **Y** covered in `/dev` · **P** partial · **N** missing · **—** N/A

### Layer 1 — Primitives (`web/src/ui/*`)

| Component | default | hover | focus | active | disabled | loading | error | empty | `/dev` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Button | Y | Y | Y | N | Y | P | — | — | Y |
| Input | Y | Y | Y | — | Y | — | P | — | Y |
| Textarea | Y | Y | Y | — | Y | — | P | — | Y |
| Select | Y | Y | Y | — | Y | — | P | — | Y |
| Switch | Y | Y | Y | — | Y | — | — | — | Y |
| Slider | Y | Y | Y | — | Y | — | — | — | Y |
| Card | Y | — | — | — | — | — | — | — | Y |
| Badge | Y | — | — | — | — | — | — | — | Y |
| Dialog | Y | — | Y | — | — | — | — | — | Y |
| Tooltip | Y | — | Y | — | — | — | — | — | Y |
| Skeleton | Y | — | — | — | — | Y | — | — | Y |
| EmptyState | Y | — | — | — | — | — | — | Y | Y |

**Gaps (S1/S2):** Button `active`/pressed; `sm` height &lt; 44px; Switch/Slider thumbs under 44px.

### Layer 2 — Product patterns (signature)

| Pattern | Happy | Loading | Empty | Error | `/dev` | Sev |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| WorkspaceNav | Y | — | — | — | N | S2 |
| NextStepHero / overview next action | P | N | P | N | N | S1 |
| Assumption board / status controls | Y | P | P | N | N | S1 |
| ValidationActionBar | Y | — | — | — | N | S2 |
| ReadinessGateModal | Y | P | — | P | N | S2 |
| VerdictCard / WorkflowBrief | Y | P | P | P | P | S2 |
| JudgeColumn / PhaseRail | Y | Y | — | — | N | S2 |
| ConfidenceBars / VersionComparison | Y | — | P | — | N | S2 |
| PostRoastHandoff | Y | N | P | N | N | S2 |
| Worksheet fields / wizard | Y | P | — | P | N | S2 |

---

## 3) Accessibility gap baseline

| ID | Gap | WCAG / principle | Sev | Where |
| --- | --- | --- | --- | --- |
| A-01 | Assumption status controls ~24×16px; weak focus/active/disabled | 2.5.5 / 2.4.7 | S1 | `assumption-board` / validation |
| A-02 | Kanban lacks roving tabindex / arrow pattern; tab explosion | 2.1.1 | S1 | validation board |
| A-03 | Some panels inline without focus trap / Escape | 2.1.2 / 2.4.3 | S1 | validation dialogs |
| A-04 | `Button sm` and some nav/meta targets &lt; 44px | 2.5.5 | S2 | `ui/button`, nav |
| A-05 | Switch/Slider hit areas small | 2.5.5 | S2 | `ui/switch`, `ui/slider` |
| A-06 | Color-only status risk without text/icon twin | 1.4.1 | S2 | badges, kanban |
| A-07 | Roast/verdict vocabulary vs review/decision (cognitive load) | Intent clarity | S2 | PhaseRail, settings, run copy |
| A-08 | Reduced-motion: tokens exist; not audited per animation | 2.3.3 | S3 | motion usages |
| A-09 | Contrast re-check required after Precision Workbench token swap | 1.4.3 | S1 (Phase 2) | global tokens |

**Floor:** WCAG 2.2 AA (`PRODUCT.md`). Keyboard + visible focus required on all core routes.

---

## 4) Consistency / token drift (incumbent → Precision Workbench)

| Issue | Sev | Notes |
| --- | --- | --- |
| Warm paper `[data-ui-shell-v2]` overrides | S1 | Anti-reference; remove in Phase 2 |
| Plus Jakarta Sans | S1 | Replace with Geist per `DESIGN.md` |
| Undefined / drifted utilities (historical: `border-line`, `bg-paper-warm`, etc.) | S2 | Re-grep before Phase 2; some may already be fixed |
| Off-scale type (`text-[10px]` / `[11px]`) | S2 | Map to `--text-12` / `--text-13` |
| Stray amber outside `--conditional` | S2 | Run footnotes / debug panels |
| Path A locked language in older specs | S2 | Mark historical; `DESIGN.md` wins |

---

## 5) Phase 1 exit checklist

- [x] `PRODUCT.md` locked
- [x] `DESIGN.md` locked (Precision Workbench; tokens provisional)
- [x] `docs/design/design-decision-log.md` started
- [x] Route audit with severity + owner
- [x] Component state coverage baseline
- [x] Accessibility gap baseline
- [x] Team/user explicit agree: one loop contract + one visual direction (confirmed 2026-07-28)

**Phase 1 closed.** Precision Workbench + loop contract are the only visual/UX authorities going into Phase 2 (token + component contracts).
