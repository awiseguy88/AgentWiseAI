# Architecture Fitness Gate — PLAN

## Users
- Platform, architecture, and developer-experience teams who review AI coding agent pull requests (Claude Code, Codex, Cursor, Copilot) against a shared repo with an intended module/layer design.
- Teams who need a shared, automated gate that blocks architecture violations at PR time instead of relying on scarce senior reviewers.
- Repositories that have a clean module/layer architecture and want to enforce it mechanically.

## Complete first release (what "done" means for v1)
A self-hosted Node.js/TypeScript service that:
1. Accepts a GitHub App webhook for pull request events.
2. Clones the PR head, locates a policy pack (`.architecture-fitness-gate.yml`), and builds an import graph from the source files.
3. Evaluates the policy pack against the import graph + changed files, checking:
   - Allowed/forbidden import edges between named layers (domain, infrastructure, application, interface, etc.).
   - Module-ownership rule (changed files must fall under an owned module).
   - Change-locality budget (max files changed per PR).
4. Creates or updates a **blocking** GitHub Check Run on the PR commit with a pass/fail verdict. When the gate fails, the verdict names the exact offending file and import edge (source file, line, imported specifier).
5. Reports an **Unconfigured** state (not a silent pass) when no policy pack is found in the repository.

First-release scope:
- Import graph analyzer: parses `import`/`export`/`require`/dynamic-import statements from `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs` files; resolves relative imports to absolute file paths; indexes library/package imports by raw specifier.
- Policy pack loader: reads YAML, validates structure, applies defaults.
- Policy evaluator: matches layer globs, evaluates forbidden/allow edges, change-locality, and ownership.
- CLI runner: `npx architecture-fitness-gate check --repo <path> --policy <pack.yaml>` with pass/fail output and offending dependency path.
- GitHub App server: webhook receiver with HMAC verification, PR checkout, gate execution, check-run creation/update.
- Fixture repo: `fixtures/demo-repo/` where `src/domain/order.ts` imports `src/infrastructure/db.ts`. Unit tests in `src/domain/order.test.ts` pass in isolation, but the gate fails on the domain→infrastructure import.
- Example policy pack: `policy/example-policy.yml`.
- Tests: `src/tests/gate.test.ts` covering edge detection, forbidden import failure, boundary-move pass, and unconfigured rejection.
- CI: root `.github/workflows/ci.yml` job that runs `npm ci`, `npm run typecheck`, `npm test` in `products/architecture-fitness-gate`.
- Docker image + Helm chart (stubbed in `Dockerfile` + `helm/`).
- Documentation: `README.md`, `PLAN.md`, `LICENSE` (MIT), root `README.md` entry.

Non-goals for M1:
- Full multi-repo/team policy inheritance (future milestone).
- Per-repo dashboards, rule-change PR flow, drift history (future milestone).
- MCP endpoint serving the current rule set to agents before editing (future milestone).
- Audit export (future milestone).
- Postgres persistence (the server connects but is not yet queried in M1).
- Visual UI (the gate is a CLI + CI check, not a web dashboard).

## Milestones
### Milestone 1 — Import repo, author policy pack, blocking GitHub check, verdict with path (this delivery, implemented end-to-end now)
- Self-hosted Node/TypeScript package in `products/architecture-fitness-gate/`.
- Import graph analyzer (`src/import-graph.ts`) parsing JS/TS import/export/require/dynamic-import statements.
- Policy pack loader (`src/policy.ts`) reading YAML with layers, rules, ownership, change-locality.
- Policy evaluator (`src/policy.ts`) checking forbidden/allow edges, change-locality, ownership.
- Gate runner CLI (`src/cli.ts`) producing pass/fail verdict with offending dependency path.
- GitHub App webhook server (`src/server.ts`) that clones PR head, locates policy pack, runs gate, creates/updates blocking check run. Reports "Unconfigured" (not silent pass) when no policy pack found.
- Fixture repo (`fixtures/demo-repo/`) where domain→infrastructure import fails the gate while unit tests pass.
- Tests (`src/tests/gate.test.ts`) covering all four acceptance scenarios.
- Docker + Helm stub, README, PLAN, LICENSE, root README entry, CI job.

### Milestone 2 — Rule pack versioning in Git with drift history
- Track policy pack versions across commits; report drift between releases.

### Milestone 3 — Per-repo dashboards, rule-change PR flow, multi-repo/team policy inheritance
- Web dashboard with per-repo pass/fail trends.
- Pull-request-driven rule pack changes.
- Inheritance of policy packs from parent teams.

### Milestone 4 — MCP endpoint, audit export, Postgres persistence
- MCP server endpoint serving the current rule set to agents before editing.
- Audit export (JSON/HTML) of all gate runs.
- Full Postgres persistence of runs and policy history.

## Acceptance tests (Milestone 1)
1. **A1:** A repo with a domain→infrastructure import produces a **FAIL** verdict naming the exact file and edge (`src/domain/order.ts -> src/infrastructure/db.ts`).
2. **A2:** A repo where the boundary has been moved (rule pack updated to `allow` for that edge) produces a **PASS** verdict.
3. **A3:** A repo with no policy pack is reported as **Unconfigured** (not silently passing).
4. **A4:** `npm ci` → `npm run typecheck` → `npm test` all pass in CI.

## Risks
- Scope creep vs. Milestone 1 boundaries: mitigate by deferring dashboard/inheritance/audit features to later milestones.
- GitHub App webhook signature verification is critical: the server verifies HMAC before processing.
- Import resolution edge cases (barrel files, path aliases): M1 handles relative imports; alias resolution is a future enhancement.
- Policy pack glob matching is a minimatch subset; complex patterns may need refinement.

## Distribution / deployment
- npm package: `npm install` then `npx architecture-fitness-gate check --repo <path> --policy <pack.yaml>`.
- Docker: `docker build -t architecture-fitness-gate .` then `docker run -e GITHUB_WEBHOOK_SECRET=... -p 3000:3000 architecture-fitness-gate`.
- Helm: `helm install architecture-fitness-gate ./helm` (chart stub in this delivery).