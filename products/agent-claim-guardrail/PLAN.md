# Agent Claim Guardrail — PLAN (milestone-driven build)

Self-hosted Node/Express + Postgres + Docker Compose web service that gives customer-facing AI agents a "never say" policy library, a pre-send claim scan API, an immutable answer log, and a review queue. See issue #237.

## Users
- **Support / sales ops teams** deploying customer-facing AI agents who need a list of sentences an agent must never say, plus a pre-send test before customers see the answer.
- **Compliance officers** who review flagged draft answers before they reach a customer.
- **Platform engineers** who self-host the service via Docker Compose and wire it into CI to scan agent transcripts.

## Problem it solves
Customer-facing AI agents can promise discounts, prices, or refunds the business cannot honor, and the business is liable (Air Canada bereavement-fare tribunal; Nov 2026 consumer-law analysis). Existing guardrails scan tool calls or output quality; none covers legally binding claims to customers with an immutable answer log or incident replay.

## Complete first release (v1, 3–6 milestones)
A deployable self-hosted service (Node/Express + Postgres, Docker Compose deployable) covering:
- M1: per-team "never say" policy library (exact phrases + LLM-judge paraphrase matching), pre-send scan API returning block/flag/allow, immutable answer log with policy verdict per answer, review queue for flagged answers.
- M2: team accounts/RBAC (admin writes policy, compliance officer reviews, auditor reads).
- M3: CI action scanning agent transcripts; simple CLI.
- M4: screenshot-simulation preview of risky answers; incident-replay UI showing exact sent answer, send time, and which rule caught or missed it.
- M5: evidence-packet export, retention policy, webhook alerts.

## Milestones (3–6)
1. **M1 — Core claim guardrail (this milestone, implemented now)**  
   Service scaffold (Node/Express + TypeScript), per-team policy library (CRUD), pre-send `/api/scan` endpoint returning block/flag/allow, immutable hash-chained answer log with verdict + rule id per answer, review queue listing flagged answers with reasons, incident replay detail view, pluggable LLM judge (deterministic heuristic default + OpenAI-compatible adapter), in-memory store for tests + Postgres store for production, Docker image + `docker-compose.yml` (app + Postgres), MIT license, README, PLAN.md, tests covering all acceptance criteria, CI step.

2. **M2 — Teams & RBAC**  
   Team accounts, roles (admin writes policy, compliance officer reviews, auditor reads), per-team policy scoping, session auth.

3. **M3 — CI transcript scanning**  
   GitHub Action + CLI that ingests agent transcripts, scans each customer-facing answer, posts verdicts back, and surfaces blocked/flagged answers.

4. **M4 — Screenshot-simulation preview + incident replay**  
   Render risky answers as they would appear to a customer; incident replay showing exact sent answer, send time, and which rule caught or missed it for a customer complaint.

5. **M5 — Evidence packet export, retention, webhook alerts**  
   Export an incident packet (answer, verdict, rule, evidence), configurable data retention, webhook alerts on block/flag.

## End-to-end workflow for Milestone 1 (implemented now)
1. **Scaffold**: `products/agent-claim-guardrail/` with package.json (homepage `https://aaronwiseai.com/`), tsconfig, Express server, tests via vitest.
2. **Domain layer**: `Store` interface + Memory (tests) / Postgres (production) / JsonFile (local no-DB) implementations; policy rules (phrase, severity block|flag); scan engine (exact phrase → auto-block; paraphrase via LLM judge → flag); immutable append-only answer log with hash chain.
3. **API**: `/api/health`, teams CRUD, policies CRUD, `/api/scan` (block/flag/allow + record answer), answers list/detail, review queue, review action (reviewed/dismissed/escalated), `/api/verify` (log integrity).
4. **UI**: static dashboard (vanilla JS/CSS served by Express) with tabs: Scan playground, Policy library, Review queue, Answer log / incident replay.
5. **Tests**: all acceptance criteria (5-fixture API verdicts, immutable log records verdict+ruleId per answer, paraphrase flagged by judge, exact claim auto-blocked, review queue lists flagged drafts with reasons, incident replay shows exact answer + time + rule, hash-chain verify).
6. **Deployment**: `Dockerfile` + `docker-compose.yml` (app + Postgres), README with install/build/run, PLAN.md update.
7. **Subagent execution (M1)**: decompose M1 into ≥2 parallel bounded assignments — frontend/UI and Docker/deployment — spawned in parallel while backend/tests/docs are implemented centrally; integrate results; run acceptance checks.

