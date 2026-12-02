# Agent Undo Cloud Team Rollback — PLAN (Milestone-driven build)

## Goal
Build a team cloud service for AI agent undo & rollback: register projects, take file state snapshots, run AI agent sessions that change files, then roll back exactly the agent's changes while preserving the developer's uncommitted work. Deliver as an npm package + hosted web service with SQLite tamper-evident audit ledger.

## Users
- Developers and teams using AI coding agents (Claude Code, Cursor, Codex, Gemini CLI) who need to undo destructive agent sessions without losing their own uncommitted work.
- Platform/security teams needing runtime least-privilege enforcement and tamper-evident audit trails for agent actions.
- Approvers who review high-risk agent actions before they fire.

## MVP (Milestone 1 — this ticket)
Deliver end-to-end local workflow:
- `agent-undo register <repo>` — register project, create `.agent-undo/` config.
- `agent-undo snapshot --session <id> [--path <repo>]` — capture baseline (all tracked files + git HEAD) for session.
- `agent-undo preview --session <id>` — show diff between baseline and current for agent-changed files.
- `agent-undo rollback --session <id>` — restore agent-changed files to baseline (files deleted by agent are restored, new untracked files removed).
- Hosted Express + SQLite web service (localhost): dashboard listing sessions/snapshots, preview diff, rollback confirmation, audit ledger.
- Node built-in test runner with temp git repo for acceptance tests covering the issue #230 criteria: rollback restores agent changes while developer work untouched; agent deletes tracked file + modifies db config and rollback restores both; audit ledger records event tamper-evidently.
- Docker Compose smoke test exercising acceptance over HTTP.

## What it ships (Milestone 1)
- Core persistence (`src/db.js`): SQLite schema + persistence (node:sqlite) for sessions, snapshots, operations.
- Tamper-evident audit log (`src/audit.js`): append-only, each entry chained by hash of previous entry; altered entry detected via hash-chain mismatch.
- File state (`src/fsstate.js`): tracked-file snapshot capture/compare/restore (git ls-files, content hashing, create/restore/modify/delete, untracked-file handling).
- Fixture agent (`src/fixture-agent.js`): simulates an AI agent session making destructive changes (modifies payment route, db config, deletes tracked file) for tests and the dashboard demo.
- CLI (`src/cli/index.js`): register/snapshot/preview/rollback commands; npm bin `agent-undo`.
- Express + SQLite web dashboard (`src/server.js`, `public/`): lists sessions/snapshots/operations, preview diff before restore, rollback confirmation, audit ledger view.
- Dockerfile + docker-compose.yml for self-hosted deployment.
- Tests: `test/smoke.mjs` (Node built-in runner, temp git repo) covering acceptance criteria; `test/docker-smoke.sh` over HTTP against compose.
- Fixtures: `fixtures/acceptance.json`.
- PLAN.md, package.json, LICENSE (MIT), README.md (About AaronWiseAI + footer), .gitignore.

## Files
```
agent-undo-cloud-team-rollback/
  PLAN.md
  package.json
  LICENSE
  README.md
  .gitignore
  Dockerfile
  docker-compose.yml
  config/policy.json           default least-privilege policy
  src/
    cli/
      register.js              register a repo
      snapshot.js              capture baseline state
      rollback.js              restore agent changes, preserve dev work
      preview.js               show diff before restore
      index.js                 CLI entry + arg parsing (npm bin: agent-undo)
    db.js                      SQLite schema + persistence (node:sqlite)
    audit.js                   append-only audit log with hash-chain tamper evidence
    policy.js                  allow/block/require-approval per tool + risk class
    fsstate.js                 tracked-file snapshot capture/compare/restore
    middleware.js              intercepts tool calls, applies policy, logs decisions
    sdk.js                     agent-side SDK entrypoint wrapping the fixture agent
    fixture-agent.js           fixture coding agent calling tools on fixture DB
    seed.js                    fixture agent, default policy, demo data
  public/
    index.html                 dashboard UI
    app.js                     browser logic (sessions, preview diff, rollback, audit)
    styles.css
  test/
    smoke.mjs                  automated acceptance smoke tests (temp git repo + SQLite DB)
    docker-smoke.sh            Docker Compose smoke script over HTTP
  fixtures/
    acceptance.json            fixture data for acceptance criteria
  data/
    .gitkeep
```

## Test strategy
- Node built-in test runner (`node --test test/smoke.mjs`) using a temporary git repo + SQLite DB:
  1. Register repo, uncommitted developer edit, agent changes payment route + db config + deletes tracked file → preview shows agent changes → rollback reverts agent changes, developer edit untouched.
  2. Agent deletes a tracked file and modifies database config → rollback restores both; audit ledger records event tamper-evidently (verify hash-chain).
  3. Audit log: every allowed/blocked/approved tool call retrievable by agent ID and timestamp; deliberately altered audit entry detected as tamper-evident.
  4. DELETE tool call on fixture agent is blocked and appears in pending-approvals; read-only SELECT passes and is logged.
  5. Approver rejects a pending write → denial, no side effect applied to fixture database.
- Docker Compose smoke: builds image, starts service, runs `test/docker-smoke.sh` exercising acceptance 1–3 over HTTP.
- Local run: `npm start` serves http://localhost:4173 dashboard.

