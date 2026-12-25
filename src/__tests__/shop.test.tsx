import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { CartProvider } from '../context/CartContext';
import { PRODUCTS } from '../data/products';
import { Shop } from '../pages/Shop';

function renderShop(props: { collection?: string; category?: string; search?: string } = {}) {
  const ui: ReactNode = (
    <CartProvider>
      <Shop {...props} />
    </CartProvider>
  );
  return render(ui);
}

describe('Shop filtering, search and sort', () => {
  it('shows all 16 pieces by default', () => {
    renderShop();
    expect(screen.getByText('16')).toBeInTheDocument();
    expect(screen.getByText(/pieces/)).toBeInTheDocument();
  });

  it('filters by category chip and sidebar to the same result', () => {
    renderShop();
    const jeans = PRODUCTS.filter((p) => p.category === 'Jeans');
    fireEvent.click(screen.getAllByRole('button', { name: 'Jeans' })[0]);
    expect(screen.getByText(String(jeans.length))).toBeInTheDocument();
    for (const p of jeans) expect(screen.getByText(p.name)).toBeInTheDocument();
    const tee = PRODUCTS.find((p) => p.category === 'T-Shirts')!;
    expect(screen.queryByText(tee.name)).not.toBeInTheDocument();
  });

  it('filters by collection prop and search text', () => {
    renderShop({ collection: 'accessories' });
    const accessories = PRODUCTS.filter((p) => p.collection === 'accessories');
    expect(screen.getByText(String(accessories.length))).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Search products/), {
      target: { value: 'chain' },
    });
    // 'chain' matches Cuban Chain AND Orbit Pendant Chain.
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText(/Cuban Chain/)).toBeInTheDocument();
    expect(screen.getByText(/Orbit Pendant Chain/)).toBeInTheDocument();
    expect(screen.queryByText('Aura Signet Ring')).not.toBeInTheDocument();
  });

  it('sorts by price ascending (cheapest first card)', () => {
    renderShop();
    fireEvent.change(screen.getByLabelText(/Sort products/), {
      target: { value: 'price-asc' },
    });
    const cheapest = [...PRODUCTS].sort((a, b) => a.price - b.price)[0];
    const cardNames = Array.from(document.querySelectorAll('.product-name')).map(
      (el) => el.textContent,
    );
    expect(cardNames[0]).toBe(cheapest.name);
  });

  it('shows the empty state for impossible searches and recovers via Clear', () => {
    renderShop();
    fireEvent.change(screen.getByLabelText(/Search products/), {
      target: { value: 'zzzz-nothing' },
    });
    expect(screen.getByText(/No pieces match/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Clear Filters/ }));
    expect(screen.getByText('16')).toBeInTheDocument();
  });

  it('initialises from URL search prop', () => {
    renderShop({ search: 'hoodie' });
    expect(screen.queryByText(/No pieces match/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Hoodie/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Taupe Aura Hoodie/)).toBeInTheDocument();
  });
});
