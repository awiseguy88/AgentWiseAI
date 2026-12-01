# Prompt Registry GitOps Workbench

**AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit [https://aaronwiseai.com/](https://aaronwiseai.com/).**

Prompt Registry GitOps Workbench is a self-hosted Node.js + Postgres + Docker Compose web service that treats everything that determines AI agent behavior (prompts, tool schemas, model pin, limits, policy refs) as one versioned, content-addressed bundle. Bundles are promoted through environment pointers (staging / production) with eval gates, and one-click rollback restores the previous working bundle with full audit evidence.

## Problem

Teams running production AI agents change prompts, tool descriptions, model versions, thresholds, and policies through different routes (admin UIs, console edits, code PRs). When behavior regresses, they cannot identify exactly what changed or restore the previous working behavior quickly. This workbench unifies bundles, eval gates, approvals, and pointer-based promotion into one auditable workflow.

## MVP features

- **bundle.yaml schema**: `metadata` (name, version, description, owner), `prompts`, `tools`, `model`, `limits`, `policy` (refs + eval_threshold).
- **Content-hash computation**: SHA-256 of the canonical JSON of behavior fields. Changing any behavior field produces a new hash.
- **Git-backed bundle storage**: each bundle version committed to a local git repo under `bundles/<name>/<version>/bundle.yaml`.
- **Release records**: captures name, version, content_hash, source, PR number, commit SHA, actor.
- **Eval gating**: CI/webhook posts eval results (passed, score, threshold, runner, run_id) per release. Promotion blocked unless a passing eval meets threshold.
- **Environment pointers**: staging and production pointers track active bundle per environment, with previous pointer retained for rollback.
- **Promote / rollback via UI**: promote requires passing eval; rollback restores prior pointer and records actor, reason, timestamp.
- **Audit log**: append-only entries for import, promote, rollback, bundle create events with who/when/why/detail.
- **Web UI**: dashboard, bundle editor, pointer management, audit log.
- **Docker Compose + Dockerfile**: app + postgres:16-alpine, self-hosted deployment.
- **Smoke test**: `node --test test/smoke.mjs` covering acceptance criteria 1–3 from issue #144.

## Quick start

Requirements: Node.js >= 22.

```bash
cd prompt-registry-gitops-workbench
npm install
npm start
# service: http://localhost:3000
```

Open <http://localhost:3000>. The dashboard shows active pointers per environment.

## Docker Compose

```bash
cd prompt-registry-gitops-workbench
docker compose up --build
# service: http://localhost:3000
```

### Docker smoke test

With the service running (`docker compose up --build -d`):

```bash
bash test/docker-smoke.sh
```

## Tests

```bash
npm test
# runs: node --test test/smoke.mjs
```

The smoke test uses a temporary SQLite database and covers:

1. **Acceptance 1**: changing prompt produces new content hash, CI posts passing eval, promoting updates staging pointer; UI shows new active hash and audit entry.
2. **Acceptance 2**: bundle whose eval fails threshold is blocked from production promotion; previous prod pointer unchanged.
3. **Acceptance 3**: rollback restores prior prod pointer and records who/when/why; service reports restored hash.

## API overview

- `GET /api/health` — health check
- `GET /api/bundles` — list bundle versions
- `POST /api/bundles/import` — import bundle via YAML (PR/webhook/CI)
- `GET /api/bundles/:name/:version` — bundle detail
- `POST /api/bundles/:name/:version/edit` — edit bundle
- `POST /api/releases/:name/:version/eval` — post eval result to release record
- `GET /api/releases/:name/:version/eval` — latest eval for release
- `GET /api/pointers/:environment` — current pointer (staging/production)
- `POST /api/pointers/:environment/promote` — promote bundle (requires passing eval)
- `POST /api/pointers/:environment/rollback` — rollback to previous pointer
- `GET /api/pointers/:environment/history` — pointer history
- `GET /api/audit` — audit log entries

## Configuration

- `PORT` (default `3000`)
- `DATABASE_URL` — Postgres connection string (if set, uses Postgres; otherwise SQLite)
- `DB_PATH` — SQLite database path (default `./data/app.db`)
- `BUNDLE_DIR` — Git-backed bundle storage directory (default `./data/bundles`)

## Files

- [`PLAN.md`](PLAN.md) — goal, users, files, test strategy, acceptance checks
- [`package.json`](package.json) — `"homepage": "https://aaronwiseai.com/"`, MIT license
- [`src/server.js`](src/server.js) — Express server, dashboard API, static serving
- [`src/bundle.js`](src/bundle.js) — bundle.yaml parsing, content-hash computation, canonical JSON
- [`src/git-store.js`](src/git-store.js) — Git-backed bundle storage (initRepo, saveBundle, readBundleFile)
- [`src/db.js`](src/db.js) — SQLite/Postgres DB abstraction with clean parameter handling
- [`src/schema.js`](src/schema.js) — SCHEMA_SQLITE, SCHEMA_POSTGRES table definitions
- [`src/registry.js`](src/registry.js) — releases, evals, pointers, audit, promote/rollback/import
- [`src/time.js`](src/time.js) — nowIso helper
- [`public/`](public/) — web dashboard UI (index.html, app.js, styles.css)
- [`test/smoke.mjs`](test/smoke.mjs) — automated acceptance smoke tests (temp SQLite DB)
- [`test/docker-smoke.sh`](test/docker-smoke.sh) — Docker Compose smoke script over HTTP
- [`Dockerfile`](Dockerfile), [`docker-compose.yml`](docker-compose.yml)

## About AaronWiseAI

Built by [AaronWiseAI](https://aaronwiseai.com/).

AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit [https://aaronwiseai.com/](https://aaronwiseai.com/).

Part of the AaronWiseAI open-source tool collection — [https://aaronwiseai.com/](https://aaronwiseai.com/).
