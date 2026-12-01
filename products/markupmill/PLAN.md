Markupmill — Browser-only HTML Formatter and Minifier

Goal: A client-side web app that beautifies or minifies HTML, fully in the browser
with paste/file/drag-drop input, configurable options, and deterministic output.

Users:
- Web developers and UI designers who want to quickly re-indent messy HTML or
  minimize HTML size before deployment.

Files (first release — Milestone 1):
- products/markupmill/index.html — shell with <div id="app"></div> and CDN vite
  + inlined CSS + entry script
- products/markupmill/package.json — module type, MIT license, dev deps
  vite, vitest, happy-dom; scripts: dev, build, preview, typecheck, test
- products/markupmill/tsconfig.json — ES2022, DOM lib, strict, moduleResolution
  bundler, noEmit
- products/markupmill/vite.config.ts — base: './', outDir: 'dist', emptyOutDir
- products/markupmill/LICENSE — MIT License text
- products/markupmill/README.md — About AaronWiseAI section/line/footer per repo
  conventions, per product README template
- products/markupmill/src/main.ts — mount point, styles import
- products/markupmill/src/ui/app.ts — root UI component
- products/markupmill/src/engine/format.ts — beautify (indent, line-wrap)
- products/markupmill/src/engine/minify.ts — minify (remove comments,
  collapse whitespace, shorten quotes, trim void slashes)
- products/markupmill/src/types.ts — shared types (Mode, Option, Token, Output)
- products/markupmill/src/fixtures/sample-messy.html, sample-long.html,
  sample-commented.html
- products/markupmill/test/AT-01.test.ts through test/AT-11.test.ts
- products/markupmill/src/index.html fixtures served as test data URLs

Test Strategy:
- AT-01: `<div><p>Hello</p></div>` → Beautify (2-space) → properly indented output
- AT-02: `<pre>  keep\\n  this  </pre>` → Beautify → `<pre>` content unchanged
- AT-03: Long attribute list >80 chars + wrap enabled → attributes split across lines
- AT-04: `<span>a</span><span>b</span>` → Beautify → inline spans on same line
- AT-05: `<div>  <p>Hello</p>  </div>` → Minify → `<div><p>Hello</p></div>`
- AT-06: `<!-- comment --><div>x</div>` → Minify (remove-comments) → `<div>x</div>`
- AT-07: `<pre>  keep\\n  this  </pre>` → Minify → `<pre>` content unchanged
- AT-08: `<input type="text" />` → Minify (shorten-quotes + trim-slashes) → `<input type=text>`
- AT-09: 500-byte input → Beautify → stats show input/output bytes and % difference
- AT-10: Copy → clipboard contains output; toast "Copied!" appears
- AT-11: Download → markupmill-beautified.html / markupmill-minified.html saved

Dependencies (package.json):
- vite ^6, typescript ^5.7, @types/react ^18.3 (optional, kept minimal)
- vitest ^2, happy-dom for DOM testing
- No heavy bundling deps — keep it lean (ui primitives only, maybe preact
  compat but original repo uses React, so keep React-compatible minimal)

Milestones:
1. Scaffold: package.json, tsconfig, vite config, index.html, LICENSE, README,
   empty UI skeleton with placeholder engine stubs
2. Minify engine: comment removal, whitespace collapse outside raw elements,
   quote shortening, void-element slash trimming
3. Beautify engine: re-indentation with configurable indent (2/4 spaces/tab),
   inline vs block element handling, pre/textarea/script content preservation,
   line-wrap toggle with max-length
4. UI glue: paste/file/drag-drop input, mode toggle, option controls,
   copy-to-clipboard button, download-as-.html link, stats bar, theme toggle
   (persisted in localStorage), last-used options persisted in localStorage,
   Ctrl+Enter keyboard shortcut, responsive layout (desktop >=768px, mobile
   <=480px), large-input warning (>2 MB), clear input button
5. Parsing error recovery: warning with location, best-effort output
6. Tests: AT-01..AT-11, CI config entries, root README merge

CI integration:
- .github/workflows/ci.yml: add products/markupmill entries for npm ci, typecheck,
  build, test
- Root README: add markupmill entry with folder link, one-line description, merged PR