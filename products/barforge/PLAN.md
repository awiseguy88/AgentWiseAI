# BarForge Plan

## Overview
Browser-only 1D barcode generator studio — Code 128, Code 39, EAN-13, UPC-A, ITF, Code 93, MSI with CSV/JSON batch generation, SVG/PNG export, ZIP download.

## Milestones

### Milestone 1 — Core Scaffold + Single Barcode
- [x] Set up `products/barforge/` with `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `LICENSE`
- [x] Implement all symbology encoders (Code 128, Code 39, EAN-13, UPC-A, ITF, Code 93, MSI) + validation + auto-checksum
- [x] SVG renderer with quiet zone, rotation, human-readable text, font options
- [x] PNG canvas export at configurable DPI
- [x] Single-value mode with live SVG preview

### Milestone 2 — Options / Rotation / Quiet Zone / SVG Polish
- [x] Rotation: 0/90/180/270 with correct viewBox
- [x] Quiet zone: auto 10× module or custom mm
- [x] Human-readable text toggle, font family/size
- [x] PNG DPI selection (72/96/150/300/600)
- [x] SVG best practices (preserveAspectRatio, proper encoding)

### Milestone 3 — Additional Symbologies + Batch
- [x] Code 93 full ASCII with check characters
- [x] MSI with optional Mod 10/11 checksum
- [x] CSV batch: paste/upload, column mapping
- [x] JSON batch: parse array, field mapping
- [x] Sequence generator: prefix, range, increment, zero-pad, suffix
- [x] Batch preview grid with pagination

### Milestone 4 — Validation / Polish / Docs
- [x] Input validation per symbology with inline error messages
- [x] Auto-compute EAN-13/UPC-A checksum
- [x] Privacy statement
- [x] Client-side only / offline
- [x] Responsive layout (desktop + tablet)
- [x] Keyboard shortcuts (Ctrl+Enter generate, Ctrl+S download, Esc clear)
- [x] GS1-128 via "\F" escape
- [x] Write AT-01..AT-10 tests
- [x] README, LICENSE, PLAN.md, CI, auto-merge, branch deletion
- [x] Fixtures: EAN-13/UPC-A test data, Code 39 char sets, CSV/JSON samples, sequence config
