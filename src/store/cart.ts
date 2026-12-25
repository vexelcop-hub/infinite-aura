import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { getProductBySlug } from '../data/products';

export interface CartLine {
  productId: string;
  slug: string;
  name: string;
  image: string;
  size: string;
  priceMinor: number;
  quantity: number;
}

interface CartState {
  lines: CartLine[];
  isDrawerOpen: boolean;
  addLine: (line: Omit<CartLine, 'quantity'>, quantity?: number) => void;
  removeLine: (productId: string, size: string) => void;
  setQuantity: (productId: string, size: string, quantity: number) => void;
  clear: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
}

function computeCount(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

function computeSubtotal(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.priceMinor * l.quantity, 0);
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      isDrawerOpen: false,

      addLine: (line, quantity = 1) => {
        const product = getProductBySlug(line.slug);
        const stock = product?.variants.find((v) => v.size === line.size)?.stock ?? 0;
        set((state) => {
          const existing = state.lines.find(
            (l) => l.productId === line.productId && l.size === line.size,
          );
          let lines: CartLine[];
          if (existing) {
            lines = state.lines.map((l) =>
              l.productId === line.productId && l.size === line.size
                ? { ...l, quantity: Math.min(l.quantity + quantity, Math.max(stock, 1)) }
                : l,
            );
          } else {
            lines = [...state.lines, { ...line, quantity: Math.min(quantity, Math.max(stock, 1)) }];
          }
          return { lines, isDrawerOpen: true };
        });
      },

      removeLine: (productId, size) =>
        set((state) => ({
          lines: state.lines.filter((l) => !(l.productId === productId && l.size === size)),
        })),

      setQuantity: (productId, size, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            return {
              lines: state.lines.filter((l) => !(l.productId === productId && l.size === size)),
            };
          }
          const product = state.lines.find((l) => l.productId === productId && l.size === size);
          const stock =
            product != null
              ? (getProductBySlug(product.slug)?.variants.find((v) => v.size === size)?.stock ?? 99)
              : 99;
          return {
            lines: state.lines.map((l) =>
              l.productId === productId && l.size === size
                ? { ...l, quantity: Math.min(quantity, Math.max(stock, 1)) }
                : l,
            ),
          };
        }),

      clear: () => set({ lines: [] }),
      openDrawer: () => set({ isDrawerOpen: true }),
      closeDrawer: () => set({ isDrawerOpen: false }),
    }),
    {
      name: 'infinite-aura-cart',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ lines: state.lines }),
    },
  ),
);

/**
 * Selector helpers.
 *
 * Derived values are exposed as selectors rather than state getters: getters
 * on the state object break zustand's persist hydration and emptied the cart
 * on every page reload.
 */
export const selectItemCount = (s: CartState) => computeCount(s.lines);
export const selectSubtotal = (s: CartState) => computeSubtotal(s.lines);
