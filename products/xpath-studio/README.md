# XPath Studio

**AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit [https://aaronwiseai.com/](https://aaronwiseai.com/).**

XPath Studio is a complete, browser-only XPath 1.0 query tool. Paste or type XML text (or upload a `.xml`/`.txt` file), enter an XPath expression, and see evaluation results live as you type — entirely client-side with no network calls after the static bundle loads.

> **Privacy:** Your data never leaves your browser.

## About AaronWiseAI

AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit https://aaronwiseai.com/

## Features

- **XML Input panel** — paste or type XML text directly (FR-001).
- **File upload** — load `.xml` or `.txt` files into the input panel (FR-002).
- **Query input** — enter an XPath 1.0 expression (FR-003).
- **Live evaluation** — results update as you type, debounced for responsiveness (FR-004).
- **Result rendering** — each matching node on its own line (FR-005):
  - Element matches render as XML (FR-006).
  - Attribute matches render as `name="value"` (FR-007).
  - Text nodes render as plain text (FR-008).
  - Scalar queries (`count`, `string`, `number`, `boolean`) render a single value (FR-009).
  - Empty match set shows "0 matches" (FR-010).
- **Examples dropdown** — quick access to sample queries and fixtures (FR-011).
- **Clear button** — resets XML input and results (FR-012).
- **Copy button** — copies the result to the clipboard (FR-013).
- **Default-namespace guidance** — inline note plus `*[local-name()="..."]` tip (FR-014).
- **Error handling** — malformed XML shows inline parse error; invalid XPath shows inline error; no crash (FR-015, FR-016).
- **Fully offline** — no network calls after the static bundle loads (FR-017).
- **Privacy statement** — "Your data never leaves your browser" (FR-018).
- **Built-in XPath engine** — uses the browser's native `document.evaluate` (FR-019).
- **Pretty-print option** — toggle XML indentation (FR-020).
- **Match count badge** — live count of matching nodes (FR-021).
- **Keyboard shortcuts** — <kbd>Ctrl</kbd>+<kbd>Enter</kbd> evaluate, <kbd>Ctrl</kbd>+<kbd>S</kbd> copy, <kbd>Esc</kbd> clear (FR-022).
- **Responsive layout** — usable on desktop and tablet (FR-023).
- **Dark/light theme toggle** — switch between themes (FR-024).

## Install & run

```bash
cd products/xpath-studio
npm install
npm run dev
```

Open the local URL printed by Vite (typically http://localhost:5173).

## Build (static `dist/`)

```bash
cd products/xpath-studio
npm run build
```

Produces a fully static, deployable `dist/` folder (no server-side dependencies).

## Tests

```bash
cd products/xpath-studio
npm test
```

Tests cover:
- XML parsing, serialization, pretty-print, and malformed input handling.
- XPath evaluation: element, attribute, text node, and scalar result types.
- Empty match sets and invalid XPath error handling.
- Default-namespace guidance and fixture content.
- Offline capability (no `fetch`/`XMLHttpRequest` usage in core modules).

## Fixture & demo instructions

All fixtures are authored originally for this rebuild (no copying of source-product fixtures):
- **sample-library.xml** — a plain XML library with three `<item>` entries (title, author, year).
- **sample-namespaced.xml** — the same library with a default namespace (`xmlns="http://example.com/library"`).
- **test-queries.txt** — a list of sample XPath queries (element, attribute, text, count, boolean).

In the UI, select a fixture from the **Examples** dropdown to load it, then type a query in the **XPath Query** box. Results update live.

## Architecture

- `src/types.ts` — shared types (`EvalResult`, `ParseResult`, `Settings`, `Theme`).
- `src/core/xml.ts` — XML parse (`DOMParser`), serialize (`XMLSerializer`), pretty-print, namespace guidance.
- `src/core/xpath.ts` — XPath evaluation via native `document.evaluate`, result classification and formatting.
- `src/state/settings.ts` — localStorage persistence of XML/query/options/theme.
- `src/fixtures.ts` — embedded fixture constants (sample XML and query list).
- `src/main.ts` — app bootstrap, UI wiring, live evaluation, file upload, copy, theme toggle, keyboard shortcuts.
- `src/styles.css` — vanilla CSS, responsive layout, light/dark themes.
- `tests/` — Vitest unit and acceptance tests (AT-01..AT-10).

## License

MIT — see [LICENSE](LICENSE).

---

Part of the AaronWiseAI open-source tool collection — https://aaronwiseai.com/