## Component boundaries (M1)
- `src/domain/types.ts` — shared types (Verdict, PolicyRule, Answer, Store, Judge).
- `src/domain/policy.ts` — exact-phrase matching + rule management.
- `src/domain/judge.ts` — `Judge` interface; `HeuristicJudge` (deterministic paraphrase), `OpenAiJudge` (LLM adapter).
- `src/domain/scan.ts` — scan engine orchestrating exact match + judge + verdict.
- `src/domain/log.ts` — immutable answer log + hash chain + verify.
- `src/store/memory.ts` — in-memory Store (tests / ephemeral).
- `src/store/postgres.ts` — Postgres Store (production).
- `src/store/jsonfile.ts` — JSON-file Store (local, no Postgres).
- `src/server.ts` — Express app, API routes, static UI serving.
- `public/index.html`, `public/app.js`, `public/styles.css` — single-page dashboard UI.
- `tests/*.test.ts` — vitest unit + acceptance tests.
- `Dockerfile`, `docker-compose.yml` — deployment.
- `PLAN.md`, `README.md`, `LICENSE`, `package.json`, `.gitignore`.

## Acceptance tests (M1)
Automated (must pass before M1 sign-off):
- `npm ci` succeeds on a clean checkout.
- `npm run typecheck` (tsc --noEmit) succeeds.
- `npm run build` (tsc) succeeds and emits `dist/`.
- `npm test` (vitest run) passes all tests.
- **A1** Five fixture draft answers → API blocks exactly the wrong price promise, allows the safe status update, each recorded in the immutable log with verdict + rule id.
- **A2** Paraphrased banned claim → judge flags for review; exact banned claim → auto-blocked.
- **A3** Review queue lists flagged drafts with reasons; incident replay shows exact sent answer, send time, and which rule caught or missed it.
- **A4** Hash-chain verification detects tampering; log is append-only.
- Manual smoke (recorded in PR notes): `docker compose up`, scan playground blocks a wrong price promise, review queue shows flagged drafts, incident replay shows a logged answer's exact text, time, and matched rule.

## Dependencies
- Node.js >=20, npm.
- Runtime: `express`, `pg` (Postgres client). Node's built-in `fetch` for the LLM judge adapter.
- Dev: `typescript`, `vitest`, `@types/express`, `@types/pg`, `@types/node`, `tsx`.
- Production/Postgres via `docker-compose.yml` (app + postgres:16).

## Risks
- LLM judge parity: deterministic heuristic default guarantees offline/test behavior; real LLM adapter optional via env, falls back to heuristic on error.
- Postgres unavailable in CI across ubuntu/windows/macos: tests use the in-memory store; production uses Postgres via docker-compose.
- Scope creep vs v1: enforce M1/M2 boundaries; later features tied to milestones in PLAN.md.

## Distribution / deployment
- `Dockerfile` (multi-stage: build TS → run `node dist/server.js`).
- `docker-compose.yml`: app service + postgres:16 service, healthcheck, volumes.
- Local dev: `npm install && npm run dev` (tsx) — falls back to JSON-file store without Postgres.
- Production: `docker compose up`. Document exact commands in `README.md`.

## Milestone 1 — Subagent assignments (bounded, parallelizable)
### Assignment A — Frontend UI (public/)
**Scope (bounded):** Build `public/index.html`, `public/app.js`, `public/styles.css` — a single-page dashboard consuming the documented API contract: scan playground (submit draft → block/flag/allow verdict + matched rule), policy library (add/list/delete rules), review queue (flagged answers with reasons, review action buttons), answer log / incident replay (exact answer, send time, matched rule).
**Out of scope:** backend, tests, docs.

### Assignment B — Docker + deployment (Dockerfile, docker-compose.yml, .dockerignore)
**Scope (bounded):** Multi-stage `Dockerfile`, `docker-compose.yml` (app + postgres:16 + healthcheck + volumes), `.dockerignore`.
**Out of scope:** application code, tests.

## Subagent execution log (fill during M1)
- [ ] Spawn Assignment A subagent (frontend UI) → `public/` implemented against API contract; integrated and manually smoke-tested.
- [ ] Spawn Assignment B subagent (Docker/deployment) → `Dockerfile`, `docker-compose.yml`, `.dockerignore`; build verified.
- [ ] Ran acceptance checks myself (typecheck/build/test); fixed integration issues.
- [ ] Outcomes: `products/agent-claim-guardrail/` builds, tests pass, docker compose verified.

## Record of completed milestones / next milestone
- **In progress:** M1 (Core claim guardrail).
- **Next:** M2 (Teams & RBAC).
