# BarForge

**AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit [https://aaronwiseai.com/](https://aaronwiseai.com/).**

BarForge is a complete, browser-only 1D barcode generator studio. Create linear barcodes — Code 128, Code 39, EAN-13, UPC-A, ITF, Code 93, and MSI — entirely client-side, with live SVG preview, batch generation, and SVG/PNG export. No uploads, no network calls after load, works offline.

> **Privacy:** Your data never leaves your browser.

## About AaronWiseAI

AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit https://aaronwiseai.com/

## Supported Symbologies

| Symbology | Input | Notes |
|-----------|-------|-------|
| Code 128 | Full ASCII | Auto A/B/C mode switching; GS1-128 via `\\F` escape (FR-029) |
| Code 39 | 0-9, A-Z, -.$/+% space | Human-readable text included |
| EAN-13 | 12 digits (+ check) | Auto-computes checksum (FR-023) |
| UPC-A | 11 digits (+ check) | Auto-computes checksum (FR-023) |
| ITF | Numeric, even length | Interleaved 2 of 5 |
| Code 93 | Full ASCII | Two check characters C and K |
| MSI | Numeric | Optional Mod 10 / Mod 11 checksum |

## Features

- **Single-value mode** with live SVG preview (FR-015)
- **CSV batch**: paste or upload, column mapping, generate many barcodes (FR-016)
- **JSON batch**: parse array, map fields, generate many (FR-017)
- **Sequence generator**: prefix, range, increment, zero-pad, suffix (FR-018)
- **Module width** control 1–4 px (default 2 px) (FR-008)
- **Bar height** control 20–200 px (default 80 px) (FR-009)
- **DPI** 72 / 96 / 150 / 300 / 600 for PNG raster size (FR-010)
- **Rotation** 0° / 90° / 180° / 270° (FR-011)
- **Quiet zone**: auto 10× module or custom millimetres (FR-012)
- **Human-readable text** toggle, font family, font size (FR-013)
- **Output**: SVG vector and PNG raster (FR-014)
- **Batch preview grid** with thumbnails and pagination (FR-019)
- **Download** individual files or ZIP archive (FR-020)
- **Input validation** per symbology with inline errors naming the position (FR-022, FR-024)
- **Keyboard shortcuts**: Ctrl+Enter generate, Ctrl+S download all, Esc clear (FR-028)
- **Responsive**: desktop and tablet usable (FR-027)

## Install & Run

```bash
cd products/barforge
npm install
npm run dev
```

Open the local URL printed by Vite (typically http://localhost:5173).

## Build (static `dist/`)

```bash
cd products/barforge
npm run build
```

Produces a fully static, deployable `dist/` folder with no server-side dependencies.

## Test

```bash
cd products/barforge
npm test
```

Covers AT-01 through AT-10: Code 128 round-trip, EAN-13/UPC-A auto checksum, Code 39 text, ITF even length, invalid-character position errors, sequence generation, batch CSV/ZIP, PNG dimensions at 300 DPI, and rotation viewBox.

## Fixtures

All fixtures are generated programmatically:

- `fixtures/samples.json` — EAN-13/UPC-A (12- and 13-digit variants), Code 39 valid/invalid character sets
- `fixtures/csv-sample.csv` — batch CSV with 6 rows
- `fixtures/json-sample.json` — batch JSON array with 3 objects
- `fixtures/sequence-config.json` — sequence generator config sample

## License

MIT — see [LICENSE](LICENSE).

---

Part of the AaronWiseAI open-source tool collection — https://aaronwiseai.com/
