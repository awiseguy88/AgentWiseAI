# CropCraft

A browser-only interactive image cropper for AI agents and developers — drag and resize the crop box, pick aspect-ratio presets, live-preview, and export locally with no uploads and no server.

## Features

- **Input & parsing:** Drag-and-drop or file-picker for JPG, PNG, WebP, AVIF, BMP, GIF; unsupported files surface a warning without crashing.
- **Interactive crop box:** Drag to reposition within image bounds; resize handles on corners and edges; clamps to image edges.
- **Aspect ratio presets:** Free, 1:1, 4:3, 3:4, 16:9, 9:16, 3:2, 2:3, 4:5, 5:4, A4 plus custom width:height input.
- **Numeric width/height inputs (pixels)** sync with the crop box.
- **Live preview** of the cropped result.
- **Output formats:** Original / PNG / JPEG / WebP, browser-gated with a tooltip when unsupported.
- **Quality slider (1–100)** for lossy formats, hidden for PNG and Original.
- **Download** via `canvas.toBlob` with filename pattern options (original name, cropcraft_{width}x{height}, cropcraft_xxx, custom).
- **Reset** button restores the full-image crop.
- **Keyboard shortcuts:** Esc resets crop; Ctrl/Cmd+S downloads.
- **Dark/light theme toggle** persisted in localStorage.
- **EXIF orientation auto-correct** on load.
- **Shareable URL hash** encoding crop settings (no image data).
- **Responsive layout:** desktop ≥768px, mobile ≤480px.
- **Privacy:** your images never leave your device.

## Development

```bash
npm ci
npm run build   # tsc --noEmit + vite build → static dist/
npm test        # vitest run
```

Open `dist/index.html` or run `npm run dev` locally.

## About AaronWiseAI

AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit https://aaronwiseai.com/

Part of the AaronWiseAI open-source tool collection — https://aaronwiseai.com/