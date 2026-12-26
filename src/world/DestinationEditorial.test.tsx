import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CartProvider } from '../context/CartContext';
import { COLLECTIONS, PRODUCTS, type Product } from '../data/products';
import { DestinationEditorial } from './DestinationEditorial';

const FEATURED: Product[] = COLLECTIONS.map(
  (c) =>
    PRODUCTS.find((p) => p.collection === c.id && p.featured) ??
    PRODUCTS.find((p) => p.collection === c.id),
).filter((p): p is Product => Boolean(p));

const renderEditorial = () =>
  render(
    <CartProvider>
      <DestinationEditorial variant="fallback" />
    </CartProvider>,
  );

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
});

describe('the destination editorial (M10)', () => {
  it('presents one real featured garment per collection with its name', () => {
    renderEditorial();
    expect(screen.getByText(/What you become/)).toBeTruthy();
    for (const product of FEATURED) {
      expect(screen.getByRole('button', { name: (n) => n === product.name })).toBeTruthy();
      expect(
        screen.getByRole('button', {
          name: (n) => n.includes(`View ${product.name}`),
        }),
      ).toBeTruthy();
    }
    expect(FEATURED).toHaveLength(COLLECTIONS.length);
  });

  it('quick-adds the featured garment to the real bag', () => {
    renderEditorial();
    const first = FEATURED[0];
    fireEvent.click(
      screen.getByRole('button', {
        name: (n) => n.includes(`Quick add ${first.name}`),
      }),
    );
    const raw = localStorage.getItem('infinite-aura-cart-v1');
    expect(raw).toContain(first.id);
  });

  it('navigates to the real product page from a garment card', () => {
    renderEditorial();
    const product = FEATURED[FEATURED.length - 1];
    fireEvent.click(
      screen.getByRole('button', {
        name: (n) => n.includes(`View ${product.name}`),
      }),
    );
    expect(window.location.hash).toBe(`#/product/${product.id}`);
  });

  it('links every collection into the shop with its filter', () => {
    renderEditorial();
    for (const c of COLLECTIONS) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(c.name) }));
      expect(window.location.hash).toBe(`#/shop?collection=${c.id}`);
      window.location.hash = '';
    }
  });
});
