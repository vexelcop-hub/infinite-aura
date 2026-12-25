import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCart, selectItemCount, selectSubtotal } from './cart';

const HOODIE = {
  productId: 'void-hoodie',
  slug: 'void-hoodie',
  name: 'Void Hoodie',
  image: '/images/product-void-hoodie.webp',
  size: 'M',
  priceMinor: 499900,
};

beforeEach(() => {
  useCart.setState({ lines: [], isDrawerOpen: false });
});

describe('cart store', () => {
  it('starts empty', () => {
    expect(useCart.getState().lines).toHaveLength(0);
    expect(selectItemCount(useCart.getState())).toBe(0);
    expect(selectSubtotal(useCart.getState())).toBe(0);
  });

  it('adds a line and opens the drawer', () => {
    useCart.getState().addLine(HOODIE, 2);
    const state = useCart.getState();
    expect(state.lines).toHaveLength(1);
    expect(state.lines[0].quantity).toBe(2);
    expect(state.isDrawerOpen).toBe(true);
    expect(selectItemCount(state)).toBe(2);
    expect(selectSubtotal(state)).toBe(999800);
  });

  it('merges duplicate product+size lines', () => {
    useCart.getState().addLine(HOODIE, 1);
    useCart.getState().addLine(HOODIE, 1);
    expect(useCart.getState().lines).toHaveLength(1);
    expect(useCart.getState().lines[0].quantity).toBe(2);
  });

  it('keeps different sizes as separate lines', () => {
    useCart.getState().addLine(HOODIE, 1);
    useCart.getState().addLine({ ...HOODIE, size: 'L' }, 1);
    expect(useCart.getState().lines).toHaveLength(2);
  });

  it('caps quantity at available stock', () => {
    // Void Hoodie size M has stock 12.
    useCart.getState().addLine(HOODIE, 999);
    expect(useCart.getState().lines[0].quantity).toBe(12);
  });

  it('updates quantity and removes at zero', () => {
    useCart.getState().addLine(HOODIE, 2);
    useCart.getState().setQuantity('void-hoodie', 'M', 5);
    expect(useCart.getState().lines[0].quantity).toBe(5);
    useCart.getState().setQuantity('void-hoodie', 'M', 0);
    expect(useCart.getState().lines).toHaveLength(0);
  });

  it('removes a line', () => {
    useCart.getState().addLine(HOODIE, 1);
    useCart.getState().removeLine('void-hoodie', 'M');
    expect(useCart.getState().lines).toHaveLength(0);
  });

  it('clears the cart', () => {
    useCart.getState().addLine(HOODIE, 3);
    useCart.getState().clear();
    expect(useCart.getState().lines).toHaveLength(0);
  });

  it('persists lines to localStorage', () => {
    useCart.getState().addLine(HOODIE, 1);
    const raw = localStorage.getItem('infinite-aura-cart');
    expect(raw).toContain('void-hoodie');
  });
});

describe('cart persistence (regression)', () => {
  it('rehydrates persisted lines on a fresh module load', async () => {
    // Regression: state getters (itemCount/subtotalMinor) silently broke
    // zustand persist hydration, so the cart emptied on every page reload.
    vi.resetModules();
    localStorage.clear();
    localStorage.setItem(
      'infinite-aura-cart',
      JSON.stringify({
        state: {
          lines: [
            {
              productId: 'void-hoodie',
              slug: 'void-hoodie',
              name: 'Void Hoodie',
              image: '/images/product-void-hoodie.webp',
              size: 'M',
              priceMinor: 499900,
              quantity: 2,
            },
          ],
        },
        version: 0,
      }),
    );

    const fresh = await import('./cart');
    const state = fresh.useCart.getState();
    expect(state.lines).toHaveLength(1);
    expect(state.lines[0].quantity).toBe(2);
    expect(fresh.selectSubtotal(state)).toBe(999800);
  });
});
