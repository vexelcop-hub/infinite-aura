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
