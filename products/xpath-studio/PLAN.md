# XPath Studio — PLAN

## Goal
Rebuild XPath Studio as a complete, original, browser-only XPath 1.0 query tool in `products/xpath-studio/`. Users paste or type XML text (or upload a `.xml`/`.txt` file), enter an XPath expression, and see evaluation results live as they type — entirely client-side with no network calls after the static bundle loads.

## Users
- Developers and testers debugging XPath expressions against XML documents.
- Anyone needing an offline-capable, client-side XPath tester with live feedback.

## Files (planned)
- `PLAN.md` — this plan, milestones, and acceptance checks.
- `LICENSE` — MIT license.
- `README.md` — setup, usage, architecture, fixture/demo instructions, privacy statement, About/footer.
- `package.json`, `package-lock.json` — project metadata (homepage https://aaronwiseai.com/), scripts (`dev`, `build`, `preview`, `test`, `typecheck`), devDependencies (typescript, vite, vitest).
- `tsconfig.json` — TypeScript config.
- `vite.config.ts` — Vite build config, static `dist/` output.
- `vitest.config.ts` — Vitest test config.
- `index.html` — app entry.
- `src/main.ts` — app bootstrap and UI wiring.
- `src/styles.css` — vanilla CSS, responsive layout, dark/light theme.
- `src/types.ts` — shared types (results, parse errors, theme settings).
- `src/core/xml.ts` — XML parse, serialize, pretty-print helpers.
- `src/core/xpath.ts` — XPath evaluation using native `document.evaluate` (FR-004, FR-019), result formatting, namespace handling guidance.
- `src/state/settings.ts` — localStorage persistence of XML/query/options/theme.
- `src/fixtures.ts` — embedded fixture constants (sample-library.xml, sample-namespaced.xml, test-queries.txt).
- `tests/xml.test.ts` — XML parsing and serialization unit tests.
- `tests/xpath.test.ts` — XPath evaluation unit tests (AT-01..AT-04).
- `tests/app.test.ts` — UI-level acceptance tests (AT-05..AT-10).
- `dist/` — static build output (generated).

## Milestones
### Milestone 1 — Core scaffold + live evaluation
- Vite + TypeScript app scaffold, static build via `npm run build`, tests via `npm test` (FR-017).
- XML Input panel: paste/type XML text (FR-001).
- Query input box for XPath expression (FR-003).
- Live evaluation: results re-evaluate as user types, debounced (FR-004).
- Result panel: each matching node on its own line (FR-005).
- Element matches render as XML (FR-006), attribute matches render as `name="value"` (FR-007), text nodes render as plain text (FR-008), scalar queries render single value (FR-009), empty match set shows "0 matches" (FR-010).
- Malformed XML shows inline parse error, no crash (FR-015).
- Invalid XPath shows inline error, no crash (FR-016).
- Uses browser built-in XPath 1.0 engine (`document.evaluate`) (FR-019).
- Client-side only, no network after load (FR-017).
- Tests for AT-01..AT-04.

### Milestone 2 — File upload, examples, namespace guidance
- Upload `.xml`/`.txt` file into XML Input panel (FR-002).
- Examples dropdown with sample queries (FR-011).
- Clear button resets XML input (FR-012).
- Copy button copies result to clipboard (FR-013).
- Default-namespace guidance: note + `*[local-name()="..."]` tip (FR-014).
- Tests for AT-05..AT-07.

### Milestone 3 — Polish + options
- Pretty-print / indent XML option (FR-020).
- Show match count badge (FR-021).
- Keyboard shortcuts: Ctrl+Enter (evaluate), Ctrl+S (copy), Esc (clear) (FR-022).
- Responsive layout (FR-023).
- Dark/light theme toggle (FR-024).
- Privacy statement: "Your data never leaves your browser" (FR-018).
- Tests for AT-08..AT-10.
- CI passes on PR: `npm ci` → `npm run build` → `npm test` green.
- README, PLAN.md, LICENSE, root README tool table entry, root CI entry.

## Acceptance Checks
### Milestone 1 — Core scaffold & live evaluation
1. **AT-01:** Paste valid XML, query `//item`, two element matches rendered as XML.
2. **AT-02:** Same XML, query `//item/@id`, two attribute matches `id="1"`, `id="2"`.
3. **AT-03:** Same XML, query `//item/text()`, two text matches `a`, `b`.
4. **AT-04:** Same XML, query `count(//item)`, single value `2`.
### Milestone 2 — Upload, examples, namespace guidance
5. **AT-05:** Upload `.xml` file, query `//title`, copy result to clipboard.
6. **AT-06:** XML with default namespace, query `//book` returns 0 matches plus guidance.
7. **AT-07:** Malformed XML triggers inline parse error, no crash.
### Milestone 3 — Polish & options
8. **AT-08:** Invalid XPath syntax triggers inline error, no crash.
9. **AT-09:** Clear button resets XML input and result.
10. **AT-10:** App works offline after first load, no network calls.

## Remaining Notes
- All fixture XML is authored originally for this rebuild (no copying of source-product fixtures).
- XML parsing uses the browser's built-in `DOMParser`; XPath uses native `document.evaluate` (XPath 1.0).
- Everything runs client-side; no external assets or network dependencies.
[stderr]
No output returned.