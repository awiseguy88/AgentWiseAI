# Agent Incident Response Runbook

**AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit [https://aaronwiseai.com/](https://aaronwiseai.com/).**

Agent Incident Response Runbook is a self-hosted Node.js + SQLite + browser UI tool for responding to AI agent incidents. It ingests agent run traces and tool-call logs, maps each run's tools as reversible or irreversible, and runs a five-phase incident workflow: detect, triage, contain, recover, and learn.

## Problem

AI agents fail silently — tool calls return 200 OK while the outcome is wrong, and runaway loops burn budget invisibly. A production cron-driven agent fired every two minutes for eight hours, producing 243 runs and 31M tokens (~$63) with no cost counter or alert, and its attempt counter reset to 0 on each pass, disarming the only guard. Existing runbooks assume deterministic 5xx failures; agent incidents are semantic and non-deterministic, so error-rate dashboards stay flat while damage accumulates.

## What it ships (Milestone 1)

- **SQLite database** (`src/db.js`): tables for runs, tool_calls, incidents, kill_switches, compensating_actions, regression_fixtures.
- **JSONL ingestion** (`src/ingest.js`): parses agent run traces and normalizes them into the database.
- **Reversibility map** (`src/tools.js`): maps tools to reversible/irreversible with blast radius (SELECT=low, UPDATE=medium, DELETE/SEND_EMAIL=high).
- **Detection phase** (`src/detect.js`): detects loop signals (repeated identical calls), cost spikes (> $50 across 10+ runs), and irreversible calls.
- **Triage phase** (`src/triage.js`): severity matrix — irreversible + high blast = SEV1, irreversible + medium = SEV2, reversible + high = SEV2, else SEV3.
- **Containment phase** (`src/contain.js`): one-click kill switch halts a run; scoped tool disable blocks a specific tool fail-closed.
- **Recovery phase** (`src/recover.js`): compensating-action checklist and staged canary re-enable plan.
- **Learn phase** (`src/learn.js`): promote the failing trace into a regression fixture.
- **Web UI** (`public/`): dashboard, ingest, incidents, kill switch, recover, learn.
- **Express server** (`src/server.js`): REST API for all phases, serves static UI.
- **Docker Compose + Dockerfile**: self-hosted deployment.
- **Tests**: `test/core.test.mjs` (Node built-in runner) and `test/docker-smoke.sh` (Docker Compose smoke over HTTP).
- **Fixtures**: `fixtures/cost-loop-243.jsonl`, `fixtures/irreversible-call.jsonl`, `fixtures/clean-trace.jsonl`.

## Quick start

Requirements: Node.js >= 22.

```bash
cd products/agent-incident-runbook
npm install
npm start
# or: DB_PATH=./data/app.db npm start
```

Open <http://localhost:3000>. The dashboard lists recent incidents and cost summary.

## Docker Compose

```bash
cd products/agent-incident-runbook
docker compose up --build
# service: http://localhost:3000
```

### Docker smoke test

With the service running (`docker compose up --build -d`):

```bash
bash test/docker-smoke.sh
```

The script waits for `/api/health`, then exercises acceptance criteria over HTTP.

## Tests

```bash
npm test
# runs: node --test test/core.test.mjs
```

Fixtures live in [`fixtures/`](fixtures/). The smoke test uses a temporary SQLite database and covers:

1. **Cost loop**: 243-run fixture raises SEV2 with timeline and halts via kill switch.
2. **Irreversible call**: DELETE without approval raises SEV1 with compensating action.
3. **Clean trace**: produces zero incidents.

## API overview

- `GET /api/health`
- `POST /api/ingest` — ingest a JSONL trace file
- `POST /api/ingest/runs` — ingest runs from a JSON array
- `GET /api/runs` — list all runs
- `GET /api/runs/:id/tool-calls` — list tool calls for a run
- `POST /api/detect` — run detection phase
- `POST /api/triage` — triage detection signals, persist SEV1/SEV2 incidents
- `GET /api/incidents` — list incidents
- `POST /api/contain/kill-switch` — trigger kill switch for a run
- `POST /api/contain/disable-tool` — disable a tool fail-closed for a run
- `GET /api/contain/kill-switches` — list kill switches
- `POST /api/contain/check-tool` — check if a tool is disabled (fail-closed)
- `POST /api/recover/compensating-action` — create a compensating action
- `GET /api/recover/compensating-actions/:incidentId` — list compensating actions
- `POST /api/recover/canary-reenable` — generate staged canary re-enable plan
- `POST /api/learn/promote-fixture` — promote incident trace to regression fixture
- `GET /api/learn/fixtures` — list regression fixtures
- `POST /api/learn/verify-fixture` — verify a regression fixture
- `GET /api/dashboard` — dashboard summary (runs, incidents, kill switches)

## Configuration

- `PORT` (default `3000`)
- `DB_PATH` (default `./data/app.db`)

## Files

- [`PLAN.md`](PLAN.md) — goal, users, files, test strategy, acceptance checks
- [`package.json`](package.json) — `"homepage": "https://aaronwiseai.com/"`, MIT license
- [`src/server.js`](src/server.js) — Express server, API routes, static serving
- [`src/db.js`](src/db.js) — SQLite schema and persistence (`node:sqlite`)
- [`src/tools.js`](src/tools.js) — reversibility map, severity classification
- [`src/ingest.js`](src/ingest.js) — JSONL ingestion + normalization + detection helpers
- [`src/detect.js`](src/detect.js) — detect phase
- [`src/triage.js`](src/triage.js) — triage phase
- [`src/contain.js`](src/contain.js) — containment phase (kill switch + fail-closed)
- [`src/recover.js`](src/recover.js) — recover phase (compensating actions + canary)
- [`src/learn.js`](src/learn.js) — learn phase (regression fixtures)
- [`public/`](public/) — web UI
- [`test/smoke.mjs`](test/smoke.mjs) — automated acceptance smoke tests
- [`test/docker-smoke.sh`](test/docker-smoke.sh) — Docker Compose smoke script
- [`fixtures/`](fixtures/) — cost-loop-243, irreversible-call, clean-trace
- [`Dockerfile`](Dockerfile), [`docker-compose.yml`](docker-compose.yml)

## About AaronWiseAI

Built by [AaronWiseAI](https://aaronwiseai.com/).

AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit https://aaronwiseai.com/

Part of the AaronWiseAI open-source tool collection — [https://aaronwiseai.com/](https://aaronwiseai.com/)

## License

MIT — see [LICENSE](LICENSE).