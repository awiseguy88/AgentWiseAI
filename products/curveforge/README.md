# CurveForge

**AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit https://aaronwiseai.com/**

CurveForge is a complete, browser-only CSS `cubic-bezier()` easing curve editor. Drag the P1/P2 control points on a unit-square canvas, watch the Bézier path render in real time, inspect any point on the curve, and copy ready-to-use CSS snippets and shareable permalinks — no uploads, no accounts, no network calls after the bundle loads.

## About AaronWiseAI

AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit https://aaronwiseai.com/

## Features

- **Unit-square canvas with grid** — X axis clamped to [0, 1]; Y unbounded for overshoot and undershoot curves (REQ-01, REQ-02).
- **Draggable P1/P2 handles** — mouse or touch drag, X clamped to [0, 1], Y free (REQ-02).
- **Real-time Bézier path rendering** — deterministic sampled cubic Bézier, redrawn live as you drag (REQ-03).
- **Hover inspection** — shows the nearest curve point as (x, y) plus progress % (REQ-04).
- **Live CSS snippet** — `cubic-bezier(x1, y1, x2, y2)` updates as you edit; one-click copy (REQ-14).
- **Keyboard nudging** — `1`/`2` select a handle; arrow keys nudge by 0.01, Shift+arrows by 0.1 (REQ-05).
- **Animation preview** — Play/Pause/Restart with duration control, running on the curve's timing (REQ-06, REQ-07).
- **Out-of-range Y warning** — indicator when a control point leaves 0–1 (REQ-16).
- **Library** — save/load/rename/delete curves, persisted in localStorage (REQ-08, REQ-10).
- **Import/Export** — library as JSON (REQ-09).
- **Permalinks** — `?curve=P1x,P1y,P2x,P2y`, generated on copy and loaded on page load; malformed links fall back to default with a toast (REQ-11, REQ-12, REQ-13).
- **Compare mode** — overlay library curves as ghost animations (REQ-15).
- **Reduced motion** — honors `prefers-reduced-motion` (REQ-18).
- **Responsive** — single-column layout at or below 640px (REQ-17).
- **Keyboard-only operability** — all actions reachable from the keyboard, no focus traps (REQ-19).
- **Deterministic rendering** — fixed sampling and bisection; no randomness (REQ-20).

## Fixtures

| Name | Curve | Use |
| --- | --- | --- |
| Ease-out | `cubic-bezier(0.25, 0.1, 0.25, 1)` | Gentle deceleration |
| Bounce | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Overshoot beyond 100% |
| Sharp entry | `cubic-bezier(0.55, 0.055, 0.675, 0.19)` | Slow start, fast finish |

## Install & run

```bash
cd products/curveforge
npm install
npm run dev        # local dev server
npm run build      # typecheck + static Vite build
npm run preview    # serve the build locally
npm run typecheck  # tsc --noEmit
npm test           # Vitest unit tests
```

No server, no API keys, no network calls. The library persists in your browser's localStorage.

## Privacy

Your curves never leave your device. Everything runs client-side; localStorage is the only persistence.

## About this build

CurveForge was rebuilt from scratch with original code, branding, copy, and assets as part of the AgentWiseAI open-source tool collection.

Part of the AaronWiseAI open-source tool collection — https://aaronwiseai.com/