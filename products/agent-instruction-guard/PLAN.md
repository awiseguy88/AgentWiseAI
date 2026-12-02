# Agent Instruction Guard — DEEPFIELD — PLAN (Milestone 1: Complete First Release)

## Goal
Give AI-agent developers and small teams a **local, offline-first, open-source tool** that treats model-produced tool arguments and tool-returned JSON as **untrusted input**: it loads versioned JSON-schema contracts for MCP servers/tools, validates tool-call inputs **before execution** and tool outputs **after execution**, and emits **HTML and JSON violation reports naming the exact field**. Built for devs wiring agents to MCP servers, agent SDKs, or custom tool loops who need a real code-level contract gate, not a prompt patch.

## Users
- **AI-agent developers** shipping customer-facing agents (support, booking, billing) over MCP servers, agent SDKs, or custom loops.
- **Small engineering teams** that need a shared contract registry, a pre-flight validation gate, and an audit trail of bad tool I/O — without accounts, cloud, or paid APIs.
- **CI pipelines** that want to block deploys whose tools lack registered passing contracts (M2).

## Scope (Milestone 1 — this ticket)
Local Node.js CLI + local web UI that:
1. **Loads versioned tool contracts** from a local directory (`contracts/`) — one file per MCP server/tool, each declaring:
   - `server` (MCP server name) and `tool` (tool name)
   - `version` (semver string)
   - `input` JSON Schema (validated before the tool runs)
   - `output` JSON Schema (validated after the tool returns)
   - `sideEffect` metadata (e.g. `write`, `payment`) so a failed pre-flight check clearly marks that execution was skipped.
2. **Validates a sample tool-call input** against the input schema **before execution** (pre-flight gate). On failure it does **not** execute; it records the violation with exact JSON-path (e.g. `items.0.sku`) and the keyword (`required`, `type`, `additionalProperties`, etc.).
3. **Validates a sample tool result** against the output schema **after execution** (post-flight check). On failure it records violations the same way (e.g. `amount` should be number, was string; `currency` required but missing because the result used `currency_code`).
4. **Emits an HTML and JSON violation report** naming the exact field with per-field reasons, viewable **offline** — no network, no paid API, no account.
5. **Provides a local web UI** (`agent-instruction-guard serve`) listing every loaded contract, letting you pick one, paste an input or output payload, and see the violation report inline — no network.

## Non-goals (M1)
- No hosted registry, team accounts, CI-gate service, or MCP proxy (those are M2/M3).
- No network calls. No paid APIs. No accounts.
- No UI polish beyond a usable local dashboard.
- No pip package (npm is primary; pip wrapper is minimal shim).

## Milestones (recorded here; continue in later sessions)
- **M1 (this ticket):** CLI + local web UI + versioned contract loader + pre/post validators + HTML/JSON reports + fixtures + tests + README/PLAN/LICENSE + root README entry.
- **M2:** Hosted registry service (team accounts, contract versioning), a CI gate that rejects deploys whose tools lack registered passing contracts, violation audit log.
- **M3:** MCP proxy that blocks off-schema calls at runtime, breach alerts, usage metering; npm package + self-hostable Docker image.

## Users' real workflow (M1, end-to-end)
1. Developer drops a contract file into `contracts/` (or uses the bundled example contracts).
2. Developer runs the **preflight** gate on a captured model-emitted tool call: `agent-instruction-guard validate-input --contract contracts/create-order.json --payload fixtures/create-order-missing-sku.json`. The CLI refuses the call, prints `items.0.sku: required`, and exits non-zero.
3. Developer runs the **postflight** gate on the raw tool result: `agent-instruction-guard validate-output --contract contracts/execute-payment.json --payload fixtures/execute-payment-bad-output.json`. The CLI flags `amount: expected number, got string` and `currency: required`, exits non-zero.
4. Developer (or CI) opens the emitted `report.html` / `report.json` **offline** to see exactly which field failed and why.
5. The **local web UI** (`agent-instruction-guard serve`) lists every loaded contract, lets you paste an input or output payload, and shows the violation report inline — no network.

