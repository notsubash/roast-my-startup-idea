# V1 Release Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Gavel **1.0.0** as a Case-first self-host workbench that is verified green, versioned honestly, and free of known release footguns, without expanding into the 90-day AI rewrite.

**Architecture:** Treat v1 as a release gate on the current product (Next.js + FastAPI deterministic pipeline). Verification runs in-process for Python/web units and lint/build; Playwright stays **outside Cursor** (external terminal or CI) because Chromium + dual servers thrash IDE memory. Product gaps from `docs/ai-product-review.md` Phases 2–5 stay post-v1 unless they are one-line honesty/copy fixes.

**Tech Stack:** Python 3.11+ / FastAPI / unittest / Ruff · Next.js 16 (`web/`) / Node 20+ / npm unit scripts / Playwright (external) · Docker Compose for smoke

## Global Constraints

- Version floor for release: bump both `pyproject.toml` and `web/package.json` to `1.0.0` together.
- Never set `E2E_TEST_MODE=true` in `.env`, Compose, or production images (stub reviews must not ship as real).
- Do not run `npm run test:e2e*` inside Cursor agent sessions; use an external terminal or GitHub Actions `web-e2e`.
- YAGNI for v1: no auth, no multi-worker API, no Streamlit redesign, no new judge personas, no score-schema deletion.
- Founder-facing copy prefers **review** over **roast**; wire key `roast` may remain.
- Loop contract authority: `docs/loop-contract.md` (Phases 0–4 product loop already landed). Stale gap prose in `docs/product-value-loop-review.md` must not drive new features without re-verification against code.

### Verification baseline (2026-08-10, this session)

| Check | Result | How verified |
| --- | --- | --- |
| Python unit tests | **461 OK** (~41s) | `python -m unittest discover -s tests` (ran twice) |
| Ruff lint | **pass** | `ruff check src tests evals` |
| Ruff format | **2 files drift** | `ruff format --check` → `src/judges/panel.py`, `tests/test_api_runs.py` |
| `compileall` | **pass** | `python -m compileall -q src` |
| Web unit suite | **pass** (`npm run test:unit`) | All scripts green including copy/token/state lints |
| Web ESLint | **0 errors, 10 warnings** | Unused vars + React Hook Form `watch()` compiler skips |
| `next build` | **pass** | Next.js 16.2.9 production build |
| Playwright e2e | **not re-run in Cursor** | Use Task 1 external/CI path |

---

### Task 1: Confirm Playwright outside Cursor

**Files:**
- Reference: `web/e2e/README.md`
- Reference: `.github/workflows/ci.yml` (`web-e2e` job)

**Interfaces:**
- Consumes: clean working tree on `main` (or release branch)
- Produces: pass/fail evidence for deterministic e2e (no `@real-llm` required for v1 gate)

- [ ] **Step 1: Prefer CI evidence if `gh` is available**

```bash
# From repo root, outside Cursor agent if possible
gh run list --workflow=ci.yml --branch main --limit 5
gh run view <run-id> --json conclusion,jobs
```

Expected: latest `web-e2e` job `conclusion: SUCCESS`.

- [ ] **Step 2: If CI unknown, run e2e in a standalone OS terminal (not Cursor agent)**

```bash
cd web
# Optional: reduce memory — one worker is already CI default; keep it
export E2E_CI_TIER=pr   # @core / @a11y / @visual only for a lighter gate
npm run test:e2e:core
```

Expected: Playwright exit 0. On Windows, `@visual` may skip unless `ALLOW_WIN_VISUAL=1` (see `web/e2e/README.md`); that is OK for local gate if CI Linux visual is green.

- [ ] **Step 3: Record outcome in the release PR description**

Paste: command used, exit code, and whether CI or local. Do not claim e2e green without this evidence.

- [ ] **Step 4: Commit** (only if you added a note file; otherwise skip)

No code change required for a clean CI pass.

---

### Task 2: Fix Ruff format drift

**Files:**
- Modify: `src/judges/panel.py`
- Modify: `tests/test_api_runs.py`

**Interfaces:**
- Consumes: current format-check failures
- Produces: `ruff format --check src tests evals` exit 0

- [ ] **Step 1: Apply format**

```bash
ruff format src/judges/panel.py tests/test_api_runs.py
ruff format --check src tests evals
```

Expected: `178 files already formatted` (or equivalent) and exit 0.

- [ ] **Step 2: Re-run touched Python tests**

```bash
python -m unittest tests.test_api_runs tests.test_panel -v
```

Expected: OK (adjust module names if `test_panel` path differs; otherwise `python -m unittest discover -s tests -p 'test_*panel*'`).

- [ ] **Step 3: Commit**

```bash
git add src/judges/panel.py tests/test_api_runs.py
git commit -m "$(cat <<'EOF'
chore: apply ruff format before v1 tag

EOF
)"
```

---

