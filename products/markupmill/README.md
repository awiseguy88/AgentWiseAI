# Markupmill

Browser-only HTML formatter and minifier. Beautify or minify HTML entirely client-side with no network calls after the static bundle loads.

## Features

- **Beautify**: Re-indent nested elements with configurable indent (2/4 spaces or tab)
- **Minify**: Remove comments, collapse whitespace, shorten attribute quotes, trim void-element slashes
- **Preserve whitespace** inside `<pre>`, `<textarea>`, and `<script>` in both modes
- **Line-wrap** long attribute lists across multiple lines
- **Load** HTML via paste, file input, or drag-and-drop
- **Copy** result to clipboard with "Copied!" toast
- **Download** result as `.html` file
- **Stats bar**: input bytes, output bytes, % difference
- **Large-input warning** (>2 MB)
- **Responsive layout** (desktop ≥768px, mobile ≤480px)
- **Ctrl+Enter** keyboard shortcut to run
- **Dark/light theme toggle** (persisted)
- **Last-used options persisted** in localStorage
- **Parse-error recovery**: warning with location, best-effort output

## Quick Start

```bash
npm install
npm run dev
```

Open the URL printed by Vite in your browser.

## Build

```bash
npm run build
```

Output goes to `dist/`.

## Tests

```bash
npm test
```

## License

MIT

## About AaronWiseAI

AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit https://aaronwiseai.com/

Part of the AaronWiseAI open-source tool collection — https://aaronwiseai.com/
