import { expect, test, type Page } from '@playwright/test';

// M26 browser gate: the critical customer journeys in a real browser.
// NOTE: not executed in the Arena sandbox (browser download blocked there);
// this suite runs in GitHub Actions. See README "Testing".

function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
});

test('portal homepage loads its WebGL canvas without JS errors', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/');
  await expect(page.locator('.portal-canvas canvas').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Infinite Aura' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('classic homepage → shop → category filter', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/#/classic');
  await expect(
    page.getByText('Discover your aura. Define your presence.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: /Shop the Drop/ }).click();
  await expect(page).toHaveURL(/#\/shop$/);
  await page.locator('.side-link', { hasText: /^Jeans$/ }).first().click();
  await expect(page.locator('.product-card')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('product journey: size required → add → drawer qty → persistence → remove', async ({ page }) => {
  await page.goto('/#/shop');
  await page.locator('.product-card .product-name').first().click();
  await expect(page).toHaveURL(/#\/product\//);

  await page.getByRole('button', { name: /^Add to Bag/ }).click();
  await expect(page.getByText(/Please choose a size first/)).toBeVisible();

  await page.getByRole('radio', { name: 'M', exact: true }).click();
  await page.getByRole('button', { name: /^Add to Bag/ }).click();
  const drawer = page.getByRole('dialog', { name: /Shopping bag/ });
  await expect(drawer).toBeVisible();

  await drawer.getByRole('button', { name: /Increase quantity/ }).click();
  await expect(drawer).toContainText('₹4,998');

  // Cart persists across reload.
  await page.reload();
  await page.getByRole('button', { name: /Open bag, 2 items/ }).click();
  await expect(page.getByRole('dialog', { name: /Shopping bag/ })).toContainText('₹4,998');

  // Remove the item → empty state.
  await page.getByRole('button', { name: /Remove/ }).first().click();
  await expect(page.getByText(/Your bag is empty/)).toBeVisible();
});

test('checkout: validation rejects bad data; valid data ends in the honest preview notice', async ({ page }) => {
  await page.goto('/#/shop');
  await page.locator('.quick-add').first().click();
  await page.getByRole('dialog', { name: /Shopping bag/ }).getByRole('button', { name: /^Checkout/ }).click();
  await expect(page).toHaveURL(/#\/checkout$/);

  await page.getByRole('button', { name: /Place Order/ }).click();
  await expect(page.getByText('Enter a valid email address.')).toBeVisible();
  await expect(page.getByText('Enter a 6-digit PIN code.')).toBeVisible();

  await page.getByLabel('Full name').fill('Aarav Sharma');
  await page.getByLabel('Mobile number').fill('9876543210');
  await page.getByLabel('Email address').fill('aarav@example.com');
  await page.getByLabel('Address').fill('12 MG Road, near the bakery');
  await page.getByLabel('City').fill('Thiruvananthapuram');
  await page.getByLabel('PIN code').fill('695001');
  await page.getByLabel('State').fill('Kerala');
  await page.getByRole('button', { name: /Place Order/ }).click();

  await expect(page.getByText(/Not placed/)).toBeVisible();
  await expect(page.getByText(/no payment was taken and no order was created/)).toBeVisible();
  // Bag untouched by the preview submission.
  const stored = await page.evaluate(() => localStorage.getItem('infinite-aura-cart-v1'));
  expect(stored).toContain('eclipse-oversized-tee');
});

test('mobile navigation opens from the header (small viewports only)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.use.viewport!.width > 900, 'mobile viewports only');
  await page.goto('/#/shop');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.getByRole('button', { name: /Shop All/ })).toBeVisible();
});

test('footer Philosophy link lands on the story section (M26 router regression)', async ({ page }) => {
  await page.goto('/#/shop');
  await page.getByRole('button', { name: 'Philosophy' }).click();
  await expect(page).toHaveURL(/#\/story#philosophy$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('presence');
});
