import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CreditCard, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { useCart, selectSubtotal } from '../store/cart';
import { formatPrice } from '../lib/format';
import { env, demoModeReasons } from '../lib/env';
import { validateCheckout, type CheckoutForm, type CheckoutErrors } from '../lib/validation';
import { createOrder, shippingFor } from '../services/orders';
import { openRazorpayCheckout } from '../services/payments';
import { usePageMeta } from '../lib/seo';

const EMPTY_FORM: CheckoutForm = {
  email: '',
  fullName: '',
  address: '',
  city: '',
  state: '',
  postalCode: '',
  phone: '',
};

type Phase = 'idle' | 'processing' | 'error';

export default function Checkout() {
  usePageMeta({ title: 'Secure Checkout', noindex: true });
  const lines = useCart((s) => s.lines);
  const subtotal = useCart(selectSubtotal);
  const clear = useCart((s) => s.clear);
  const navigate = useNavigate();

  const [form, setForm] = useState<CheckoutForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [phase, setPhase] = useState<Phase>('idle');
  // Once an order exists the cart is intentionally emptied; the guard below
  // must not redirect away from the confirmation route.
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (lines.length === 0 && !orderPlaced) {
    return <Navigate to="/shop" replace />;
  }

  const shipping = shippingFor(subtotal);
  const total = subtotal + shipping;
  const paymentsReady = env.paymentsConfigured;

  const set = (key: keyof CheckoutForm) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const field = (
    key: keyof CheckoutForm,
    label: string,
    type = 'text',
    autoComplete?: string,
    placeholder?: string,
  ) => (
    <div className="field">
      <label htmlFor={`checkout-${key}`}>{label}</label>
      <input
        id={`checkout-${key}`}
        className="input"
        type={type}
        value={form[key]}
        onChange={set(key)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={errors[key] ? 'true' : undefined}
        aria-describedby={errors[key] ? `checkout-${key}-error` : undefined}
      />
      {errors[key] && (
        <p id={`checkout-${key}-error`} className="field-error" role="alert">
          {errors[key]}
        </p>
      )}
    </div>
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateCheckout(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }

    setPhase('processing');
    setErrorMessage('');

    try {
      if (paymentsReady) {
        // Real Razorpay flow. The browser handler returning a payment ID
        // is NOT proof of payment — the order is stored as
        // `pending_verification` until a server verifies the signature.
        const payment = await openRazorpayCheckout({
          amountMinor: total,
          name: form.fullName,
          email: form.email,
          phone: form.phone,
          description: `INFINITE AURA® order — ${lines.length} item(s)`,
        });
        const order = await createOrder({
          lines,
          form,
          paymentId: payment.razorpay_payment_id,
          status: 'pending_verification',
        });
        setOrderPlaced(true);
        clear();
        navigate(`/order-confirmation/${encodeURIComponent(order.id)}`, {
          state: { order, payment },
        });
      } else {
        // Demo mode: no payment can be taken. Create a clearly-labelled
        // demo order so the flow can be reviewed — never a fake purchase.
        const order = await createOrder({ lines, form, status: 'demo' });
        setOrderPlaced(true);
        clear();
        navigate(`/order-confirmation/${encodeURIComponent(order.id)}`, {
          state: { order },
        });
      }
    } catch (err) {
      setPhase('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Something went wrong. Please try again.',
      );
    } finally {
      setPhase((p) => (p === 'processing' ? 'idle' : p));
    }
  };

  return (
    <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
      <Link to="/cart" className="row muted" style={{ fontSize: '0.85rem', letterSpacing: '0.14em', textTransform: 'uppercase' }}>
        <ArrowLeft size={15} aria-hidden="true" /> Back to cart
      </Link>

      <h1 className="display h-section mt-2 mb-4">Checkout</h1>

      {!paymentsReady && (
        <div className="notice notice--demo mb-4" role="note">
          <AlertTriangle size={18} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
          <div style={{ minWidth: 0 }}>
            <strong>Demo mode — payments are not live.</strong>
            <p style={{ margin: '0.35rem 0 0' }}>
              You can walk through the checkout, but no payment is taken and no real order is placed.
            </p>
            <details className="notice__details">
              <summary>What is not configured yet</summary>
              <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.1rem' }}>
                {demoModeReasons().map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </details>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="notice notice--error mb-4" role="alert">
          <AlertTriangle size={18} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="checkout-grid">
        <form onSubmit={handleSubmit} noValidate aria-label="Checkout form">
          <div className="stack">
            <h2 className="display" style={{ fontSize: '1.15rem', margin: 0 }}>
              Contact &amp; shipping
            </h2>
            <div className="form-grid">
              {field('email', 'Email address', 'email', 'email', 'you@aura.world')}
              {field('phone', 'Phone', 'tel', 'tel', '+91 98765 43210')}
            </div>
            {field('fullName', 'Full name', 'text', 'name', 'Your full name')}
            {field('address', 'Street address', 'text', 'street-address', 'Flat, street, landmark')}
            <div className="form-grid">
              {field('city', 'City', 'text', 'address-level2', 'City')}
              {field('state', 'State / region', 'text', 'address-level1', 'State')}
            </div>
            {field('postalCode', 'Postal code', 'text', 'postal-code', 'PIN / ZIP code')}

            <button
              type="submit"
              className="btn btn-aura btn-block mt-2"
              disabled={phase === 'processing'}
            >
              {phase === 'processing' ? (
                <>
                  <Loader2 size={16} className="spin" aria-hidden="true" /> Processing…
                </>
              ) : paymentsReady ? (
                <>
                  <CreditCard size={16} aria-hidden="true" /> Pay {formatPrice(total)} securely
                </>
              ) : (
                <>
                  <Lock size={16} aria-hidden="true" /> Review demo order
                </>
              )}
            </button>
            <p className="muted row" style={{ fontSize: '0.82rem', margin: 0, justifyContent: 'center' }}>
              <ShieldCheck size={14} aria-hidden="true" />
              {paymentsReady
                ? 'Payments processed by Razorpay. Orders are confirmed only after server-side verification.'
                : 'Demo mode: no payment is taken and no real order is placed.'}
            </p>
          </div>
        </form>

        <aside className="surface summary-card" aria-label="Order summary">
          <h2 className="display" style={{ fontSize: '1.1rem', margin: 0 }}>
            Order summary
          </h2>
          <div className="stack" style={{ gap: '0.7rem' }}>
            {lines.map((line) => (
              <div key={`${line.productId}-${line.size}`} className="spread" style={{ fontSize: '0.9rem' }}>
                <span>
                  {line.name} <span className="muted">· {line.size} × {line.quantity}</span>
                </span>
                <span>{formatPrice(line.priceMinor * line.quantity)}</span>
              </div>
            ))}
          </div>
          <hr className="divider" />
          <div className="summary-line">
            <span className="muted">Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <div className="summary-line">
            <span className="muted">Shipping</span>
            <span>{shipping === 0 ? 'Free' : formatPrice(shipping)}</span>
          </div>
          <div className="summary-line total">
            <span>Total</span>
            <span>{formatPrice(total)}</span>
          </div>
        </aside>
      </div>

      <style>{`.spin { animation: spin 1s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