## Acceptance checks (M1)
Automated/command-level (must pass before M1 sign-off):
- `npm ci` succeeds on a clean checkout.
- `npm test` runs `node --test test/smoke.mjs` and all acceptance smoke tests pass.
- `node --test` has exit code 0 on clean checkout.
- `npm start` (or `docker compose up`) serves http://localhost:4173 dashboard (manual smoke recorded in PR notes).
- No uncommitted changes in product tree after tests run (tests use temp dirs).

Manual/functional smoke (recorded in PR description):
- Register sample repo, make uncommitted developer edit to a file the agent won't touch.
- Agent changes payment route, db config, deletes tracked file.
- Preview shows exactly those agent changes before applying.
- Rollback restores agent-changed files to baseline; developer's uncommitted edit remains untouched.
- Dashboard lists sessions/snapshots/operations; audit ledger view shows tamper-evident records; tampering detection works.

## Dependencies
- Node.js >=24 and npm (documented minimum).
- Runtime libs: `express`, `node:sqlite` (built-in in Node 24), `node:crypto` (hash-chain), `node:child_process` (git), `node:fs`/`node:path`.
- No external network calls at runtime for core experience (bundled data only).

## Risks
- Agent changed files vs developer edited same file: baseline captured BEFORE agent run but AFTER developer's pre-agent edits, so rollback restores to baseline preserving developer's pre-agent work; files agent didn't touch are never modified by rollback (developer work during/after session preserved).
- Untracked files created by agent: rollback removes them (tracked vs untracked distinction via git ls-files).
- File deletion detection: missing tracked files at rollback time are restored from baseline content.
- Binary files: content stored as text snapshot; hash-based comparison works on bytes.
- Scope creep vs full release: enforce M1/M2 boundaries; team accounts, cloud sync, GitHub PR integration, permissions, billing, observability, recovery are later milestones.

## Distribution / deployment
- npm package: `agent-undo-cloud-team-rollback`, bin `agent-undo`, `"homepage": "https://aaronwiseai.com/"`, MIT license.
- Hosted web service: Express server on localhost (PORT default 4173), SQLite DB, Docker + docker-compose.yml.
- Local dev: `npm install`, `npm start`. Production: `docker compose up --build` serves http://localhost:4173 dashboard.

## Milestone 1 — Subagent assignments (bounded, parallelizable)
To satisfy "decompose milestone one into at least two parallel subagent assignments when it has independent components...":

### Assignment A — Backend/Data Model (core types, persistence, audit, policy)
**Scope (bounded):**
- Create `src/db.js`, `src/audit.js`, `src/policy.js`, `src/fsstate.js` (tracked-file snapshot capture/compare/restore).
- Implement SQLite schema + persistence.
- Implement hash-chain audit log with tamper-evident verification.
- Implement policy engine (allow/block/require-approval per tool + risk class).
- Deliver: core persistence + audit + policy + fsstate working in isolation (CLI commands not yet implemented).

**Out of scope:** CLI commands, web UI, tests, acceptance criteria verification.

### Assignment B — CLI Commands (register, snapshot, rollback, preview)
**Scope (bounded):**
- Create `src/cli/register.js`, `src/cli/snapshot.js`, `src/cli/rollback.js`, `src/cli/preview.js`, `src/cli/index.js`.
- Implement CLI argument parsing (manual arg parsing, no extra deps).
- Integrate with backend (db, audit, fsstate, policy).
- Deliver: working CLI that registers repos, takes snapshots, previews diffs, and rolls back agent changes while preserving developer work.

**Out of scope:** Web service, tests, Docker, acceptance criteria verification.

### Assignment C — Web Service + UI
**Scope (bounded):**
- Create `src/server.js` (Express server), `src/public/` (dashboard UI).
- Implement dashboard: list sessions/snapshots/operations, preview diff, rollback confirmation, audit ledger view.
- Implement API endpoints: GET /api/sessions, GET /api/snapshots, GET /api/diff, POST /api/rollback, GET /api/audit.
- Deliver: interactive localhost web UI meeting M1 manual smoke items.

**Out of scope:** Docker smoke test, CI job, acceptance criteria verification.

### Assignment D — Tests & Acceptance
**Scope (bounded):**
- Create `test/smoke.mjs` with Node built-in test runner using temp git repo + SQLite DB.
- Implement fixture agent that makes destructive changes (deletes file, modifies db config).
- Implement acceptance criteria tests (rollback preserves dev work; deleted file restored; tamper-evident audit; blocked delete; rejected write).
- Deliver: passing acceptance smoke tests with temp repo, fixture agent, rollback verification.

**Out of scope:** Docker smoke test (will be added later), CI job (will be added later).

## Integration notes
- All assignments consume the same core types (session_id, file_hash, op_type, prev_hash, entry_hash).
- Agree on shared schema before coding: `sessions`, `snapshots`, `files`, `operations`, `audit` tables.
- Subagents must finish their bounded scope before integration — no partial commits.
- Integration happens at the end of M1: combine assignments, run acceptance tests, fix conflicts.

## Record of completed milestones / next milestone
- **In progress:** M1 (local snapshot+rollback CLI + localhost web UI preview/restore, SQLite tamper-evident audit ledger, tests, CI, README, PLAN.md) — implementation underway.
- **Next:** M2 (multi-user accounts/team auth, cloud sync, web dashboard) per milestones above.