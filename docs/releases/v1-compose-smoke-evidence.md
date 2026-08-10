# v1 Compose smoke evidence

**Date:** 2026-08-10

**Status:** PENDING_EXTERNAL

## In-session checks (Task 7)

| Check | Result |
|-------|--------|
| `docker compose config` | OK (project `gavel`, api `:8000`, web `:3000`, api healthcheck dependency) |
| `E2E_TEST_MODE` in `.env` | Not set |
| `.env.example` / `docker-compose.yml` | Documented: do not set `E2E_TEST_MODE=true` for release |
| `curl -s http://127.0.0.1:8000/health` | Failed (connection refused; no API on host) |
| Docker daemon | Unavailable (`dockerDesktopLinuxEngine` pipe missing; `docker ps` fails) |

Full `docker compose up --build` was **not** run in the Cursor agent session (daemon down; build would be heavy and risks memory pressure like Playwright).

## Required external smoke

Run in a standalone OS terminal with Docker Desktop (or engine) running:

```bash
cd /path/to/Gavel
cp -n .env.example .env
# Ensure E2E_TEST_MODE is unset/false in .env
docker compose up --build -d
curl -s http://127.0.0.1:8000/health
```

Expected: `{"status":"ok"}` (or equivalent JSON with ok status).

Open http://127.0.0.1:3000 and walk the stopwatch path once (landing → Start free → Create/Save → Case → Reviews → completed run → Continue on Case). Use a real model for Start review; do **not** enable `E2E_TEST_MODE` for release smoke.

```bash
docker compose down
```

Update this file with timestamps, `curl` output, and a one-line UI walk result when complete.
