import { Link, useLocation, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Home, PackageCheck, ShoppingBag } from 'lucide-react';
import { formatDate, formatPrice } from '../lib/format';
import type { Order } from '../services/orders';
import { listDemoOrders } from '../services/orders';
import { usePageMeta } from '../lib/seo';

interface LocationState {
  order?: Order;
  payment?: { razorpay_payment_id: string };
}

export default function Confirmation() {
  usePageMeta({ title: 'Order Confirmation', noindex: true });
  const { orderId } = useParams<{ orderId: string }>();
  const location = useLocation();
  const state = location.state as LocationState | null;

  // Prefer the in-memory order from checkout; fall back to demo storage
  // so a refresh still shows the order.
  const order: Order | undefined =
    state?.order ?? listDemoOrders().find((o) => o.id === orderId);

  if (!order) {
    return (
      <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
        <div className="empty-state surface">
          <PackageCheck size={40} strokeWidth={1.1} aria-hidden="true" />
          <h1 className="display">Order not found</h1>
          <p className="muted">
            We could not find order <strong>{orderId}</strong>. If you just paid, keep your payment
            reference and contact the house.
          </p>
          <div className="row mt-2">
            <Link to="/orders" className="btn btn-ghost">View orders</Link>
            <Link to="/shop" className="btn btn-primary">Continue shopping</Link>
          </div>
        </div>
      </div>
    );
  }

  const isDemo = order.demo || order.status === 'demo';
  const isPending = order.status === 'pending_verification';

  return (
    <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
      <div className="empty-state" style={{ paddingBottom: '2rem' }}>
        {isDemo ? (
          <AlertTriangle size={44} color="var(--gold)" aria-hidden="true" />
        ) : isPending ? (
          <Clock size={44} color="var(--aura-soft)" aria-hidden="true" />
        ) : (
          <CheckCircle2 size={44} color="var(--ok)" aria-hidden="true" />
        )}
        <p className="eyebrow">Order {order.id}</p>
        <h1 className="display">
          {isDemo
            ? 'Demo order recorded'
            : isPending
              ? 'Payment received — verifying'
              : 'Order confirmed'}
        </h1>
        <p className="lede" style={{ textAlign: 'center' }}>
          {isDemo
            ? 'This was a demonstration. No payment was taken and no real order exists. Configure Supabase and Razorpay to go live.'
            : isPending
              ? 'Your payment was submitted and is being verified on our server. You will receive a confirmation email once verification completes. Keep your payment reference below.'
              : 'Your order is confirmed. A confirmation email is on its way.'}
        </p>
      </div>

      <div className="checkout-grid" style={{ maxWidth: '920px', marginInline: 'auto' }}>
        <div className="surface" style={{ padding: '1.6rem' }}>
          <h2 className="display" style={{ fontSize: '1.05rem', margin: '0 0 1rem' }}>
            Items
          </h2>
          <div className="stack" style={{ gap: '0.7rem' }}>
            {order.lines.map((line, i) => (
              <div key={`${line.productId}-${line.size}-${i}`} className="spread" style={{ fontSize: '0.92rem' }}>
                <span>
                  {line.name} <span className="muted">· {line.size} × {line.quantity}</span>
                </span>
                <span>{formatPrice(line.priceMinor * line.quantity)}</span>
              </div>
            ))}
          </div>
          <hr className="divider mt-3" />
          <div className="summary-line mt-2">
            <span className="muted">Shipping</span>
            <span>{order.shippingMinor === 0 ? 'Free' : formatPrice(order.shippingMinor)}</span>
          </div>
          <div className="summary-line total">
            <span>Total</span>
            <span>{formatPrice(order.totalMinor)}</span>
          </div>
        </div>

        <div className="surface" style={{ padding: '1.6rem' }}>
          <h2 className="display" style={{ fontSize: '1.05rem', margin: '0 0 1rem' }}>
            Details
          </h2>
          <div className="stack" style={{ gap: '0.6rem', fontSize: '0.92rem' }}>
            <div className="spread">
              <span className="muted">Placed</span>
              <span>{formatDate(order.createdAt)}</span>
            </div>
            <div className="spread">
              <span className="muted">Name</span>
              <span>{order.customer.fullName}</span>
            </div>
            <div className="spread">
              <span className="muted">Email</span>
              <span>{order.customer.email}</span>
            </div>
            <div className="spread">
              <span className="muted">Ship to</span>
              <span>
                {order.customer.city}, {order.customer.state}
              </span>
            </div>
            {order.paymentId && (
              <div className="spread">
                <span className="muted">Payment ref</span>
                <span style={{ fontSize: '0.8rem' }}>{order.paymentId}</span>
              </div>
            )}
            <div className="spread">
              <span className="muted">Status</span>
              <span className="chip chip--aura">{order.status.replace(/_/g, ' ')}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="row mt-4" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link to="/orders" className="btn btn-ghost">
          <PackageCheck size={16} aria-hidden="true" /> View order history
        </Link>
        <Link to="/shop" className="btn btn-primary">
          <ShoppingBag size={16} aria-hidden="true" /> Continue shopping
        </Link>
        <Link to="/" className="btn btn-ghost">
          <Home size={16} aria-hidden="true" /> Home
        </Link>
      </div>
    </div>
  );
}