### Task 3: Clear product-path ESLint unused warnings

**Files:**
- Modify: `web/src/features/validation/assumption-board.tsx` (unused `_assumptionCount`)
- Modify: `web/src/features/validation/experiments-list.tsx` (unused `Badge` import)
- Modify: `web/src/features/workspace/validation-progress-section.tsx` (unused `_workspaceId`)
- Optional leave: `web/scripts/test-*.mjs` unused vars and React Hook Form `watch()` warnings (compiler skip, not release blockers)

**Interfaces:**
- Consumes: ESLint warning list from `npm run lint`
- Produces: no unused-var warnings under `web/src/features/**`

- [ ] **Step 1: Remove or use the unused symbols**

In `experiments-list.tsx`, delete the unused `Badge` import.

In `assumption-board.tsx` / `validation-progress-section.tsx`, either drop the unused binding from the destructure/props or prefix only if required by a public signature; prefer deletion when the value is unused.

- [ ] **Step 2: Verify**

```bash
cd web
npm run lint
```

Expected: 0 errors. Remaining warnings, if any, only Hook Form `watch()` / script noise.

- [ ] **Step 3: Commit**

```bash
git add web/src/features/validation/assumption-board.tsx \
  web/src/features/validation/experiments-list.tsx \
  web/src/features/workspace/validation-progress-section.tsx
git commit -m "$(cat <<'EOF'
chore: clear unused feature imports before v1

EOF
)"
```

---

### Task 4: Bump version to 1.0.0

**Files:**
- Modify: `pyproject.toml` (`[project].version`)
- Modify: `web/package.json` (`version`)
- Verify: `src/version.py` reads from `pyproject.toml`

**Interfaces:**
- Consumes: current `0.8.0`
- Produces: runtime `get_version() == "1.0.0"` and npm package version `1.0.0`

- [ ] **Step 1: Edit versions**

Set both files:

```toml
version = "1.0.0"
```

```json
"version": "1.0.0"
```

- [ ] **Step 2: Verify runtime resolution**

```bash
python -c "import sys; sys.path.insert(0, 'src'); from version import get_version; assert get_version() == '1.0.0', get_version(); print(get_version())"
```

Expected: prints `1.0.0`.

- [ ] **Step 3: Commit**

```bash
git add pyproject.toml web/package.json
git commit -m "$(cat <<'EOF'
chore: bump version to 1.0.0

EOF
)"
```

---

### Task 5: Align stale product docs with shipped loop

**Files:**
- Modify: `docs/product-value-loop-review.md` (top verdict + P0 sections that claim missing `parent_run_id` / missing Case experiment)
- Optionally touch: `CHANGELOG` or add `docs/releases/v1.md` if you want a short release note (create only if missing and useful)

**Interfaces:**
- Consumes: code facts — `judges-view.tsx` passes `parent_run_id`; `ensureCaseExperiment` persists Case experiments; handoff mounts on Run + Reviews; `docs/loop-contract.md` says Phases 0–4 done
- Produces: docs that no longer instruct agents to rebuild closed Phase 0–2 work

- [ ] **Step 1: Rewrite the executive verdict opening**

Replace the claim that the product “still fails” the loop with a dated status block:

```markdown
## Verdict (updated 2026-08-10)

Phases 0–4 of the founder loop are shipped per `docs/loop-contract.md`:
Continue on Case persists a workspace Experiment; Reviews launch with
`parent_run_id`; trust rules demote `founder_note` theater; advisor prompts
lead concern → fix → proof.

Remaining post-v1 work is honesty/depth (score demotion further, belief-update
objects, assist writeback), not rebuilding the Case loop. Historical P0
sections below are retained as archaeology — do not treat them as open bugs
without re-checking the code paths named in `docs/loop-contract.md`.
```

- [ ] **Step 2: Mark closed P0s explicitly**

Above each obsolete P0 heading, add:

```markdown
> **Status 2026-08-10:** Closed — see `docs/loop-contract.md` Phase N.
```

- [ ] **Step 3: Commit**

```bash
git add docs/product-value-loop-review.md
git commit -m "$(cat <<'EOF'
docs: mark shipped loop phases closed ahead of v1

EOF
)"
```

---

### Task 6: V1 honesty pass (copy + README boundaries)

**Files:**
- Modify: `README.md` (Scope and limitations — ensure v1 boundaries are explicit)
- Modify: `PRODUCT.md` only if Open/transitional bullets still claim missing `parent_run_id` / handoff gaps that code fixed
- Spot-check: `web/src/features/run/run-page-copy.ts` glossary still bans roast-as-noun

**Interfaces:**
- Consumes: README “Scope and limitations” list
- Produces: founder/operator-facing honesty for self-host v1

- [ ] **Step 1: Add a short “V1 ships / V1 does not” block under Scope**

