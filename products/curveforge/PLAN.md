# CurveForge — PLAN (milestone-driven build)

## Users
- UI engineers and motion designers who need to author, inspect, and compare CSS `cubic-bezier()` easing curves visually before pasting them into stylesheets.
- Anyone who wants to see how an easing curve maps input time to output progress, including out-of-range (overshoot/undershoot) curves, with shareable links and a reusable curve library.

## Complete first release (what "done" means for v1)
A deployable static web app (Vite build, TypeScript) at `products/curveforge/` that delivers the end-to-end workflow: edit P1/P2 handles on a unit-square canvas, see the cubic Bézier path and live CSS snippet, inspect any point on the curve, nudge handles with the keyboard, play/pause/restart an animation preview with duration control, save curves to a persistent local library, compare library curves as ghost animations, copy permalinks and CSS snippets, and open permalinks (`?curve=x1,y1,x2,y2`) directly. Pure client-side: no server, no auth, no network calls, localStorage only. Includes PLAN.md, MIT LICENSE, README with AaronWiseAI section/line/footer, package.json homepage, root README tool-table entry, CI job, auto-merge, and branch deletion.

## Milestones (3–6)
1. **M1 — Core editor (this milestone, implemented end-to-end now)**  
   Scaffold (Vite+TypeScript+Vitest), unit-square canvas with grid, draggable P1/P2 handles (X clamped to [0,1], Y unbounded), real-time cubic Bézier path rendering, hover inspection of (x,y) and progress %, live CSS snippet, keyboard nudging (Arrow 0.01 / Shift+Arrow 0.1), permalink generation and page-load parsing, copy permalink/CSS to clipboard, out-of-range Y warning, responsive layout (mobile ≤640px), reduced-motion support, deterministic rendering, three seeded fixtures (ease-out, bounce, sharp entry), unit tests, CI job, README, PLAN.md.

2. **M2 — Library + persistence**  
   localStorage-backed library: save/load/rename/delete curves, import/export JSON, three fixtures always available, seeded defaults restored on first load.

3. **M3 — Animation preview + compare mode**  
   Play/Pause/Restart controls, duration control, animation preview, ghost overlays for library curves in compare mode.

4. **M4 — Polish & release**  
   Toasts for malformed permalinks/out-of-range loads, full keyboard-only operability audit, E2E smoke tests (Vitest/jsdom plus Playwright where available), Vite build verification in CI, merge to main, delete branch.

## Component boundaries
- `src/core/bezier.ts` — pure cubic Bézier math: pointAt(t), solve t for x via deterministic bisection, path sampling, CSS snippet formatting. No randomness, no DOM.
- `src/core/store.ts` — library model: CRUD, import/export JSON, localStorage persistence with versioning, fixture seeding.
- `src/core/permalink.ts` — `?curve=x1,y1,x2,y2` parse/serialize, validation, fallback-to-default reporting.
- `src/ui/canvas.ts` — Canvas 2D rendering: grid, axes, curve path, handles, hover target, responsive pixel scaling.
- `src/ui/preview.ts` — animation preview loop: play/pause/restart, duration, reduced-motion gating, ghost compare overlays.
- `src/ui/app.ts` — DOM wiring, controls, toasts, keyboard handling, state coordination.
- `src/main.ts` — entry; mounts app into `#app`.

## Acceptance checks (M1)
- **Workflow A — Create & Copy:** default curve renders, dragging P1/P2 updates the CSS snippet live, copy CSS produces `cubic-bezier(x1, y1, x2, y2)` usable in CSS, refresh resets to default.
- **Workflow B — Library:** save/load/rename/delete cycle persists across reload; export yields valid JSON; import restores the library.
- **Workflow C — Permalink:** copy link yields `?curve=...`; opening that URL in a new tab loads the exact curve; malformed link falls back to default with a toast; out-of-range Y loads with the warning indicator.
- **Workflow D — Keyboard:** Tab reaches canvas with visible focus; arrow keys nudge the selected handle; Shift+arrows nudge by 0.1; no focus traps; all actions reachable via keyboard.
- **Workflow E — Animation:** play/pause/restart work; duration applies; compare mode shows ghost overlays; reduced motion disables auto-play.

## Dependencies
- TypeScript, Vite, Vitest (jsdom environment). No runtime dependencies. Dev tools per repo conventions.

## Risks
- Canvas coordinate mapping under HiDPI/responsive resizing — mitigated by device-pixel-ratio backing store + CSS size.
- Deterministic `t` solving for x — mitigated by fixed-iteration bisection with documented tolerance.
- localStorage blocked/private mode — mitigated by try/catch graceful degradation.

## Distribution/deployment
- Static Vite build to `products/curveforge/dist`; served as a static subfolder; CI runs `npm ci`, `npm run typecheck`, `npm run build`, `npm test`.