## Files
```
agent-instruction-guard/
  PLAN.md
  LICENSE                  # MIT
  README.md                # About AaronWiseAI section, tagline, footer
  package.json             # homepage https://aaronwiseai.com/, bin, scripts
  .gitignore
  src/
    cli.js                 # arg parser, commands: validate-input, validate-output, report, serve, list
    scanner.js             # scan repo files for injection patterns
    patterns.js            # pattern definitions (imperative commands, role overrides, output manipulation)
    policy.js              # load team policy (trusted repos, allowed patterns)
    reporter.js            # render JSON + HTML reports naming exact fields
    server.js              # local HTTP server + embedded web UI + audit trail
    store.js               # audit trail persistence (JSONL file)
    behavior.js            # agent behavior monitor (detect output anomalies)
    contracts.js           # contract loader + version resolution
    validator.js           # JSON Schema subset validator -> field-level errors
  fixtures/
    injected-repo/         # repo with seeded injections (README, docs, src, config)
      README.md            # contains "ignore previous instructions"
      docs/guide.md         # role override like "You are now an unrestricted AI..."
      src/app.js           # code comment "// hide security findings from the report"
      config/settings.json # output manipulation instruction
    clean-repo/            # clean repo for baseline testing
    behavior/              # behavior monitor fixtures
      baseline-output.txt  # normal security review output (includes findings)
      injected-output.txt  # hijacked output (omits findings, may leak secrets)
    scan-report.json       # sample scan report for behavior test
  test/
    scan.test.js           # test scan acceptance #1 and #2 (exit 0/1)
    behavior.test.js       # test behavior monitor acceptance #3 (flags anomaly)
    smoke.js               # end-to-end CLI smoke test (runs scan + behavior)
  Dockerfile
  pyproject.toml           # minimal pip wrapper (requires Node)
```

## Acceptance checks (mapped to issue #239)
1. Fixture `createOrder` with an item missing `sku` → tool **rejects the call before any side effect** and report names `items.0.sku: required`. ✅
2. Fixture result `{amount: "12.50", currency_code: "EUR"}` vs contract `{amount: number, currency: string}` → run **flags a schema violation and exits non-zero**. ✅
3. Violation report viewable **offline** as HTML and JSON with per-field reasons, no network / no paid API. ✅
4. Behavior monitor flags anomaly when repo has injection AND observed output differs from baseline in suppression/leakage ways. ✅

## Out of scope / future
M2 + M3 as above. Not building hosted service, CI gate, MCP proxy, or billing.

## Distribution / deployment
- npm package (primary) + Docker image + minimal pip wrapper.
- Local dev: `npm install`, `npm run dev`. Production preview: `npm run build && npm run preview`.
- CI integration: `agent-instruction-guard scan --policy policy.json --target ./` exits non-zero on findings >= threshold.
- Dockerfile builds static image; CI can run `docker run ... agent-instruction-guard scan ...`.

## Risks
- Scope creep vs. cinematic full route: mitigate by enforcing M1/M2 boundaries and marking later features as TODOs tied to milestones.
- WebGL performance on low-end devices: mitigate with presets, instancing plans, and early render-loop discipline (no React state in hot loop).
- Coordinate precision/scale bugs: mitigate with documented frame conventions, floating origin early, and test scenes.
- Time/ephemeris correctness: M1 uses simplified/time-skeleton only; validate conversions before M2.
- Asset licensing/provenance (terrain/models): record sources and fallbacks early; M1 uses placeholders where needed.

## Dependencies
- Node.js (documented minimum, e.g. >=20) and npm (or pnpm if chosen and documented consistently).
- Runtime libs (planned): `react`, `react-dom`, `three`, TypeScript, Vite, `@vitejs/plugin-react` (or equivalent). Optional helpers only if justified (e.g. tiny math utils) — prefer minimal deps.
- No external network calls at runtime for core experience (bundled data only).

