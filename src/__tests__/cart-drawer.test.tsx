import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CartProvider, useCart } from '../context/CartContext';
import { PRODUCTS } from '../data/products';
import { CartDrawer } from '../components/CartDrawer';

const tee = PRODUCTS.find((p) => p.id === 'eclipse-oversized-tee')!;

function Probe() {
  const { add, openCart } = useCart();
  return (
    <div>
      <button type="button" onClick={() => add(tee, 'M', 1)}>
        add-one
      </button>
      <button type="button" onClick={openCart}>
        open-bag
      </button>
    </div>
  );
}

function renderDrawer() {
  return render(
    <CartProvider>
      <Probe />
      <CartDrawer />
    </CartProvider>,
  );
}

describe('CartDrawer', () => {
  it('starts closed, opens on add, and shows the line + subtotal', async () => {
    renderDrawer();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('add-one'));
    expect(await screen.findByRole('dialog', { name: /Shopping bag/ })).toBeInTheDocument();
    expect(screen.getByText(tee.name)).toBeInTheDocument();
    expect(screen.getAllByText('₹2,499').length).toBeGreaterThan(0);
  });

  it('quantity buttons update the line total, and decrement to zero removes', async () => {
    renderDrawer();
    fireEvent.click(screen.getByText('add-one'));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: /Increase quantity/ }));
    await waitFor(() => expect(screen.getAllByText('₹4,998').length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: /Decrease quantity/ }));
    fireEvent.click(screen.getByRole('button', { name: /Decrease quantity/ }));
    await waitFor(() => expect(screen.queryByText(tee.name)).not.toBeInTheDocument());
    expect(screen.getByText(/Your bag is empty/)).toBeInTheDocument();
  });

  it('remove button drops the item', async () => {
    renderDrawer();
    fireEvent.click(screen.getByText('add-one'));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Remove ${tee.name}`) }));
    await waitFor(() => expect(screen.queryByText(tee.name)).not.toBeInTheDocument());
  });

  it('Escape closes the drawer and focus lands inside on open', async () => {
    const { container } = renderDrawer();
    fireEvent.click(screen.getByText('add-one'));
    await screen.findByRole('dialog');
    // Focus management: close button receives focus when the drawer opens.
    const closeBtn = container.querySelector('[data-drawer-close]');
    expect(closeBtn).not.toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(closeBtn));
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('empty state offers the route back to shopping', async () => {
    renderDrawer();
    fireEvent.click(screen.getByText('open-bag'));
    expect(await screen.findByText(/Your bag is empty/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Start Shopping/ }));
    expect(window.location.hash).toBe('#/shop');
  });
});
