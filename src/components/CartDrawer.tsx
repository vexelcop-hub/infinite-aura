import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, Truck, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { FREE_SHIPPING_THRESHOLD } from '../data/products';
import { inr } from '../utils/format';
import { navigate } from '../utils/router';

export function CartDrawer() {
  const { isOpen, closeCart, items, resolve, setQty, remove, subtotal, count } = useCart();
  const progress = Math.min(1, subtotal / FREE_SHIPPING_THRESHOLD);
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCart();
    };
    if (isOpen) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, closeCart]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.button
            type="button"
            className="drawer-scrim"
            aria-label="Close bag"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeCart}
          />
          <motion.aside
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Shopping bag"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
          >
            <div className="drawer__head">
              <h2>
                Your Bag <span>({count})</span>
              </h2>
              <button type="button" className="icon-btn" onClick={closeCart} aria-label="Close bag">
                <X size={22} />
              </button>
            </div>

            {items.length === 0 ? (
              <div className="drawer__empty">
                <ShoppingBag size={40} strokeWidth={1.2} />
                <p className="drawer__empty-title">Your bag is empty.</p>
                <p>Nothing here yet — your next piece is waiting.</p>
                <button
                  type="button"
                  className="btn btn--dark"
                  onClick={() => {
                    closeCart();
                    navigate('/shop');
                  }}
                >
                  Start Shopping <ArrowRight size={16} />
                </button>
              </div>
            ) : (
              <>
                <div className="ship-meter">
                  <p>
                    <Truck size={15} />
                    {remaining > 0 ? (
                      <>You’re <strong>{inr(remaining)}</strong> away from free shipping</>
                    ) : (
                      <>Free shipping unlocked — nice.</>
                    )}
                  </p>
                  <div className="ship-meter__bar" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                    <motion.span
                      animate={{ width: `${progress * 100}%` }}
                      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                </div>

                <ul className="drawer__items">
                  <AnimatePresence initial={false}>
                    {items.map((item) => {
                      const p = resolve(item);
                      if (!p) return null;
                      return (
                        <motion.li
                          key={`${item.productId}-${item.size}`}
                          layout
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: 40 }}
                          className="drawer-item"
                        >
                          <button
                            type="button"
                            className="drawer-item__img"
                            onClick={() => {
                              closeCart();
                              navigate(`/product/${p.id}`);
                            }}
                            aria-label={`View ${p.name}`}
                          >
                            <img src={p.image} alt={p.alt} />
                          </button>
                          <div className="drawer-item__body">
                            <div className="drawer-item__row">
                              <p className="drawer-item__name">{p.name}</p>
                              <p className="drawer-item__price">{inr(p.price * item.qty)}</p>
                            </div>
                            <p className="drawer-item__meta">
                              {p.color} · Size {item.size}
                            </p>
                            <div className="drawer-item__row">
                              <div className="qty" aria-label={`Quantity for ${p.name}`}>
                                <button type="button" onClick={() => setQty(item.productId, item.size, item.qty - 1)} aria-label="Decrease quantity">
                                  <Minus size={14} />
                                </button>
                                <span aria-live="polite">{item.qty}</span>
                                <button type="button" onClick={() => setQty(item.productId, item.size, item.qty + 1)} aria-label="Increase quantity">
                                  <Plus size={14} />
                                </button>
                              </div>
                              <button
                                type="button"
                                className="text-btn text-btn--danger"
                                onClick={() => remove(item.productId, item.size)}
                                aria-label={`Remove ${p.name}`}
                              >
                                <Trash2 size={14} /> Remove
                              </button>
                            </div>
                          </div>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>

                <div className="drawer__foot">
                  <div className="drawer__row">
                    <span>Subtotal</span>
                    <strong>{inr(subtotal)}</strong>
                  </div>
                  <p className="drawer__note">
                    Shipping &amp; taxes calculated at checkout. {subtotal >= FREE_SHIPPING_THRESHOLD ? 'Free shipping applied.' : ''}
                  </p>
                  <button
                    type="button"
                    className="btn btn--dark btn--full"
                    onClick={() => {
                      closeCart();
                      navigate('/checkout');
                    }}
                  >
                    Checkout <ArrowRight size={16} />
                  </button>
                  <button type="button" className="btn btn--ghost btn--full" onClick={closeCart}>
                    Continue shopping
                  </button>
                </div>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
