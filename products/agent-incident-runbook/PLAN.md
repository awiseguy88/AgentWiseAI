# Agent Incident Response Runbook — Plan

## Goal
Build a self-hosted, open-source Node.js + SQLite + browser UI tool that ingests agent run traces and tool-call logs, maps each run's tools as reversible/irreversible, and runs a 5-phase incident workflow: detect (loop/cost/irreversible signals), triage (severity matrix by reversibility and blast radius), contain (one-click kill switch and scoped tool disable that fail closed), recover (compensating-action checklist and staged canary re-enable), and learn (promote the failing trace into a regression fixture).

## Users
- Platform, ops, and engineering teams running AI agents that take real actions (ticket triage, refunds, deployments, coding agents on remote VMs).
- Teams who are paged when something goes wrong with an agent and have no agent-specific playbook.
- Anyone who wants a self-hosted, open-source tool that turns each incident into a permanent regression eval.

## What it ships (Milestone 1)
- SQLite database (`src/db.js`) for runs, tool_calls, incidents, kill_switches, compensating_actions, regression_fixtures.
- JSONL ingestion (`src/ingest.js`) that parses agent run traces and normalizes them into the database.
- Reversibility map (`src/tools.js`) mapping tools to reversible/irreversible and blast radius.
- Detection phase (`src/detect.js`) that detects loop signals, cost spikes, and irreversible calls.
- Triage phase (`src/triage.js`) that assigns SEV1/SEV2/SEV3 severity based on reversibility and blast radius.
- Containment phase (`src/contain.js`) with kill switch and scoped tool disable (fail-closed).
- Recovery phase (`src/recover.js`) with compensating-action checklist and staged canary re-enable.
- Learn phase (`src/learn.js`) that promotes incident traces to regression fixtures.
- Express server (`src/server.js`) with REST API and browser UI.
- Docker Compose + Dockerfile for self-hosted deployment.
- Tests: `test/core.test.mjs` covering all acceptance checks.
- Fixtures: `fixtures/cost-loop-243.jsonl` (243-run cost loop), `fixtures/irreversible-call.jsonl` (irreversible tool call), `fixtures/clean-trace.jsonl` (clean trace with zero incidents).
- PLAN.md, package.json (with homepage), LICENSE (MIT), README.md (About AaronWiseAI + footer), .gitignore.

## Files
```
agent-incident-runbook/
  PLAN.md
  package.json
  LICENSE
  README.md
  .gitignore
  Dockerfile
  docker-compose.yml
  src/
    index.js            module entrypoint, re-exports
    db.js               SQLite schema + persistence (node:sqlite)
    tools.js            reversibility map, severity classification
    ingest.js           JSONL ingestion + normalization + detection helpers
    detect.js           detect phase: loop/cost/irreversible signals
    triage.js           triage phase: severity matrix
    contain.js          containment phase: kill switch + fail-closed tool disable
    recover.js          recover phase: compensating actions + canary re-enable
    learn.js            learn phase: promote trace to regression fixture
    server.js           Express server, API routes, static UI serving
  public/
    index.html          dashboard UI
    app.js              browser logic
    styles.css
  fixtures/
    cost-loop-243.jsonl 243-run cost loop
    irreversible-call.jsonl irreversible tool call (DELETE)
    clean-trace.jsonl   clean trace (zero incidents)
  test/
    core.test.mjs       Node built-in test runner
    docker-smoke.sh     Docker Compose smoke script over HTTP
  data/
    .gitkeep
```

## Test strategy
- Node built-in test runner (`node --test test/core.test.mjs`) using a temporary SQLite DB:
  1. Given a fixture trace of a 243-run cost loop mixed with normal runs, the console raises one SEV2 cost-loop incident with a per-stage timeline and halts the fixture run via kill switch.
  2. Given an irreversible tool call (send_email/delete) with no approval, it raises SEV1 and lists the compensating action.
  3. A clean trace produces zero incidents.
- Docker Compose smoke: builds image, starts service, runs `test/docker-smoke.sh` exercising acceptance criteria over HTTP.
- Local run: `npm start` serves http://localhost:3000.

## Acceptance checks (from issue #228)
1. Given a fixture trace of a 243-run cost loop mixed with normal runs, the console raises one SEV2 cost-loop incident with a per-stage timeline and halts the fixture run via kill switch.
2. Given an irreversible tool call (send_email/delete) with no approval, it raises SEV1 and lists the compensating action.
3. A clean trace produces zero incidents.
4. A promoted regression fixture fails on the pre-fix build and passes after.

## Remaining milestones (planned, not in this ticket)
- Milestone 2: multi-tenant auth, per-agent budgets and rate limits, GitHub/agent-log integration, rollback version pinning.
- Milestone 3: incident-to-eval regression suite, advanced alerting, integrations with PagerDuty/Slack.

## Footer / About requirement
README includes an "About AaronWiseAI" section and footer link matching repository conventions; package.json includes `"homepage": "https://aaronwiseai.com/"`.