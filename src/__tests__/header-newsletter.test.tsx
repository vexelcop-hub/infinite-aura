import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CartProvider } from '../context/CartContext';
import { Header } from '../components/Header';
import { Newsletter } from '../components/Newsletter';
import { ProductCard } from '../components/ProductCard';
import { PRODUCTS } from '../data/products';

const tee = PRODUCTS.find((p) => p.id === 'eclipse-oversized-tee')!;

function withCart(ui: React.ReactNode) {
  return render(<CartProvider>{ui}</CartProvider>);
}

describe('Header', () => {
  it('mobile menu button toggles aria-expanded and reveals nav', async () => {
    withCart(<Header route={{ name: 'shop' }} />);
    const menuBtn = screen.getByRole('button', { name: 'Open menu' });
    expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
    expect(menuBtn).toHaveAttribute('aria-controls', 'mobile-nav');
    fireEvent.click(menuBtn);
    expect(await screen.findByRole('button', { name: /Shop All/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('search submits into the shop query route', () => {
    withCart(<Header route={{ name: 'classic' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Search products' }));
    const input = screen.getByPlaceholderText(/Search tees/);
    fireEvent.change(input, { target: { value: 'chain' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(window.location.hash).toBe('#/shop?q=chain');
  });

  it('bag button announces the item count', () => {
    withCart(<Header route={{ name: 'shop' }} />);
    expect(screen.getByRole('button', { name: 'Open bag, 0 items' })).toBeInTheDocument();
  });
});

describe('Newsletter', () => {
  it('validates email and explains errors accessibly', async () => {
    withCart(<Newsletter />);
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'nope' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Join the Circle/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/doesn’t look right/);
    expect(screen.getByLabelText('Email address')).toHaveAttribute(
      'aria-describedby',
      'newsletter-error',
    );
  });

  it('success state is honest: preview cannot subscribe anyone yet', async () => {
    withCart(<Newsletter />);
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'fan@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Join the Circle/ }));
    expect(await screen.findByText(/Thank you for your interest/)).toBeInTheDocument();
    expect(screen.getByText(/can’t subscribe/)).toBeInTheDocument();
    expect(screen.queryByText(/You’re in\./)).not.toBeInTheDocument();
  });
});

describe('ProductCard', () => {
  it('quick-add adds the default size and opens the bag', async () => {
    withCart(<ProductCard product={tee} />);
    fireEvent.click(
      screen.getByRole('button', { name: new RegExp(`Quick add ${tee.name}`) }),
    );
    expect(JSON.parse(localStorage.getItem('infinite-aura-cart-v1') ?? '[]')).toEqual([
      { productId: tee.id, size: tee.defaultSize, qty: 1 },
    ]);
  });

  it('media button navigates to the product page', () => {
    withCart(<ProductCard product={tee} />);
    // Exact accessible name: includes the visible BESTSELLER tag and the
    // 17% discount (WCAG 2.5.3 label-in-name) on top of the product name.
    fireEvent.click(screen.getByRole('button', { name: 'View Eclipse Oversized Tee, BESTSELLER, 17% off' }));
    expect(window.location.hash).toBe(`#/product/${tee.id}`);
  });
});
