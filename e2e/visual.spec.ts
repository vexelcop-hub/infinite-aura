import { mkdirSync, writeFileSync } from 'node:fs';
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
// protects commerce routes (below) and the Impossible Portal world
// (the root `/` homepage, desktop + mobile only).
const ROUTES: { name: string; path: string }[] = [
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

// "The Impossible Portal": root-`/` capture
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
async function captureJourney(
  page: import('@playwright/test').Page,
  testInfo: import('@playwright/test').TestInfo,
  views: { name: string; desktop: number; mobile: number }[],
) {
  test.skip(
    !['desktop-1440x900', 'mobile-390x844'].includes(testInfo.project.name),
    'world WebGL journey: desktop + mobile viewports only',
  );
  await page.goto('/');
  // Explicit real-WebGL gate (M04 fast capture pipeline): without a
  // functioning WebGL context no screenshots are taken at all — a
  // fallback render must fail here loudly, never pass as 3D evidence.
  const hasWebGL = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  });
  expect(hasWebGL, 'real WebGL context required for world captures (SwiftShader/ANGLE)').toBe(true);
  // Real WebGL readiness — a fallback render must fail here, never pass.
  await expect(page.locator('.world-canvas canvas').first()).toBeVisible({ timeout: 30_000 });
  // Phase 07 diagnostics: page console errors (incl. three shader
  // program errors) are harvested into worldstate JSON files that
  // publish with the evidence frames — CI job logs are not
  // sandbox-readable, so frame forensics ride the evidence branch.
  const pageLogs: string[] = [];
  page.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && pageLogs.length < 60) {
      pageLogs.push(`${m.type()}: ${m.text().slice(0, 600)}`);
    }
  });
  page.on('pageerror', (err) => {
    if (pageLogs.length < 60) pageLogs.push(`pageerror: ${String(err).slice(0, 600)}`);
  });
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
  const isDesktop = testInfo.project.name === 'desktop-1440x900';
  for (const view of views) {
    const fraction = isDesktop ? view.desktop : view.mobile;
    await settleAt(maxScroll * fraction, fraction);
    const dir = `e2e/screenshots/${testInfo.project.name}/world-preview`;
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/${view.name}.png` });
    const diag = await page
      .evaluate(() => {
        const w = window as unknown as { __auraCam?: unknown; __auraDiag?: () => unknown };
        return { cam: w.__auraCam ?? null, diag: w.__auraDiag ? w.__auraDiag() : null };
      })
      .catch(() => null);
    writeFileSync(
      `${dir}/worldstate-${view.name}.json`,
      JSON.stringify({ view: view.name, fraction, diag, pageLogs: pageLogs.splice(0) }, null, 1),
    );
  }
}

// Fractions are global scroll fractions across the six chapters
// (opening ≤0.168, valley ≤0.335, forest ≤0.482, water ≤0.644,
// heights ≤0.817, destination →1). Views 01–05 are the M05 opening
// regression set (M05 fractions × OPENING_END_U); views 06–11 are
// the M11 full-journey review set, one or two frames per chapter at
// chapter-local midpoints, identical fractions on both devices.
// M11 split: desktop SwiftShader readback costs ~2 min/frame worst
// case, so the eleven frames cannot share one test timeout — opening
// and landscape sets run as separate tests with separate budgets.
test('screenshot: world portal journey views', async ({ page }, testInfo) => {
  await captureJourney(page, testInfo, [
    { name: '01-initial-mysterious', desktop: 0.0, mobile: 0.0 },
    { name: '02-architectural-reveal', desktop: 0.047, mobile: 0.034 },
    { name: '03-platform-approach', desktop: 0.078, mobile: 0.066 },
    { name: '04-crossing-dark-opening', desktop: 0.084, mobile: 0.078 },
    { name: '05-first-world-glimpse', desktop: 0.143, mobile: 0.143 },
  ]);
});

test('screenshot: world landscape journey views', async ({ page }, testInfo) => {
  await captureJourney(page, testInfo, [
    { name: '06-valley-reveal', desktop: 0.24, mobile: 0.24 },
    { name: '07-forest-canopy', desktop: 0.41, mobile: 0.41 },
    { name: '08-water-reveal', desktop: 0.56, mobile: 0.56 },
    { name: '09-heights-stair', desktop: 0.73, mobile: 0.73 },
    { name: '10-destination-arrival', desktop: 0.9, mobile: 0.9 },
    { name: '11-destination-editorial', desktop: 1.0, mobile: 1.0 },
  ]);
});
