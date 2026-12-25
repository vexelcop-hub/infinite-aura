import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// Visual baseline capture (M26): screenshots per route × viewport project,
// written to e2e/screenshots/<project>/<route>.png and uploaded as a CI
// artifact. These are review baselines, NOT auto-approved snapshots:
// a human inspects diffs against the previous run's artifact before
// accepting changes. (Playwright's toHaveScreenshot can be layered on
// later once a trusted baseline exists.)
const ROUTES: { name: string; path: string; settle?: () => Promise<void> }[] = [
  { name: 'portal', path: '/' },
  { name: 'classic', path: '/#/classic' },
  { name: 'shop', path: '/#/shop' },
  { name: 'product', path: '/#/product/eclipse-oversized-tee' },
  { name: 'story', path: '/#/story' },
  { name: 'checkout-empty', path: '/#/checkout' },
];

for (const route of ROUTES) {
  test(`screenshot: ${route.name}`, async ({ page }, testInfo) => {
    await page.goto(route.path);
    if (route.name === 'portal') {
      // Let the WebGL canvas paint its first frames.
      await expect(page.locator('.portal-canvas canvas').first()).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(2500);
    } else {
      await page.waitForLoadState('networkidle').catch(() => undefined);
      await page.waitForTimeout(800);
    }
    const dir = `e2e/screenshots/${testInfo.project.name}`;
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/${route.name}.png` });
  });
}

// Milestones 30/31: same-camera captures along the whole journey at fixed
// scroll fractions — opening approach, pavilion approach (late prelude),
// under the crossing, first garment valley, the pleat/mid-world garments,
// the late valley and the terminus. Fractions are of the total scrollable
// journey height, identical across runs and viewport projects, so CI
// screenshots form a comparable before/after series for the photographed
// landscape. CI runs these; the sandbox cannot (no WebGL).
test('screenshot: photographed valley journey views', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.locator('.portal-canvas canvas').first()).toBeVisible({ timeout: 30_000 });
  // Lazy GLB/HDRI/ground assets swap in after the first frames; wait for
  // the asset fetches to drain before capturing (bounded, not fixed).
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => undefined);
  const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  const views = [
    { name: 'opening-approach', fraction: 0.03 },
    { name: 'pavilion-approach', fraction: 0.22 },
    { name: 'crossing-exit', fraction: 0.4 },
    { name: 'first-garment-valley', fraction: 0.52 },
    { name: 'mid-world-garments', fraction: 0.68 },
    { name: 'late-valley', fraction: 0.85 },
    { name: 'terminus', fraction: 0.97 },
  ];
  for (const view of views) {
    await page.evaluate((y) => window.scrollTo(0, y), maxScroll * view.fraction);
    await page.waitForTimeout(1600);
    const dir = `e2e/screenshots/${testInfo.project.name}/photographed-valley`;
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/${view.name}.png` });
  }
});

// Milestone 01 "The Impossible Portal": isolated `#/world-preview` capture
// series at the brief's recognition-success scroll fractions —
// initial mysterious framing (0.0), architectural reveal (0.2), platform
// approach (0.5), crossing dark opening (0.65), first-world-almost-revealed
// (0.85). Compared against the previous run's CI artifact; CI-only here
// (the sandbox has no WebGL).
test('screenshot: world-preview portal journey views', async ({ page }, testInfo) => {
  await page.goto('/#/world-preview');
  await expect(page.locator('.world-canvas canvas').first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => undefined);
  const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  const views = [
    { name: '01-initial-mysterious', fraction: 0.0 },
    { name: '02-architectural-reveal', fraction: 0.2 },
    { name: '03-platform-approach', fraction: 0.5 },
    { name: '04-crossing-dark-opening', fraction: 0.65 },
    { name: '05-first-world-glimpse', fraction: 0.85 },
  ];
  for (const view of views) {
    await page.evaluate((y) => window.scrollTo(0, y), maxScroll * view.fraction);
    await page.waitForTimeout(1600);
    const dir = `e2e/screenshots/${testInfo.project.name}/world-preview`;
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/${view.name}.png` });
  }
});
