import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CartProvider } from '../context/CartContext';
import { PRODUCTS } from '../data/products';
import { ProductDetail } from '../pages/ProductDetail';
import { CartDrawer } from '../components/CartDrawer';

const tee = PRODUCTS.find((p) => p.id === 'eclipse-oversized-tee')!;
const multi = PRODUCTS.find((p) => p.gallery.length > 1)!;

function renderPdp(id: string) {
  return render(
    <CartProvider>
      <ProductDetail id={id} />
      <CartDrawer />
    </CartProvider>,
  );
}

describe('ProductDetail', () => {
  it('blocks add-to-bag until a size is chosen, then opens the drawer', async () => {
    renderPdp(tee.id);
    fireEvent.click(screen.getByRole('button', { name: /^Add to Bag/ }));
    expect(await screen.findByText(/Please choose a size first/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'L' }));
    fireEvent.click(screen.getByRole('button', { name: /^Add to Bag/ }));
    expect(await screen.findByRole('dialog', { name: /Shopping bag/ })).toBeInTheDocument();
  });

  it('arrow keys move size selection (radiogroup pattern)', () => {
    renderPdp(tee.id);
    const mRadio = screen.getByRole('radio', { name: 'M' });
    mRadio.focus();
    fireEvent.keyDown(mRadio, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'L' })).toHaveAttribute('aria-checked', 'true');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'L' }));
  });

  it('quantity stepper clamps between 1 and 9 and updates the button total', () => {
    renderPdp(tee.id);
    const increase = screen.getByRole('button', { name: /Increase quantity/ });
    fireEvent.click(increase);
    fireEvent.click(increase);
    expect(screen.getByRole('button', { name: /^Add to Bag/ }).textContent).toContain('₹7,497');
    for (let i = 0; i < 10; i++) fireEvent.click(increase);
    // 9 x 2499 = 22,491
    expect(screen.getByRole('button', { name: /^Add to Bag/ }).textContent).toContain('₹22,491');
    for (let i = 0; i < 12; i++)
      fireEvent.click(screen.getByRole('button', { name: /Decrease quantity/ }));
    expect(screen.getByRole('button', { name: /^Add to Bag/ }).textContent).toContain('₹2,499');
  });

  it('Buy Now adds the item and goes to checkout without the drawer covering it', async () => {
    renderPdp(tee.id);
    fireEvent.click(screen.getByRole('radio', { name: 'S' }));
    fireEvent.click(screen.getByRole('button', { name: /Buy Now/ }));
    expect(window.location.hash).toBe('#/checkout');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem('infinite-aura-cart-v1') ?? '[]');
    expect(stored).toEqual([{ productId: tee.id, size: 'S', qty: 1 }]);
  });

  it('switches the gallery image via thumbnails', async () => {
    renderPdp(multi.id);
    const thumb2 = screen.getByRole('button', { name: 'View image 2' });
    fireEvent.click(thumb2);
    expect(await screen.findByAltText(new RegExp('— view 2'))).toBeInTheDocument();
    expect(thumb2).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows an honest 404 state for unknown products', () => {
    renderPdp('does-not-exist');
    expect(screen.getByText(/That piece isn/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Back to Shop/ })).toBeInTheDocument();
  });

  it('shows price, compare-at and discount', () => {
    renderPdp(tee.id);
    expect(screen.getByText('₹2,499')).toBeInTheDocument();
    expect(screen.getByText('₹2,999')).toBeInTheDocument();
    expect(screen.getByText(/Save 17%/)).toBeInTheDocument();
  });
});
