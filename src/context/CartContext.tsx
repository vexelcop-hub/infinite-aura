import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PRODUCTS, type Product } from '../data/products';

export interface CartItem {
  productId: string;
  size: string;
  qty: number;
}

interface CartCtx {
  items: CartItem[];
  count: number;
  subtotal: number;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  add: (product: Product, size?: string, qty?: number, opts?: { openDrawer?: boolean }) => void;
  remove: (productId: string, size: string) => void;
  setQty: (productId: string, size: string, qty: number) => void;
  clear: () => void;
  resolve: (item: CartItem) => Product | undefined;
}

const Ctx = createContext<CartCtx | null>(null);
const KEY = 'infinite-aura-cart-v1';

function load(): CartItem[] {
  // Stored carts are untrusted: validate every entry (known product, real
  // size, sane quantity), merge duplicates, clamp to the 1-9 rule.
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const byKey = new Map<string, CartItem>();
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const { productId, size, qty } = entry as Partial<CartItem>;
      const product =
        typeof productId === 'string' ? PRODUCTS.find((p) => p.id === productId) : undefined;
      if (!product) continue;
      const s =
        typeof size === 'string' && product.sizes.includes(size) ? size : product.defaultSize;
      const q = typeof qty === 'number' && Number.isFinite(qty) ? Math.floor(qty) : 0;
      if (q <= 0) continue;
      const key = `${product.id}|${s}`;
      const prev = byKey.get(key);
      byKey.set(key, {
        productId: product.id,
        size: s,
        qty: Math.min(9, (prev?.qty ?? 0) + q),
      });
    }
    return [...byKey.values()];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(load);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {
      /* storage unavailable */
    }
  }, [items]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const resolve = useCallback(
    (item: CartItem) => PRODUCTS.find((p) => p.id === item.productId),
    [],
  );

  const add = useCallback(
    (product: Product, size?: string, qty = 1, opts?: { openDrawer?: boolean }) => {
      const s = size ?? product.defaultSize;
      const addQty = Math.min(9, Math.max(1, Number.isFinite(qty) ? Math.floor(qty) : 1));
      setItems((prev) => {
        const found = prev.find((i) => i.productId === product.id && i.size === s);
        if (found) {
          return prev.map((i) =>
            i.productId === product.id && i.size === s
              ? { ...i, qty: Math.min(9, i.qty + addQty) }
              : i,
          );
        }
        return [...prev, { productId: product.id, size: s, qty: addQty }];
      });
      if (opts?.openDrawer !== false) setIsOpen(true);
    },
    [],
  );

  const remove = useCallback((productId: string, size: string) => {
    setItems((prev) => prev.filter((i) => !(i.productId === productId && i.size === size)));
  }, []);

  const setQty = useCallback((productId: string, size: string, qty: number) => {
    if (!Number.isFinite(qty)) return;
    const q = Math.floor(qty);
    setItems((prev) =>
      q <= 0
        ? prev.filter((i) => !(i.productId === productId && i.size === size))
        : prev.map((i) =>
            i.productId === productId && i.size === size ? { ...i, qty: Math.min(9, q) } : i,
          ),
    );
  }, []);

  const clear = useCallback(() => setItems([]), []);
  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const { count, subtotal } = useMemo(() => {
    let c = 0;
    let s = 0;
    for (const i of items) {
      const p = resolve(i);
      if (!p) continue;
      c += i.qty;
      s += p.price * i.qty;
    }
    return { count: c, subtotal: s };
  }, [items, resolve]);

  const value: CartCtx = {
    items,
    count,
    subtotal,
    isOpen,
    openCart,
    closeCart,
    add,
    remove,
    setQty,
    clear,
    resolve,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
