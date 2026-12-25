import { Link } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useCart, selectItemCount, selectSubtotal } from '../store/cart';
import { formatPrice } from '../lib/format';
import { shippingFor } from '../services/orders';

export default function CartDrawer() {
  const isOpen = useCart((s) => s.isDrawerOpen);
  const closeDrawer = useCart((s) => s.closeDrawer);
  const lines = useCart((s) => s.lines);
  const setQuantity = useCart((s) => s.setQuantity);
  const removeLine = useCart((s) => s.removeLine);
  const itemCount = useCart(selectItemCount);
  const subtotal = useCart(selectSubtotal);
  const shipping = shippingFor(subtotal);

  return (
    <>
      <div
        className={`drawer-scrim${isOpen ? ' is-open' : ''}`}
        onClick={closeDrawer}
        aria-hidden="true"
      />
      <aside
        className={`cart-drawer${isOpen ? ' is-open' : ''}`}
        aria-hidden={!isOpen}
        aria-label="Shopping cart"
        inert={!isOpen}
      >
        <div className="cart-drawer__head">
          <h2 className="display" style={{ fontSize: '1.05rem', margin: 0 }}>
            Cart {itemCount > 0 && <span className="muted">({itemCount})</span>}
          </h2>
          <button type="button" className="icon-btn" onClick={closeDrawer} aria-label="Close cart">
            <X size={20} />
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="empty-state" style={{ flex: 1, justifyContent: 'center' }}>
            <ShoppingBag size={36} strokeWidth={1.2} aria-hidden="true" />
            <p className="display" style={{ fontSize: '1.3rem' }}>Your aura is empty.</p>
            <p className="muted">No garments yet. The collection is waiting.</p>
            <Link to="/shop" className="btn btn-primary mt-2" onClick={closeDrawer}>
              Shop the collection
            </Link>
          </div>
        ) : (
          <>
            <div className="cart-drawer__items">
              {lines.map((line) => (
                <div key={`${line.productId}-${line.size}`} className="cart-line">
                  <img src={line.image} alt={line.name} width={72} height={90} />
                  <div>
                    <p style={{ margin: '0 0 0.15rem', fontWeight: 600, fontSize: '0.92rem' }}>
                      {line.name}
                    </p>
                    <p className="muted" style={{ margin: '0 0 0.5rem', fontSize: '0.8rem' }}>
                      Size {line.size} · {formatPrice(line.priceMinor)}
                    </p>
                    <div className="row" style={{ gap: '0.5rem' }}>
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
                        className="icon-btn"
                        style={{ width: 34, height: 34 }}
                        onClick={() => removeLine(line.productId, line.size)}
                        aria-label={`Remove ${line.name} size ${line.size}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontWeight: 600, fontSize: '0.92rem' }}>
                    {formatPrice(line.priceMinor * line.quantity)}
                  </p>
                </div>
              ))}
            </div>

            <div className="cart-drawer__foot">
              <div className="summary-line">
                <span className="muted">Subtotal</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              <div className="summary-line">
                <span className="muted">Shipping</span>
                <span>{shipping === 0 ? 'Free' : formatPrice(shipping)}</span>
              </div>
              <div className="summary-line summary-line--total">
                <span>Total</span>
                <span>{formatPrice(subtotal + shipping)}</span>
              </div>
              <Link
                to="/checkout"
                className="btn btn-aura btn-block"
                onClick={closeDrawer}
              >
                Proceed to checkout <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <button type="button" className="btn btn-ghost btn-block" onClick={closeDrawer}>
                Continue shopping
              </button>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
