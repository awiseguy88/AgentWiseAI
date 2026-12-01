# CompressLab — PLAN

## Goal
Rebuild CompressLab as a complete, original, browser-only image compression application in `products/compresslab/`. Users select or drag-and-drop JPEG/JPG/PNG images, view per-image original size/dimensions, compress client-side with adjustable quality (1–100, default 80), view compressed size and savings percentage, download compressed images individually or as "Download All" (ZIP), with batch support, per-item quality overrides, remove/clear-all, inline validation errors, limit enforcement (max 50 files, max 25 MB per file), per-item processing state, privacy statement, and reset. Runs fully client-side with no uploads, no accounts, and no network after load.

## Users
- Developers and AI-agent builders who need fast, private image compression without uploading files anywhere.
- Anyone needing a local-only tool to shrink JPEG/PNG images before sharing or archiving.

## Files
- `PLAN.md` — this file: goal, users, files, test strategy, acceptance checks.
- `LICENSE` — MIT license.
- `README.md` — About AaronWiseAI section, features mapped to FR-IDs, install/build/test/demo instructions, fixtures, architecture, footer.
- `package.json` — homepage `https://aaronwiseai.com/`, scripts `dev`/`build`/`preview`/`typecheck`/`test`.
- `index.html` — app entry.
- `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.gitignore` — build/test configuration.
- `src/types.ts` — shared types (image item states, validation errors).
- `src/constants.ts` — limits (max 50 files, 25 MB per file) and default quality 80.
- `src/core/compress.ts` — client-side compression via Canvas `toBlob`/`toDataURL` (FR-003).
- `src/core/format.ts` — byte/percent formatting helpers.
- `src/core/zip.ts` — minimal ZIP writer for "Download All" (FR-013).
- `src/fixtures.ts` — programmatic synthetic fixture generation (no external assets).
- `scripts/generate-fixtures.mjs` — generates binary fixtures into `fixtures/`.
- `src/main.ts` — app bootstrap and UI (file picker + drag/drop, quality controls, item list, downloads, errors).
- `src/styles.css` — vanilla CSS layout.
- `tests/*.test.ts` — vitest tests: validation, compression math, limits, error isolation, quality bounds.
- `fixtures/` — generated: `sample-photo.jpg` (800×600), `sample-graphic.png` (400×300), `sample-small.jpg`, `not-an-image.txt`, `corrupt.png`, `expected-sizes.json`.

## Test strategy
- Unit tests with vitest (Node environment, no GPU canvas required): validation (unsupported type, empty selection, corrupt input), limit enforcement (50 files, 25 MB), quality bounds clamping (1–100), savings % formula `(1 - compressed/original) * 100`, filename generation, download-all ZIP integrity, error isolation (corrupt item does not block others).
- Integration-style flow test: load fixtures → set quality 80→30 → verify size change → simulate downloads.
- Fixtures are generated programmatically by `scripts/generate-fixtures.mjs` with deterministic content.
- Manual demo verified in browser: open `products/compresslab/index.html`, drop fixtures, compress, adjust quality, download, error on `not-an-image.txt`, clear all.

## Acceptance checks (AT-01–AT-10)
- AT-01: Load `fixtures/sample-photo.jpg` → quality 80 → compressed size < original, dimensions unchanged.
- AT-02: quality 50 → compressed size < quality-80 size.
- AT-03: Load PNG → output is JPEG (or optimized PNG).
- AT-04: Load 3 images → batch → all 3 processed, 3 download links.
- AT-05: Drag/drop 2 images → same as file input.
- AT-06: Empty state → no errors, download disabled.
- AT-07: Very large image (10000×10000) → handles gracefully.
- AT-08: "Download All" → ZIP with all compressed images.
- AT-09: File size display shows original, compressed, % reduction.
- AT-10: Reset → clears all loaded images.

CI runs `npm ci`, `npm run typecheck`, `npm run build`, `npm test`.