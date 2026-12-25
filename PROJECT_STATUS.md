# INFINITE AURA — Project Status

_Last consolidated: Milestone 28 (cleanup & consolidation). For the
developer guide (install, commands, ports, structure) see README.md.
For milestone history, see the "Milestone history" section of README.md._

## What the site is today

A complete, self-contained **frontend-only** fashion storefront:

- **Immersive portal home** (`#/`) — lazy-loaded Three.js journey (M19
  route preserved), with shop/cart access throughout.
- **Classic storefront** (`#/classic`, `#/shop`, `#/product/:id`) — 16
  products, collection/category/search/sort, galleries, size/qty selection.
- **Cart** — drawer with quantity controls, persisted in localStorage.
- **Checkout** — full local validation and accurate totals, ending in an
  honest **preview notice**: no payment is taken and no order is created,
  because no backend exists yet.
- **Story page + newsletter** — newsletter is UI-only (validates email;
  its success state says plainly that no subscription happens yet).
- **Routing** is hash-based (`#/shop?collection=…`), so the built site is
  plain static files — no server rewrites required.

## Quality state

- `npm run quality` (lint + 67 unit/integration tests + production build)
  is green.
- Accessibility: axe structural checks pass in jsdom; real-browser axe
  runs in CI (Playwright) with contrast findings reported for design
  review.
- Playwright E2E/visual suites are configured for CI
  (`.github/workflows/quality.yml`) and collect cleanly, but were not
  executed in the sandbox where they were written (browser download
  blocked) — treat first CI runs as the real baseline.

## Known unfinished backend functionality

1. Payment processing (UPI / card / COD) — not connected.
2. Order creation, receipts and fulfilment emails — not connected.
3. Newsletter list storage — not connected.
4. Social links point at platform roots; real handles TBD at launch.

The frontend never simulates these: every surface states the preview
truth (checkout notice, newsletter copy, `.env.example`).

## Known visual debt (honest)

The 3D world still reads "architectural render" to the art director's
eye. M21–M27 improved materials, grounding, lighting balance and
rendering configuration, and the Visual Realism Rescue (M27) fixed
foliage form, terrain grain and sky resolution. Remaining candidates
(crown silhouettes up close, parametric terrain regularity, smooth
canvas sky) need a **rendered** viewing pass to judge — that requires a
browser (human preview or CI screenshots), not more blind code changes.

## Working agreements

- One dev server (`npm run dev`, :5173), one preview (`npm run preview`,
  :4173). Kill stale instances before starting new ones — see README.
- `npm run clean` removes build/test artifacts (`dist/`, `test-results/`,
  `e2e/screenshots/`).
- No behaviour changes during cleanup milestones; catalogue, pricing,
  placements, journey and brand identity are protected.
