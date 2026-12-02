# Agent Claim Guardrail

**AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit [https://aaronwiseai.com/](https://aaronwiseai.com/).**

Agent Claim Guardrail is a self-hosted Node/Express + Postgres web service that gives customer-facing AI agents a "never say" policy library, a pre-send claim scan API, an immutable answer log, and a review queue. See issue #237.

## About AaronWiseAI

AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit https://aaronwiseai.com/

## Features

- **Per-team "never say" policy library** — define exact phrases an agent must never say (pricing promises, unauthorized refunds, etc.).
- **Pre-send scan API** — `POST /api/scan` returns `block`, `flag`, or `allow` verdict before a customer sees the answer.
- **Immutable answer log** — every scanned answer is recorded with its verdict, matched rule id, and hash-chain integrity.
- **Review queue** — flagged answers are queued for compliance review.
- **Incident replay** — retrieve the exact sent answer, send time, and which rule caught or missed it.
- **Pluggable LLM judge** — deterministic heuristic default + optional OpenAI-compatible adapter for paraphrase matching.
- **Docker deployment** — `Dockerfile` + `docker-compose.yml` (app + Postgres 16).

## Install & run

```bash
cd products/agent-claim-guardrail
npm install
npm run dev
```

The dev server runs with `tsx` and falls back to an in-memory store (no Postgres needed for local dev).

## Build

```bash
npm run build
```

Compiles TypeScript to `dist/`.

## Run (production)

```bash
npm start
```

Requires `DATABASE_URL` environment variable pointing to a Postgres instance, or runs with in-memory store if not set.

## Docker

```bash
docker compose up
```

Starts the app on port 3000 and Postgres 16 with a persistent volume.

## Tests

```bash
npm test
```

Runs vitest acceptance tests covering:
- Policy library CRUD and exact-phrase matching.
- Scan engine verdicts (block/flag/allow).
- Immutable answer log with hash-chain integrity.
- Heuristic judge paraphrase detection.

## API

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/policies/:team` | List policies for a team |
| `POST` | `/api/policies` | Add a policy rule |
| `POST` | `/api/scan` | Pre-send scan (block/flag/allow) |
| `GET` | `/api/answers/:team` | List answer log for a team |
| `GET` | `/api/answers/:team/latest` | Get latest answer log entry |
| `GET` | `/api/review/:team` | List flagged answers for review |
| `GET` | `/api/verify` | Verify log integrity |

## Architecture

- `src/domain/types.ts` — shared types (Verdict, PolicyRule, Answer, Store, Judge).
- `src/domain/policy.ts` — exact-phrase matching + rule management.
- `src/domain/judge.ts` — `Judge` interface; `HeuristicJudge` (deterministic paraphrase), `OpenAiJudge` (LLM adapter).
- `src/domain/scan.ts` — scan engine orchestrating exact match + judge + verdict.
- `src/domain/log.ts` — immutable answer log + hash chain + verify.
- `src/store/memory.ts` — in-memory Store (tests / ephemeral).
- `src/server.ts` — Express app, API routes, static UI serving.
- `public/index.html`, `public/app.js`, `public/styles.css` — single-page dashboard UI.
- `tests/*.test.ts` — vitest unit + acceptance tests.
- `Dockerfile`, `docker-compose.yml` — deployment.
- `PLAN.md`, `README.md`, `LICENSE`, `package.json`, `.gitignore`.

## License

MIT — see [LICENSE](LICENSE).

---

Part of the AaronWiseAI open-source tool collection — https://aaronwiseai.com/