```markdown
### V1 ships

- Case-first Next.js workbench + FastAPI deterministic review pipeline
- Local Ollama and/or DeepSeek; optional Tavily research
- Single-box SQLite persistence (workspaces, runs, ideas)

### V1 does not ship

- Accounts / multi-user auth (local identity only)
- Multi-worker API coordination
- Streamlit as product UI (reference/dev only)
- Cloud multi-tenant hosting defaults (Compose binds 127.0.0.1)
```

- [ ] **Step 2: Confirm `E2E_TEST_MODE` warning remains in README Docker section and `.env.example`**

Expected: both still say never enable for real release.

- [ ] **Step 3: Commit**

```bash
git add README.md PRODUCT.md
git commit -m "$(cat <<'EOF'
docs: spell out v1 ship boundaries

EOF
)"
```

---

### Task 7: Release smoke (Compose + health) outside Cursor if heavy

**Files:**
- Reference: `docker-compose.yml`
- Reference: `.env.example`

**Interfaces:**
- Consumes: built images with `E2E_TEST_MODE` unset
- Produces: `/health` ok and web landing loads

- [ ] **Step 1: Compose up (external terminal)**

```bash
cp -n .env.example .env
# Ensure E2E_TEST_MODE is unset/false
docker compose up --build -d
curl -s http://127.0.0.1:8000/health
```

Expected: `{"status":"ok"}` (or equivalent).

- [ ] **Step 2: Open http://127.0.0.1:3000 and walk the stopwatch path once**

Path from `npm run test:ux-polish` footer:

1. Landing → Start free  
2. Create (core fields) → Save  
3. Case → one next CTA  
4. Reviews → Start review (needs model; or stub only if intentionally in e2e mode — **not for release smoke**)  
5. Completed run → Continue on Case  

- [ ] **Step 3: Tear down**

```bash
docker compose down
```

- [ ] **Step 4: Commit** only if compose/docs needed fixes; otherwise no commit.

---

### Task 8: Tag and announce 1.0.0

**Files:**
- Create (optional): `docs/releases/v1.md` with summary + known limitations
- Git tag: `v1.0.0`

**Interfaces:**
- Consumes: Tasks 1–7 complete with evidence
- Produces: annotated tag on the release commit

- [ ] **Step 1: Final fast verification (in Cursor OK)**

```bash
python -m unittest discover -s tests
ruff check src tests evals
ruff format --check src tests evals
cd web && npm run test:unit && npm run lint && npm run build
```

Expected: all exit 0.

- [ ] **Step 2: Confirm e2e evidence from Task 1 still valid on this SHA**

If commits landed after Task 1, re-run external `npm run test:e2e:core` or wait for CI on the release PR.

- [ ] **Step 3: Tag**

```bash
git tag -a v1.0.0 -m "Gavel 1.0.0 — Case-first founder workbench"
git push origin HEAD
git push origin v1.0.0
```

Only push when the user explicitly asks to push.

---

## Explicitly out of scope for this plan (post-v1)

Do **not** pull these into the v1 gate unless a Task 1–7 regression forces a tiny fix:

| Item | Source | Why deferred |
| --- | --- | --- |
| Full score demotion / radar removal from founder UI | `docs/ai-product-review.md` Phase 1 | Partial demotion already under Advanced; schema keep is intentional |
| Belief-update object as primary progress | AI review Phase 3 | Large schema/UI; loop already shows concern diffs |
| Durable typed assist proposals everywhere | AI review Phase 2 | Assist writeback exists for key paths; full accept/reject UI is expansion |
| Claim-level research citations | AI review Phase 6 | Hard; sources already listed at run level |
| Auth, billing, multi-tenant | PRODUCT out of scope | Self-host v1 |
| Kill Streamlit / DeepAgents | README | Reference-only is enough honesty |
| Cut a judge lens / skip debate by default | loop-contract item 5 | Only if dogfood metrics fail |

---

## E2E memory policy (operators + agents)

1. **Never** start Playwright from a Cursor agent tool call on this machine when the IDE is already heavy.
2. Use one of: GitHub Actions `web-e2e`, a standalone Windows Terminal / PowerShell window, or `E2E_CI_TIER=pr` / `npm run test:e2e:core` for a lighter local gate.
3. Prefer `E2E_WEB_MODE=start` only in CI (matches workflow); local `next dev` is fine for core smoke.
4. If Cursor degrades mid-run: kill Playwright/Chromium processes in OS Task Manager, do not retry inside the agent.

---

## Self-review

1. **Spec coverage:** User asked for test confirmation + adjustments/cleanup plan before v1 → Tasks 1–8 cover verify, format, lint cleanup, version, docs honesty, smoke, tag. Ambitious AI rewrite explicitly deferred.
2. **Placeholder scan:** No TBD/TODO steps; commands and file paths are concrete.
3. **Type consistency:** Version string `1.0.0` used uniformly; e2e policy consistent across Task 1 and Global Constraints.
