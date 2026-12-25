import { render } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { CartProvider } from '../context/CartContext';
import { Header } from '../components/Header';
import { Newsletter } from '../components/Newsletter';
import { Checkout } from '../pages/Checkout';
import { ProductDetail } from '../pages/ProductDetail';
import { Shop } from '../pages/Shop';

// Automated accessibility checks (axe-core in jsdom).
// Honest scope note: jsdom has no layout engine, so rules that need geometry
// (colour contrast, target size) report "incomplete" rather than pass/fail.
// What this gate reliably catches is structural accessibility: labelled
// controls, button names, image alt text, ARIA attribute/role validity.
// Full visual a11y (contrast, focus visibility) needs a real browser —
// Playwright + axe run in CI, see e2e/a11y.spec.ts.
async function expectNoViolations(container: HTMLElement) {
  const results = await axe.run(container, {
    resultTypes: ['violations'],
  });
  const relevant = results.violations.filter((v) => v.id !== 'color-contrast');
  expect(
    relevant.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

describe('accessibility (axe, structural rules)', () => {
  it('Header has no violations', async () => {
    const { container } = render(
      <CartProvider>
        <Header route={{ name: 'shop' }} />
      </CartProvider>,
    );
    await expectNoViolations(container);
  });

  it('Shop has no violations', async () => {
    const { container } = render(
      <CartProvider>
        <Shop />
      </CartProvider>,
    );
    await expectNoViolations(container);
  });

  it('ProductDetail has no violations', async () => {
    const { container } = render(
      <CartProvider>
        <ProductDetail id="eclipse-oversized-tee" />
      </CartProvider>,
    );
    await expectNoViolations(container);
  });

  it('Newsletter has no violations', async () => {
    const { container } = render(
      <CartProvider>
        <Newsletter />
      </CartProvider>,
    );
    await expectNoViolations(container);
  });

  it('Checkout (with an item) has no violations', async () => {
    localStorage.setItem(
      'infinite-aura-cart-v1',
      JSON.stringify([{ productId: 'eclipse-oversized-tee', size: 'M', qty: 1 }]),
    );
    const { container } = render(
      <CartProvider>
        <Checkout />
      </CartProvider>,
    );
    await expectNoViolations(container);
  });
});
