# Prompt Registry GitOps Workbench — PLAN

## Goal

Build a self-hosted, open-source GitOps workbench for AI agent prompt/tool/model bundles: a Node.js + Postgres + Docker Compose web service with Git-backed bundle storage, a bundle.yaml schema (prompts, tool schemas, model pin, limits, policy refs), content-hash computation, environment pointer UI, and PR/webhook import that posts eval results to a release record. Promotions require passing evals; rollbacks restore previous environment pointers with who/when/why audit evidence.

## Users

- Platform engineers and AI application teams shipping prompt/tool/model changes to staging and production across multiple services or agents.
- Teams that need to identify exactly what changed when behavior regresses and restore the previous working behavior quickly.
- Regulated or high-reliability environments requiring auditable promotion and rollback evidence.

## What it ships (Milestone 1)

- **bundle.yaml schema**: `metadata` (name, version, description, owner), `prompts`, `tools` (array of name/description), `model` (id + params), `limits` (max_turns, timeout_ms), `policy` (refs + eval_threshold).
- **Content-hash computation**: SHA-256 of the canonical JSON of behavior fields (prompts, tools, model, limits, policy). Changing any behavior field produces a new hash.
- **Git-backed bundle storage**: each bundle version committed to a local git repo under `bundles/<name>/<version>/bundle.yaml`.
- **Release records**: releases table captures name, version, content_hash, source, PR number, commit SHA, actor.
- **Eval gating**: CI/webhook posts eval results (passed, score, threshold, runner, run_id) per release. Promotion blocked unless a passing eval exists at or above threshold.
- **Environment pointers**: staging and production pointers track active bundle name/version/hash per environment, with previous pointer retained for rollback.
- **Promote / rollback via UI**: promote requires passing eval; rollback restores prior pointer and records actor, reason, and timestamp.
- **Audit log**: append-only audit entries for import, promote, rollback, bundle create events with actor, reason, timestamp, and detail.
- **Web UI**: dashboard showing active pointers per environment, bundle list, pointer management, audit log, bundle import editor.
- **REST API**: `/api/health`, `/api/bundles`, `/api/bundles/import`, `/api/bundles/:name/:version`, `/api/bundles/:name/:version/edit`, `/api/releases/:name/:version/eval`, `/api/pointers/:environment`, `/api/pointers/:environment/promote`, `/api/pointers/:environment/rollback`, `/api/pointers/:environment/history`, `/api/audit`.
- **Docker Compose + Dockerfile**: app + postgres:16-alpine, self-hosted deployment.
- **Smoke test**: `node --test test/smoke.mjs` covering acceptance criteria 1–3.
- **Docker smoke test**: `bash test/docker-smoke.sh` exercising acceptance criteria 1–3 over HTTP against compose.
- **PLAN.md, package.json, LICENSE (MIT), README.md (About AaronWiseAI + footer), .gitignore**.

## Acceptance criteria (issue #144)

1. **Fixture: billing-agent bundle**: changing the prompt produces a new content hash; CI posts passing evals; approving promotion updates the staging pointer; the UI shows the new active hash and audit entry — pass if all three are recorded.
2. **Failure case**: a bundle whose eval run fails threshold is blocked from production promotion; the previous prod pointer remains unchanged — pass if prod hash is identical before/after.
3. **Recovery**: clicking rollback restores the prior prod pointer and records who/when/why; the service reports the restored hash — pass if active hash matches the previous release.

## Files

```
prompt-registry-gitops-workbench/
  PLAN.md
  package.json          homepage: https://aaronwiseai.com/, MIT license
  LICENSE
  README.md             About AaronWiseAI section + footer
  .gitignore
  Dockerfile
  docker-compose.yml    app + postgres:16-alpine
  src/
    server.js           Express app, REST API, static serving
    bundle.js           parseBundleYaml, computeContentHash, canonicalJson, validateBundle
    git-store.js        git-backed bundle storage (initRepo, saveBundle, readBundleFile)
    db.js               SQLite/Postgres DB abstraction
    schema.js           SCHEMA_SQLITE, SCHEMA_POSTGRES table definitions
    registry.js         releases, evals, pointers, audit, promote/rollback/import
    time.js             nowIso helper
  public/
    index.html          web UI (dashboard, bundles, pointers, audit)
    app.js              browser logic
    styles.css
  test/
    smoke.mjs           automated acceptance smoke tests (temp SQLite DB)
    docker-smoke.sh     Docker Compose smoke script over HTTP
```

## End-to-end workflow for Milestone 1

1. Scaffold: create `prompt-registry-gitops-workbench/` with package.json, Dockerfile, docker-compose.yml, src/, public/, test/.
2. Core runtime: bundle schema parsing, content-hash computation, git-backed storage.
3. Service layer: releases, evals, pointers, audit log, promote/rollback/import.
4. Express server: REST API, static UI serving.
5. Web UI: dashboard, bundle editor, pointer management, audit log.
6. Seeding: billing-agent fixture bundle for acceptance testing.
7. Tests: `test/smoke.mjs` (temp SQLite DB) covering acceptance criteria 1–3; `test/docker-smoke.sh` exercising the same over HTTP against compose.
8. PLAN.md, package.json, LICENSE (MIT), README.md (About AaronWiseAI + footer), .gitignore.
9. Subagent execution: decompose into bounded assignments (storage, service, UI, tests), spawn subagents in parallel where independent, integrate results, resolve conflicts, run acceptance checks yourself.

## Acceptance checks

Automated/command-level (must pass before M1 sign-off):
- `npm install` (or `npm ci` if lockfile committed) succeeds on a clean checkout.
- `node --test test/smoke.mjs` passes all 4 tests (health + 3 acceptance criteria).
- `bash test/docker-smoke.sh` passes against `docker compose up --build` (if Docker available).
- `npm start` starts the server and `/api/health` returns `{ status: "ok" }`.

Manual/functional smoke (recorded in PR description):
- Import a billing-agent bundle, edit the prompt, confirm new content hash appears.
- Post passing eval via CI endpoint, promote to staging, confirm UI shows new active hash and audit entry.
- Post failing eval, attempt production promotion, confirm blocked and prod pointer unchanged.
- Click rollback on production, confirm restored hash and audit records who/when/why.
