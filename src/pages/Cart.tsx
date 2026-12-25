import { Link } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart, selectItemCount, selectSubtotal } from '../store/cart';
import { formatPrice } from '../lib/format';
import { shippingFor, FREE_SHIPPING_THRESHOLD_MINOR } from '../services/orders';
import Reveal from '../components/Reveal';
import { usePageMeta } from '../lib/seo';

export default function Cart() {
  usePageMeta({ title: 'Your Bag' });
  const lines = useCart((s) => s.lines);
  const setQuantity = useCart((s) => s.setQuantity);
  const removeLine = useCart((s) => s.removeLine);
  const itemCount = useCart(selectItemCount);
  const subtotal = useCart(selectSubtotal);
  const shipping = shippingFor(subtotal);
  const awayFromFree = Math.max(0, FREE_SHIPPING_THRESHOLD_MINOR - subtotal);

  if (lines.length === 0) {
    return (
      <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
        <div className="empty-state surface">
          <ShoppingBag size={40} strokeWidth={1.1} aria-hidden="true" />
          <p className="eyebrow">Cart</p>
          <h1 className="display">Your aura is empty.</h1>
          <p className="muted">No garments yet. The collection is waiting.</p>
          <Link to="/shop" className="btn btn-primary mt-2">
            Shop the collection <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
      <Reveal>
        <p className="eyebrow">Cart</p>
        <h1 className="display h-section mt-1 mb-4">
          Your selection <span className="muted">({itemCount})</span>
        </h1>
      </Reveal>

      <div className="checkout-grid">
        <div className="stack">
          {lines.map((line) => (
            <div
              key={`${line.productId}-${line.size}`}
              className="surface cart-line-row"
              style={{ padding: '1.1rem' }}
            >
              <img
                src={line.image}
                alt={line.name}
                width={84}
                height={105}
                style={{ borderRadius: 10, objectFit: 'cover', border: '1px solid var(--line)' }}
              />
              <div>
                <Link to={`/product/${line.slug}`} style={{ fontWeight: 600 }}>
                  {line.name}
                </Link>
                <p className="muted" style={{ margin: '0.2rem 0 0.6rem', fontSize: '0.85rem' }}>
                  Size {line.size} · {formatPrice(line.priceMinor)} each
                </p>
                <div className="row" style={{ gap: '0.6rem' }}>
                  <span className="qty-stepper" role="group" aria-label={`Quantity for ${line.name}`}>
                    <button
                      type="button"
                      onClick={() => setQuantity(line.productId, line.size, line.quantity - 1)}
                      aria-label="Decrease quantity"
                    >
                      <Minus size={14} />
                    </button>
                    <output aria-live="polite">{line.quantity}</output>
                    <button
                      type="button"
                      onClick={() => setQuantity(line.productId, line.size, line.quantity + 1)}
                      aria-label="Increase quantity"
                    >
                      <Plus size={14} />
                    </button>
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '0.45rem 0.9rem', fontSize: '0.72rem' }}
                    onClick={() => removeLine(line.productId, line.size)}
                  >
                    <Trash2 size={13} aria-hidden="true" /> Remove
                  </button>
                </div>
              </div>
              <p className="cart-line-row__total">
                {formatPrice(line.priceMinor * line.quantity)}
              </p>
            </div>
          ))}
        </div>

        <aside className="surface summary-card" aria-label="Order summary">
          <h2 className="display" style={{ fontSize: '1.1rem', margin: 0 }}>
            Summary
          </h2>
          {awayFromFree > 0 ? (
            <div className="notice notice--demo" style={{ fontSize: '0.85rem' }}>
              <div style={{ width: '100%' }}>
                <span>Add {formatPrice(awayFromFree)} more for free shipping.</span>
                <div className="ship-meter" aria-hidden="true">
                  <div
                    className="ship-meter__bar"
                    style={{ width: `${Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD_MINOR) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <p className="notice notice--ok" style={{ fontSize: '0.85rem' }}>
              Free shipping unlocked.
            </p>
          )}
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
            <span>{formatPrice(subtotal + shipping)}</span>
          </div>
          <Link to="/checkout" className="btn btn-aura btn-block">
            Proceed to checkout <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link to="/shop" className="btn btn-ghost btn-block">
            Continue shopping
          </Link>
        </aside>
      </div>
    </div>
  );
}
