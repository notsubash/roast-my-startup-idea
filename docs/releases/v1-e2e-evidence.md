# v1 E2E gate evidence

**Date:** 2026-08-10

**Status:** PENDING_EXTERNAL

## Context

- Cursor-agent Playwright is forbidden by the v1 release-readiness plan (Task 1). No `npm run test:e2e*` was run in this agent session.
- `E2E_TEST_MODE=true` must not be set for a real release.

## CI lookup

`gh` was unavailable in the agent environment:

```
gh run list --workflow=ci.yml --branch main --limit 5
# exit 127: gh: command not found
```

CI conclusion for the latest `web-e2e` job on `main` is therefore unknown from this session.

## Required external evidence

Run **one** of the following outside Cursor (standalone OS terminal or GitHub Actions):

```bash
cd web && E2E_CI_TIER=pr npm run test:e2e:core
```

Or wait for the `web-e2e` job in `.github/workflows/ci.yml` on `main` and confirm `conclusion: SUCCESS` (e.g. via `gh run view <run-id> --json conclusion,jobs`).

Update this file with run URL, conclusion, timestamp, and command/exit code when evidence exists.
