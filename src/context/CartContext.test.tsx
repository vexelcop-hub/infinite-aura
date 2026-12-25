import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CartProvider, useCart } from './CartContext';
import { PRODUCTS } from '../data/products';

const wrapper = ({ children }: { children: ReactNode }) => (
  <CartProvider>{children}</CartProvider>
);
const tee = PRODUCTS.find((p) => p.id === 'eclipse-oversized-tee')!;
const rawJean = PRODUCTS.find((p) => p.id === 'raw-selvedge-baggy-jean')!;
const KEY = 'infinite-aura-cart-v1';

beforeEach(() => {
  localStorage.clear();
});

describe('cart operations', () => {
  it('adds items, merges same product+size, and clamps quantity at 9', () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    act(() => result.current.add(tee, 'M', 7));
    act(() => result.current.add(tee, 'M', 7));
    expect(result.current.items).toEqual([
      { productId: tee.id, size: 'M', qty: 9 },
    ]);
    expect(result.current.count).toBe(9);
  });

  it('keeps different sizes as separate lines and defaults the size', () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    act(() => result.current.add(tee));
    act(() => result.current.add(tee, 'XL', 2));
    expect(result.current.items).toHaveLength(2);
    expect(result.current.items[0].size).toBe(tee.defaultSize);
    expect(result.current.count).toBe(3);
  });

  it('clamps a first add above 9 and ignores non-finite quantities', () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    act(() => result.current.add(tee, 'M', 99));
    expect(result.current.items[0].qty).toBe(9);
    act(() => result.current.setQty(tee.id, 'M', Number.NaN));
    expect(result.current.items[0].qty).toBe(9);
  });

  it('setQty clamps to 9, removes at zero, and remove() drops the line', () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    act(() => result.current.add(tee, 'M', 2));
    act(() => result.current.setQty(tee.id, 'M', 50));
    expect(result.current.items[0].qty).toBe(9);
    act(() => result.current.setQty(tee.id, 'M', 0));
    expect(result.current.items).toEqual([]);
    act(() => result.current.add(tee, 'M', 1));
    act(() => result.current.remove(tee.id, 'M'));
    expect(result.current.items).toEqual([]);
    expect(result.current.count).toBe(0);
    expect(result.current.subtotal).toBe(0);
  });

  it('computes subtotal from catalogue prices', () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    act(() => result.current.add(tee, 'M', 2));
    act(() => result.current.add(rawJean, '32', 1));
    expect(result.current.subtotal).toBe(tee.price * 2 + rawJean.price);
    expect(result.current.count).toBe(3);
  });

  it('opens the drawer on add unless openDrawer is false (Buy Now path)', () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    act(() => result.current.add(tee, 'M', 1, { openDrawer: false }));
    expect(result.current.isOpen).toBe(false);
    act(() => result.current.add(tee, 'M', 1));
    expect(result.current.isOpen).toBe(true);
    act(() => result.current.closeCart());
    expect(result.current.isOpen).toBe(false);
  });
});

describe('cart persistence', () => {
  it('persists to localStorage and rehydrates on the next mount', () => {
    const first = renderHook(() => useCart(), { wrapper });
    act(() => first.result.current.add(tee, 'L', 2));
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    expect(stored).toEqual([{ productId: tee.id, size: 'L', qty: 2 }]);
    first.unmount();

    const second = renderHook(() => useCart(), { wrapper });
    expect(second.result.current.items).toEqual([
      { productId: tee.id, size: 'L', qty: 2 },
    ]);
    expect(second.result.current.subtotal).toBe(tee.price * 2);
  });

  it('sanitises corrupt or stale stored carts instead of crashing', () => {
    localStorage.setItem(KEY, '{not json');
    const a = renderHook(() => useCart(), { wrapper });
    expect(a.result.current.items).toEqual([]);
    a.unmount();

    localStorage.setItem(
      KEY,
      JSON.stringify([
        { productId: 'ghost-product', size: 'M', qty: 2 },
        { productId: tee.id, size: 'NO-SUCH-SIZE', qty: 99 },
        { productId: tee.id, size: tee.defaultSize, qty: 3 },
        { productId: tee.id, size: tee.defaultSize, qty: -4 },
        null,
        'junk',
      ]),
    );
    const b = renderHook(() => useCart(), { wrapper });
    // Unknown product dropped; bogus size falls back to default; quantities
    // merge (99 clamped at 9, the -4 entry ignored as non-positive).
    expect(b.result.current.items).toEqual([
      { productId: tee.id, size: tee.defaultSize, qty: 9 },
    ]);
  });

  it('clear() empties the bag everywhere', () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    act(() => result.current.add(tee, 'M', 1));
    act(() => result.current.clear());
    expect(result.current.items).toEqual([]);
    expect(JSON.parse(localStorage.getItem(KEY) ?? '[]')).toEqual([]);
  });
});
