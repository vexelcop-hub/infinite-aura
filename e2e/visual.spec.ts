import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// Visual baseline capture (M26): screenshots per route × viewport project,
// written to e2e/screenshots/<project>/<route>.png and uploaded as a CI
// artifact. These are review baselines, NOT auto-approved snapshots:
// a human inspects diffs against the previous run's artifact before
// accepting changes. (Playwright's toHaveScreenshot can be layered on
// later once a trusted baseline exists.)
//
// CI cleanup: the retired immersive world's captures are gone — the old
// portal root frame and the M30/M31 photographed-valley journey (7 camera
// positions × 5 projects) are no longer rendered or stored. What remains
// protects commerce routes (below) and the new Impossible Portal
// (`#/world-preview`, desktop + mobile only).
const ROUTES: { name: string; path: string }[] = [
  { name: 'classic', path: '/#/classic' },
  { name: 'shop', path: '/#/shop' },
  { name: 'product', path: '/#/product/eclipse-oversized-tee' },
  { name: 'story', path: '/#/story' },
  { name: 'checkout-empty', path: '/#/checkout' },
];

for (const route of ROUTES) {
  test(`screenshot: ${route.name}`, async ({ page }, testInfo) => {
    await page.goto(route.path);
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.waitForTimeout(800);
    const dir = `e2e/screenshots/${testInfo.project.name}`;
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/${route.name}.png` });
  });
}

// Milestone 01 "The Impossible Portal": isolated `#/world-preview` capture
// series at the brief's recognition-success scroll fractions —
// initial mysterious framing (0.0), architectural reveal, platform
// approach, crossing dark opening, first-world-almost-revealed.
// Fractions are per-device from the spline arc-length mapping (see
// views below); settling waits on the scene's own progress signal
// because Lenis smoothing lags instant jumps at software frame rates.
// Compared against the previous run's CI artifact; CI-only here
// (the sandbox has no WebGL).
//
// CI cleanup: this WebGL journey runs on desktop + mobile viewports only —
// rendering the same scene across all five projects bought no extra
// signal. Smoke/a11y/DOM captures keep the full responsive matrix.
test('screenshot: world-preview portal journey views', async ({ page }, testInfo) => {
  test.skip(
    !['desktop-1440x900', 'mobile-390x844'].includes(testInfo.project.name),
    'world-preview WebGL journey: desktop + mobile viewports only',
  );
  await page.goto('/#/world-preview');
  // Explicit real-WebGL gate (M04 fast capture pipeline): without a
  // functioning WebGL context no screenshots are taken at all — a
  // fallback render must fail here loudly, never pass as 3D evidence.
  const hasWebGL = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  });
  expect(hasWebGL, 'real WebGL context required for world-preview captures (SwiftShader/ANGLE)').toBe(true);
  // Real WebGL readiness — a fallback render must fail here, never pass.
  await expect(page.locator('.world-canvas canvas').first()).toBeVisible({ timeout: 30_000 });
  // Lazy HDR/GLB assets stream in after first frames; bounded drain wait.
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => undefined);
  const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  const settleAt = async (y: number, fraction: number) => {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    // Bounded readiness instead of a blind fixed wait: scroll position
    // reached, then the scene's own progress signal (hairline bar,
    // scaleX = journey u) has caught up — Lenis smoothing (lerp 0.09)
    // lags far behind an instant jump at software-render frame rates,
    // which displaced the M05 first captures from their stages.
    await page
      .waitForFunction((yy) => Math.abs(window.scrollY - yy) < 2, y, { timeout: 15_000 })
      .catch(() => undefined);
    if (fraction > 0) {
      await page
        .waitForFunction(
          (f) => {
            const el = document.querySelector('.world-progress span') as HTMLElement | null;
            const m = /scaleX\(([0-9.]+)\)/.exec(el?.style.transform ?? '');
            return !!m && Math.abs(parseFloat(m[1]) - f) < 0.03;
          },
          fraction,
          { timeout: 45_000 },
        )
        .catch(() => undefined);
    }
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await page.waitForTimeout(400);
  };
  // Fractions from the exact spline arc-length mapping (three.js
  // CatmullRomCurve3.getPointAt in node): desktop throat mid u=0.574,
  // mobile u=0.527; reveal at z≈+32 (0.28/0.20), approach at z≈+12
  // (0.46/0.39), glimpse past exit with finale beat (0.85 both).
  const isDesktop = testInfo.project.name === 'desktop-1440x900';
  const views = [
    { name: '01-initial-mysterious', desktop: 0.0, mobile: 0.0 },
    { name: '02-architectural-reveal', desktop: 0.28, mobile: 0.2 },
    { name: '03-platform-approach', desktop: 0.46, mobile: 0.39 },
    // M05 empirical correction: at 0.57/0.53 the camera had already
    // exited (frames show open valley + portal shadow, no throat).
    // Throat interior sits ≈0.50 desktop / ≈0.46 mobile.
    { name: '04-crossing-dark-opening', desktop: 0.5, mobile: 0.46 },
    { name: '05-first-world-glimpse', desktop: 0.85, mobile: 0.85 },
  ];
  for (const view of views) {
    const fraction = isDesktop ? view.desktop : view.mobile;
    await settleAt(maxScroll * fraction, fraction);
    const dir = `e2e/screenshots/${testInfo.project.name}/world-preview`;
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/${view.name}.png` });
  }
});
