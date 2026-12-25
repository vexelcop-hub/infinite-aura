import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Banknote, CheckCircle2, CreditCard, Info, Lock, Smartphone } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE } from '../data/products';
import { inr } from '../utils/format';
import { navigate } from '../utils/router';

interface Form {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  note: string;
}

const INITIAL: Form = {
  name: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  note: '',
};

type PayMethod = 'upi' | 'card' | 'cod';

const PAY_OPTIONS: { id: PayMethod; title: string; desc: string; icon: React.ReactNode }[] = [
  {
    id: 'upi',
    title: 'UPI — GPay, PhonePe, Paytm',
    desc: 'Instant, free. You’ll be redirected to your UPI app when payments go live.',
    icon: <Smartphone size={20} />,
  },
  {
    id: 'card',
    title: 'Credit / Debit Card',
    desc: 'Visa, Mastercard, RuPay & net banking via Razorpay — secure by design.',
    icon: <CreditCard size={20} />,
  },
  {
    id: 'cod',
    title: 'Cash on Delivery',
    desc: 'Pay at your door. ₹49 COD fee applies — waived on the first demo order.',
    icon: <Banknote size={20} />,
  },
];

function Field({
  label,
  error,
  children,
  full,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <div className={`field ${full ? 'full' : ''}`}>
      <label>{label}</label>
      {children}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Checkout() {
  const { items, resolve, subtotal, clear, count } = useCart();
  const [form, setForm] = useState<Form>(INITIAL);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [pay, setPay] = useState<PayMethod>('upi');
  const [placing, setPlacing] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [placedTotal, setPlacedTotal] = useState(0);
  const [placedCount, setPlacedCount] = useState(0);

  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const total = subtotal + shipping;

  const set = (key: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((err) => ({ ...err, [key]: undefined }));
  };

  const validate = () => {
    const err: Partial<Record<keyof Form, string>> = {};
    if (form.name.trim().length < 3) err.name = 'Please enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) err.email = 'Enter a valid email address.';
    if (!/^[6-9]\d{9}$/.test(form.phone.replace(/[\s+]/g, '').slice(-10))) err.phone = 'Enter a valid 10-digit Indian mobile number.';
    if (form.address.trim().length < 10) err.address = 'Please enter your full address (house no., street, landmark).';
    if (!form.city.trim()) err.city = 'Please enter your city.';
    if (!form.state.trim()) err.state = 'Please enter your state.';
    if (!/^\d{6}$/.test(form.pincode.trim())) err.pincode = 'Enter a 6-digit PIN code.';
    setErrors(err);
    return Object.keys(err).length === 0;
  };

  const placeOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      document.querySelector('.checkout-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setPlacing(true);
    window.setTimeout(() => {
      const id = `IA-${Date.now().toString().slice(-6)}`;
      setOrderId(id);
      setPlacedTotal(total);
      setPlacedCount(count);
      clear();
      setPlacing(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 900);
  };

  const summaryItems = useMemo(
    () =>
      items
        .map((i) => ({ item: i, product: resolve(i) }))
        .filter((x) => x.product),
    [items, resolve],
  );

  if (orderId) {
    return (
      <main>
        <div className="confirm">
          <motion.div
            className="confirm__icon"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          >
            <CheckCircle2 size={40} />
          </motion.div>
          <p className="eyebrow eyebrow--olive" style={{ justifyContent: 'center' }}>
            Order placed — demo
          </p>
          <h1 style={{ marginTop: 14 }}>Your aura is on its way.</h1>
          <p className="confirm__order">ORDER {orderId}</p>
          <p>
            Thank you, {form.name.split(' ')[0] || 'friend'}. This is a frontend demo, so no
            payment was taken and nothing will ship yet — but in the live store this is exactly
            where your confirmation email (to {form.email}) and tracking link would land.
          </p>
          <p>
            <strong style={{ color: 'var(--obsidian)' }}>
              {placedCount} {placedCount === 1 ? 'piece' : 'pieces'} · {inr(placedTotal)}
            </strong>{' '}
            · {PAY_OPTIONS.find((p) => p.id === pay)?.title.split('—')[0]}
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginTop: 22 }}>
            <button type="button" className="btn btn--dark" onClick={() => navigate('/shop')}>
              Continue Shopping
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => navigate('/')}>
              Back Home
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main>
      <div className="page-head">
        <p className="eyebrow eyebrow--olive">Checkout</p>
        <h1>
          Almost <span className="thin">yours</span>
        </h1>
        <div className="page-head__row">
          <p className="page-head__copy">
            Secure, encrypted, and quick. This demo checkout validates everything locally — real
            Razorpay payments arrive with the backend.
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="confirm" style={{ paddingTop: 8 }}>
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, textTransform: 'uppercase' }}>Your bag is empty</h2>
          <p style={{ marginTop: 12 }}>Add a piece or two before checking out — the drop won’t wait forever.</p>
          <button type="button" className="btn btn--dark" style={{ marginTop: 10 }} onClick={() => navigate('/shop')}>
            Shop the Drop
          </button>
        </div>
      ) : (
        <form className="checkout checkout-form" onSubmit={placeOrder} noValidate>
          <div>
            <section className="checkout__section" aria-labelledby="co-contact">
              <h2 id="co-contact">
                <span className="checkout__step">1</span> Contact &amp; Delivery
              </h2>
              <div className="form-grid">
                <Field label="Full name" error={errors.name}>
                  <input value={form.name} onChange={set('name')} placeholder="Aarav Sharma" autoComplete="name" aria-invalid={!!errors.name} />
                </Field>
                <Field label="Mobile number" error={errors.phone}>
                  <input value={form.phone} onChange={set('phone')} placeholder="98765 43210" inputMode="tel" autoComplete="tel" aria-invalid={!!errors.phone} />
                </Field>
                <Field label="Email address" error={errors.email} full>
                  <input type="email" value={form.email} onChange={set('email')} placeholder="you@email.com" autoComplete="email" aria-invalid={!!errors.email} />
                </Field>
                <Field label="Address" error={errors.address} full>
                  <input value={form.address} onChange={set('address')} placeholder="Flat, street, landmark…" autoComplete="street-address" aria-invalid={!!errors.address} />
                </Field>
                <Field label="City" error={errors.city}>
                  <input value={form.city} onChange={set('city')} placeholder="Thiruvananthapuram" autoComplete="address-level2" aria-invalid={!!errors.city} />
                </Field>
                <Field label="PIN code" error={errors.pincode}>
                  <input value={form.pincode} onChange={set('pincode')} placeholder="695001" inputMode="numeric" autoComplete="postal-code" aria-invalid={!!errors.pincode} />
                </Field>
                <Field label="State" error={errors.state}>
                  <input value={form.state} onChange={set('state')} placeholder="Kerala" autoComplete="address-level1" aria-invalid={!!errors.state} />
                </Field>
                <Field label="Order note (optional)">
                  <input value={form.note} onChange={set('note')} placeholder="Delivery instructions…" />
                </Field>
              </div>
            </section>

            <section className="checkout__section" aria-labelledby="co-pay">
              <h2 id="co-pay">
                <span className="checkout__step">2</span> Payment Method
              </h2>
              <div className="pay-options" role="radiogroup" aria-label="Payment method">
                {PAY_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={pay === o.id}
                    className={`pay-option ${pay === o.id ? 'pay-option--active' : ''}`}
                    onClick={() => setPay(o.id)}
                  >
                    <span className="pay-option__radio" />
                    <span style={{ color: 'var(--olive)' }}>{o.icon}</span>
                    <span>
                      <strong>{o.title}</strong>
                      <p>{o.desc}</p>
                    </span>
                  </button>
                ))}
              </div>
              <div className="demo-note">
                <Info size={18} />
                <p>
                  <strong>Demo checkout.</strong> No payment will be processed and no order will
                  be charged. In production this step connects to <strong>Razorpay</strong> with
                  Supabase-backed orders and inventory.
                </p>
              </div>
              <button type="submit" className="btn btn--dark btn--full" disabled={placing} style={{ marginTop: 26 }}>
                <Lock size={15} />
                {placing ? 'Placing order…' : `Place Order — ${inr(total)}`}
              </button>
              <p style={{ fontSize: 12, color: 'var(--ink-60)', marginTop: 12, textAlign: 'center' }}>
                By placing this order you agree to our terms. GST invoice emailed automatically.
              </p>
            </section>
          </div>

          <aside className="summary" aria-label="Order summary">
            <h2>Order Summary ({count})</h2>
            <div className="summary__items">
              {summaryItems.map(({ item, product }) =>
                product ? (
                  <div className="summary-item" key={`${item.productId}-${item.size}`}>
                    <div className="summary-item__img">
                      <img src={product.image} alt="" />
                      <span className="summary-item__qty">{item.qty}</span>
                    </div>
                    <div className="summary-item__body">
                      <strong>{product.name}</strong>
                      <span>
                        {product.color} · Size {item.size}
                      </span>
                    </div>
                    <strong style={{ fontFamily: 'var(--font-head)' }}>{inr(product.price * item.qty)}</strong>
                  </div>
                ) : null,
              )}
            </div>
            <div className="summary__rows">
              <div className="row">
                <span>Subtotal</span>
                <span>{inr(subtotal)}</span>
              </div>
              <div className="row">
                <span>Shipping</span>
                <span>{shipping === 0 ? 'FREE' : inr(shipping)}</span>
              </div>
              <div className="row">
                <span>Taxes (included)</span>
                <span>₹0</span>
              </div>
              <div className="row row--total">
                <span>Total</span>
                <span>{inr(total)}</span>
              </div>
            </div>
            {shipping > 0 && (
              <p style={{ fontSize: 12.5, color: 'rgba(242,239,232,0.65)', marginTop: 14 }}>
                Add {inr(FREE_SHIPPING_THRESHOLD - subtotal)} more for free shipping.
              </p>
            )}
          </aside>
        </form>
      )}
    </main>
  );
}
