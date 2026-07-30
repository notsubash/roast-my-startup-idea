# Content and voice rules

Authority: `docs/loop-contract.md`, `PRODUCT.md`, `web/src/features/run/run-page-copy.ts`.  
Enforcement: `npm run test:ux-polish` + `npm run test:copy-lint` (Phase 2).  
Locked: Phase 2 (2026-07-28).

---

## Voice

Gavel speaks like a calm operator tool under time pressure.

| Principle | Is | Isn’t |
| --- | --- | --- |
| Direct | Names the next proof step | Softens failure into vibes |
| Falsifying | Concern → fix → proof bar | Roast entertainment / dunk theater |
| Honest | Readiness blockers stated plainly | Confirmshaming into override |
| Sparse wit | Optional color in critique | The product promise |

Tone shifts by context (same voice): empty states teach; errors recover; destructive confirms are serious and short; success is brief.

---

## Glossary (one preferred term)

| Concept | Prefer | Avoid as product noun |
| --- | --- | --- |
| Captured startup | **Idea** | Project (except settings “project memory”) |
| Proof ledger | **Case** / Case Validation | Board, kanban (internal only) |
| Worksheet | **Pitch** | “Revise case” |
| Judge session | **Review** | Roast |
| Outcome | **Verdict** (GO / ITERATE / NO-GO) | Score theater |
| Falsifiable ask | **Proof** / proof bar / proof ask | Vague “next steps” |
| Logged learning | **Evidence** | Notes-as-proof theater |
| Weekly Case work | **Experiment** | Complete-experiment-as-appeal |

Loop one-liner: after a review, do one falsifiable proof step on Case, revise the pitch, re-run, see if stronger.  
AI job: falsification advice that seeds Case — not roast entertainment.

---

## Banned founder-facing phrases

Hard bans in UI strings:

- “Roast my idea”, “Launch roast”, “start roast”, empty states that say “Roast…”
- “Refine this idea” / “refine an idea” as the revise action (use **Revise pitch**)
- “Complete experiment” as a CTA (use Case path or **Submit evidence** only where allowlisted)

**Wire-key exception:** schema / SSE / phase id may remain `roast` (aliases `critique` / `rationale`). Map to “Review” in UI (e.g. PhaseRail). Do not extend roast into new founder-facing nouns.

---

## Primary CTA allowlist

≤1 heat/primary CTA per screen. Allowed labels:

**Cross-surface**

1. Start free  
2. Start review  
3. Continue on Case  
4. Submit evidence  
5. Revise pitch  
6. Save  
7. Submit  
8. New idea  
9. Create your first idea  
10. Open review  

**Case-local only** (D-010 — heat allowed on Case Validation workbench, not as competing heat on Run/Reviews/Ideas)

11. Log interview  
12. Add evidence  
13. Start experiment  
14. Continue experiment  
15. Map competitors  

**Dialog footers** (`DIALOG_COPY`): Cancel · Save · Submit · Delete — generic only (no “Save interview”, “Create experiment”).

**Secondary (not heat):** Present evidence to judges, Present evidence, Share/export, overrides. Sidebar **New idea** is secondary (D-011); page-owned create heat stays on Ideas / Landing.

String source of truth: `RUN_PAGE_COPY`, `DIALOG_COPY`, `GLOSSARY` in `run-page-copy.ts`. Prefer imports over re-literalizing.

---

## Surface ownership copy

| Surface | May claim as “what’s next” | Must not claim |
| --- | --- | --- |
| Case | Log proof / run experiment / update assumptions | Live judge theater |
| Run | Continue on Case / Revise pitch | Parallel experiment workbench |
| Reviews | Start review / open past runs / handoff into Case | Doing the weekly experiment |
| Pitch | Edit / save / version | Owning unfinished proof |
| Ideas / History | Open idea / open review / next action | Competing Case ledger |

Empty states teach Case / proof / review vocabulary. Errors name what failed and how to retry.

---

## Microcopy patterns

- **Empty:** Title = what’s missing; description = one next action; optional primary CTA from allowlist.
- **Error:** What happened + recovery. No “Something went wrong” alone.
- **Loading:** Name the wait (“Checking evidence status…”), not a naked spinner.
- **Judge output order:** key concern → recommended fix → proof bar; critique last/short.
- **Readiness:** Honest blockers; override is explicit, not default.

---

## Anti-patterns

- Entertainment dunk copy; dual vocabulary for one concept.
- Invented testimonials, scarcity, or fake social proof.
- Competing “homes” for unfinished proof outside Case.
- Confirmshaming readiness override copy.

---

## Change control

Vocabulary or CTA allowlist changes need a dated `docs/design/design-decision-log.md` entry and updates to `test-ux-polish` / `test-copy-lint`.
