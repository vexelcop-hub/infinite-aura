# QA artifacts

Evidence from real browser sessions (headless Chromium 158 via Playwright, running against the
production build served by `npm run preview`). No screenshot here was produced from source
inspection.

## Contents

| File | What it shows |
| --- | --- |
| `01-home-desktop.jpg` … `10-notfound-desktop.jpg` | Each route at 1440×900, scrolled once so reveal animations have fired |
| `m01-home-mobile.jpg` … `m06-story-mobile.jpg` | The same core routes at 390×844 (iPhone-class, DPR 2, touch) |
| `m07-menu-mobile.jpg` | Mobile navigation drawer open |
| `m08-checkout-filled-mobile.jpg`, `m09-confirmation-mobile.jpg` | Mobile checkout completion and demo order confirmation |
| `m10-experience-*.jpg` | Mobile immersive experience at three scroll depths |
| `final-*.jpg` | Curated set for the release report (PDP, cart, checkout, story, account, orders, 404) |
| `route-audit.json` | Machine-readable audit: console errors, HTTP failures, element-level overflow, tap-target sizes, alt text, and axe-core WCAG 2.1 A/AA violations per route and viewport |

## How the audit was produced

1. `npm run build` → `npm run preview` (static production output).
2. Each route opened at both viewports; the page is scrolled to the bottom and back so
   IntersectionObserver reveals have run, then captured.
3. Per route it records:
   - console errors and uncaught page errors,
   - any HTTP response ≥ 400,
   - **element-level** overflow (a box extending past the viewport, excluding off-canvas drawer and
     clipped parallax/marquee stages) — the document-level check alone missed a real cart overflow
     that was hidden by `overflow-x: hidden`,
   - interactive targets smaller than 24×24 px,
   - axe-core `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` violations.
4. Interactive journeys (add to cart, quantity, drawer, checkout validation, demo order, reload
   persistence, mobile menu, chapter navigation) were driven through the real UI with safe test
   data. No payment was attempted.

Latest result: **16/16 route+viewport combinations with zero console errors, zero overflow, zero
WCAG 2.1 A/AA violations and no undersized targets.**

Note: the WebGL world runs on SwiftShader in this sandbox, so the immersive scene is verified for
layout, copy, navigation and fallback behaviour — not for GPU frame-rate on real hardware.