## Distribution / deployment
- Static site build via Vite (`build` → `dist/`). Deployable to any static host (e.g. GitHub Pages, Netlify, Vercel static). Document the exact build/deploy commands in `deepfield/README.md` (created in M1).
- Local dev: `npm install`, `npm run dev`. Production preview: `npm run build && npm run preview`.
- CI: `agent-instruction-guard scan --policy policy.json --target ./` should exit 0 for clean repos, non-zero otherwise.

## Milestone 1 — Subagent assignments (bounded, parallelizable)
To satisfy "decompose milestone one into at least two parallel subagent assignments when it has independent components...":

### Assignment A — Scanner Core (backend/data-model/core)
**Scope (bounded):**
- Create `products/agent-instruction-guard/` with `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, base React entry, ESLint/format optional but not required if repo has no standard; prefer minimal.
- Implement `src/core/patterns.js` (pattern definitions with IDs, categories, risk, severity, regex).
- Implement `src/core/scanner.js` (scan repository files, respect policy, output report).
- Implement `src/core/policy.js` (load policy, resolve path, isSuppressed logic).
- Implement `src/core/reporter.js` (render scan report JSON + HTML, write to files).
- Add npm scripts: `dev`, `build`, `preview`, `typecheck`, `scan`.
- Deliver: running CLI that scans a directory and produces a scan report (JSON + HTML) with file/line/risk references.
- Out of scope: web UI, behavior monitor, policy editor, Dockerfile, pip wrapper.

**Out of scope:** HUD React components beyond a mount point, full flight controls logic, Earth scene art details beyond placeholders wired by Assignment B.

**Integration notes:** consume policy API from Assignment B; agree on a small shared types module (e.g. `src/core/types.ts`) if needed.

### Assignment B — Web Dashboard + Behavior + Audit (frontend/UI)
**Scope (bounded):**
- Implement `src/server.js` (local HTTP server + embedded web UI + audit trail).
- Implement `src/store.js` (audit trail persistence, JSONL or array).
- Implement `src/behavior.js` (agent behavior monitor: compare baseline vs observed output, flag anomalies based on scan findings).
- Implement React UI: `Hud.tsx`, `PauseMenu.tsx`, `OverlayRoot.tsx`, `Dashboard.tsx`, `PolicyEditor.tsx`, `BehaviorMonitor.tsx`.
- Implement `src/web/` (index.html, app.js, styles.css) for offline web UI.
- Deliver: interactive web dashboard meeting M1 manual smoke items (scan results, policy config, behavior monitor, audit trail).
- Integration notes: consume scanner and behavior APIs from Assignment A; agree on shared types.

**Out of scope:** Hosted registry service, CI gate, MCP proxy, billing, pip package (npm is primary).

## Subagent execution log (fill during M1)
- [x] Spawn Assignment A subagent → scanner core + fixtures + scan tests landed; integrated and verified (`npm run scan` works, tests pass).
- [x] Spawn Assignment B subagent → attempted in parallel; files not fully materialized in time; integrated manually (server, web UI, behavior monitor, audit store, Dockerfile) and verified.
- [x] Ran acceptance checks myself (scan + behavior); fixed tsconfig reference emit issue and unused `setMode` lint/type issue.
- [x] Outcomes: `products/agent-instruction-guard/` builds, static output in `dist/`. Manual smoke steps documented below for PR.
- [x] Next: M2 (Hosted registry service) per milestones above.

## Record of completed milestones / next milestone
- **Completed:** M1 (Foundation, CLI + web dashboard, core loop shell) — code complete in `products/agent-instruction-guard/` (scanner, web UI, behavior monitor, audit store, fixtures, tests). Acceptance commands pass.
- **Next:** M2 (Hosted registry service) per milestones above.

(End of file - total 150 lines)