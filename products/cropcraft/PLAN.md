# PLAN — CropCraft

## Goal
Rebuild CropCraft as a complete, original, browser-only interactive image cropper in `products/cropcraft/` meeting the approved functional scope (REQ-01–REQ-20) and acceptance checks AT-01..AT-08 in issue #213. The app runs fully client-side with no uploads, no accounts, and no network after the static bundle loads: drag-and-drop / file input image loading, interactive drag-and-resize crop box with aspect-ratio presets and custom ratio input, numeric width/height inputs, live preview of the cropped result, output format selection (Original / PNG / JPEG / WebP, browser-gated), quality slider for lossy formats, `canvas.toBlob` download, filename patterns, EXIF orientation auto-correction on load, empty/error states, keyboard shortcuts (Esc reset, Ctrl+S download), reset to full-image crop, persisted dark/light theme, and shareable URL hash encoding crop settings. All processing uses the Canvas API only — no server, no network after load.

## Users
AI agents and developers who need a fast, offline-capable image cropping tool entirely in the browser, without uploading images anywhere. Fits workflows where images must be cropped to exact dimensions and exported locally with privacy guarantees.

## Files
- `PLAN.md` — this plan (goal, users, files, test strategy, acceptance checks, remaining milestones).
- `LICENSE` — MIT license text.
- `README.md` — first heading = tool name, one-sentence who-it-helps, `## About AaronWiseAI` section, footer per BRANDING.md convention.
- `package.json` — scripts `dev` / `build` / `test` / `typecheck` / `preview`, `homepage: https://aaronwiseai.com/`, license MIT.
- `tsconfig.json` — TypeScript config (strict, ES2020, DOM lib).
- `vite.config.ts` — Vite build to static `dist/`, `base: './'`.
- `vitest.config.ts` — vitest run config with jsdom environment.
- `.gitignore` — excludes `dist/`, `node_modules/`.
- `index.html` — app shell + inline responsive markup (header, toolbar, canvas stage, empty/error states), no network assets.
- `src/index.ts` — app entry, DOM wiring, event delegation, load/exchange flow.
- `src/types.ts` — shared types (Settings, CropBox, ImageState, OutputFormat).
- `src/engine/settings.ts` — settings model, localStorage persistence (dark theme + crop settings + format/quality), defaults, reset.
- `src/engine/formats.ts` — output format set, WebP/AVIF gating via canvas mime probe.
- `src/engine/image-loader.ts` — file input / drag-drop accept (JPG/PNG/WEBP/AVIF/BMP/GIF), EXIF orientation read & auto-rotate, canvas rasterization.
- `src/engine/crop.ts` — crop box math: drag reposition within image bounds, resize handles on corners/edges, clamping, aspect-ratio presets (Free, 1:1, 4:3, 3:4, 16:9, 9:16, 3:2, 2:3, 4:5, 5:4, A4), custom ratio input, width/height numeric sync.
- `src/engine/export.ts` — cropped-result render + `canvas.toBlob` download with format/quality, filename pattern application.
- `src/engine/filename.ts` — filename pattern engine (original/crop/sequential/custom, extension by format).
- `src/engine/share.ts` — URL hash encode/decode of current crop settings (no image data in URL).
- `src/ui/shell.ts` — responsive shell layout (desktop ≥768px, mobile ≤480px), dark/light theme toggle persisted in localStorage.
- `src/ui/canvas-renderer.ts` — canvas rendering of source image + crop rectangle overlay + resize handles + live preview panel.
- `src/ui/controls.ts` — toolbar controls: aspect-ratio presets, custom ratio, width/height inputs, format selector, quality slider (hidden for PNG), reset button, download button.
- `src/ui/shortcuts.ts` — keyboard shortcuts: Esc reset crop to full image, Ctrl+S download.
- `tests/fixtures.ts` — programmatic synthetic fixture generator (1200×800 JPEG, 800×1200 PNG, 500×500 WebP-equivalent gradients; corrupt .txt).
- `tests/*.test.ts` — vitest tests mapping AT-01..AT-08 (load→crop→download dimension/format checks, ratio preset, custom ratio, clamp-to-bounds, unsupported-file warning, JPEG quality hidden-for-PNG, WebP gating).
- `tsconfig.json`, `vite.config.ts`, `vitest.config.ts` — TypeScript + Vite build + vitest config.
- `.github/workflows/ci.yml` (root) — CI job added to run `npm ci`, `npm run build`, `npm test` in `products/cropcraft`.

## Test strategy
- vitest in `node` environment with jsdom; engine tests import pure functions taking canvas-like objects — no network.
- Fixtures generated programmatically in tests (deterministic gradients) plus committed tiny fixtures for demo reproducibility.
- Each acceptance check AT-01..AT-08 has a corresponding test asserting dimensions/format/warning/UI-behavior.
- CI: `npm ci` → `npm run build` (tsc --noEmit + vite build → static `dist/`) → `npm test` (vitest run). Green on ubuntu/windows/macOS.
- Acceptance checks AT-01..AT-08 map to `tests/acceptance.test.ts`.

## Acceptance checks
- AT-01: Load 1200×800 image → crop 400×300 → download → output is 400×300 PNG.
- AT-02: Load image → select 1:1 ratio → crop box auto-adjusts to square → download → output is square.
- AT-03: Load image → enter custom width=600 height=400 → crop box updates → download → output is 600×400.
- AT-04: Load image → drag crop box partially outside bounds → crop clamps to image edge → download → output respects bounds.
- AT-05: Load unsupported file (.txt) → warning shown → no crash.
- AT-06: Load image → crop → select JPEG quality=80 → download → valid JPEG with reduced quality.
- AT-07: Load image → crop → select PNG → quality slider hidden → download → valid PNG.
- AT-08: WebP option disabled with tooltip when browser lacks WebP support.

## Milestones
### Milestone 1 — Scaffold, Load & EXIF (P0)
- `index.html` shell, empty/error states, responsive layout, dark/light theme persisted.
- File input + drag-drop image loading (JPG/PNG/WEBP/AVIF/BMP/GIF).
- EXIF orientation auto-correct on load.
- Full-image default crop box rendered on canvas with resize handles.
- `npm ci`, `npm run build`, `npm test` green; root CI + root README added.

### Milestone 2 — Crop Box & Ratios (P0)
- Drag to reposition crop box within image bounds; resize handles on corners/edges; clamping.
- Aspect-ratio presets (Free, 1:1, 4:3, 3:4, 16:9, 9:16, 3:2, 2:3, 4:5, 5:4, A4).
- Custom aspect ratio input (width:height).
- Numeric width/height inputs (pixels) sync with crop box.

### Milestone 3 — Export, Persistence, Sharing & Polish (P0)
- Live preview of cropped result.
- Output format selector Original/PNG/JPEG/WebP (browser-gated), quality slider for lossy formats hidden for PNG.
- `canvas.toBlob` download; filename pattern options.
- Keyboard shortcuts: Esc reset, Ctrl+S download.
- Reset button restores full-image crop.
- Shareable URL hash encoding crop settings (no image data).
- Fixtures sample-landscape.jpg/sample-portrait.png/sample-square.webp committed for demo reproducibility.

## Remaining milestones / notes
- All acceptance checks AT-01..AT-08 implemented end-to-end in this session.
- Environment-specific limitations (WebP/AVIF encode support) handled with capability detection and graceful fallback as specified.
