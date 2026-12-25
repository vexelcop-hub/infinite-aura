import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CartProvider } from '../context/CartContext';
import { PRODUCTS } from '../data/products';
import { Checkout } from '../pages/Checkout';

const tee = PRODUCTS.find((p) => p.id === 'eclipse-oversized-tee')!; // ₹2,499 (below free-shipping)
const rawJean = PRODUCTS.find((p) => p.id === 'raw-selvedge-baggy-jean')!; // ₹5,499 (free shipping)
const KEY = 'infinite-aura-cart-v1';

function seed(items: { productId: string; size: string; qty: number }[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
}

function renderCheckout() {
  return render(
    <CartProvider>
      <Checkout />
    </CartProvider>,
  );
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillValidForm() {
  fill('Full name', 'Aarav Sharma');
  fill('Mobile number', '98765 43210');
  fill('Email address', 'aarav@example.com');
  fill('Address', '12 MG Road, near the bakery');
  fill('City', 'Thiruvananthapuram');
  fill('PIN code', '695001');
  fill('State', 'Kerala');
}

describe('Checkout', () => {
  it('shows the empty-bag state when the cart is empty', () => {
    renderCheckout();
    expect(screen.getByText(/Your bag is empty/)).toBeInTheDocument();
  });

  it('shows accurate totals: ₹149 shipping below the threshold', () => {
    seed([{ productId: tee.id, size: 'M', qty: 1 }]);
    renderCheckout();
    // ₹2,499 appears twice: the summary line and the subtotal row.
    expect(screen.getAllByText('₹2,499').length).toBe(2);
    expect(screen.getByText('₹149')).toBeInTheDocument();
    expect(screen.getByText('₹2,648')).toBeInTheDocument();
    expect(screen.getByText(/Add ₹2,500 more for free shipping/)).toBeInTheDocument();
  });

  it('shipping is FREE at or above ₹4,999', () => {
    seed([{ productId: rawJean.id, size: '32', qty: 1 }]);
    renderCheckout();
    expect(screen.getByText('FREE')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Place Order — ₹5,499/ })).toBeInTheDocument();
  });

  it('rejects invalid submissions with per-field errors (labels resolve to inputs)', async () => {
    seed([{ productId: tee.id, size: 'M', qty: 1 }]);
    renderCheckout();
    // Label association: getByLabelText only works if htmlFor/id are wired.
    expect(screen.getByLabelText('Full name')).toBe(screen.getByPlaceholderText('Aarav Sharma'));

    fill('Full name', 'Al');
    fill('Email address', 'not-an-email');
    fill('Mobile number', '12345');
    fill('PIN code', '695');
    fireEvent.click(screen.getByRole('button', { name: /Place Order/ }));

    expect(await screen.findByText('Please enter your full name.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid 10-digit Indian mobile number.')).toBeInTheDocument();
    expect(screen.getByText('Enter a 6-digit PIN code.')).toBeInTheDocument();
    expect(screen.getByText(/Please enter your full address/)).toBeInTheDocument();
    // Error text is wired to its input for assistive tech.
    expect(screen.getByLabelText('Email address')).toHaveAttribute(
      'aria-describedby',
      'co-email-error',
    );
    expect(screen.queryByText(/Not placed/)).not.toBeInTheDocument();
  });

  it('a valid submission ends in the honest preview notice — no fake order, bag intact', async () => {
    seed([{ productId: tee.id, size: 'M', qty: 1 }]);
    renderCheckout();
    fillValidForm();
    const placeBtn = screen.getByRole('button', { name: /Place Order/ });
    fireEvent.click(placeBtn);
    // While placing, the button disables + relabels — proof the duplicate
    // submission guard engaged. A second click must be a no-op.
    expect(screen.getByRole('button', { name: /Placing order/ })).toBeDisabled();
    fireEvent.click(placeBtn);

    expect(await screen.findByText(/Not placed/, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText(/no payment was taken and no order was created/)).toBeInTheDocument();
    expect(screen.queryByText(/Order placed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/ORDER IA-/)).not.toBeInTheDocument();
    // Bag deliberately untouched: nothing was bought in preview.
    expect(JSON.parse(localStorage.getItem(KEY) ?? '[]')).toEqual([
      { productId: tee.id, size: 'M', qty: 1 },
    ]);
  });

  it('payment method radio group supports arrow-key selection', () => {
    seed([{ productId: tee.id, size: 'M', qty: 1 }]);
    renderCheckout();
    const upi = screen.getByRole('radio', { name: /UPI/ });
    expect(upi).toHaveAttribute('aria-checked', 'true');
    upi.focus();
    fireEvent.keyDown(upi, { key: 'ArrowDown' });
    expect(screen.getByRole('radio', { name: /Credit \/ Debit Card/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
});
