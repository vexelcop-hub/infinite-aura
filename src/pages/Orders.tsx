import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PackageOpen } from 'lucide-react';
import { listOrders, type Order } from '../services/orders';
import { formatDate, formatPrice } from '../lib/format';
import { useAuth } from '../store/auth';
import { env } from '../lib/env';
import Reveal from '../components/Reveal';
import { usePageMeta } from '../lib/seo';

export default function Orders() {
  usePageMeta({ title: 'Order History', noindex: true });
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const user = useAuth((s) => s.user);
  const initialized = useAuth((s) => s.initialized);

  useEffect(() => {
    let cancelled = false;
    listOrders()
      .then((result) => {
        if (!cancelled) setOrders(result);
      })
      .catch(() => {
        if (!cancelled) setOrders([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const needsSignIn = env.supabaseConfigured && initialized && !user;

  return (
    <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
      <Reveal>
        <p className="eyebrow">Order history</p>
        <h1 className="display h-section mt-1 mb-4">Your orders</h1>
      </Reveal>

      {needsSignIn ? (
        <div className="empty-state surface">
          <PackageOpen size={40} strokeWidth={1.1} aria-hidden="true" />
          <p className="display">Sign in to see your orders</p>
          <p className="muted">Order history is tied to your account.</p>
          <Link to="/account" className="btn btn-primary mt-2">
            Sign in
          </Link>
        </div>
      ) : loading ? (
        <p className="muted" role="status">
          Loading your orders…
        </p>
      ) : orders.length === 0 ? (
        <div className="empty-state surface">
          <PackageOpen size={40} strokeWidth={1.1} aria-hidden="true" />
          <p className="display">No orders yet</p>
          <p className="muted">
            {env.supabaseConfigured
              ? 'When you place an order, it will appear here.'
              : 'Demo mode: orders you place in this browser will appear here.'}
          </p>
          <Link to="/shop" className="btn btn-primary mt-2">
            Shop the collection
          </Link>
        </div>
      ) : (
        <div className="stack">
          {orders.map((order) => (
            <Link
              key={order.id}
              to={`/order-confirmation/${encodeURIComponent(order.id)}`}
              className="surface"
              style={{ padding: '1.3rem 1.5rem', display: 'block' }}
            >
              <div className="spread" style={{ flexWrap: 'wrap' }}>
                <div>
                  <p style={{ margin: 0, fontWeight: 700 }}>{order.id}</p>
                  <p className="muted" style={{ margin: '0.2rem 0 0', fontSize: '0.85rem' }}>
                    {formatDate(order.createdAt)} · {order.lines.reduce((s, l) => s + l.quantity, 0)} item(s)
                    {order.demo && ' · demo'}
                  </p>
                </div>
                <div className="row">
                  <span style={{ fontWeight: 700 }}>{formatPrice(order.totalMinor)}</span>
                  <span className="chip chip--aura">{order.status.replace(/_/g, ' ')}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
