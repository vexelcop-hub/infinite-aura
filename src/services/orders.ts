import { loadSupabase } from '../lib/supabase';
import { env } from '../lib/env';
import type { CartLine } from '../store/cart';
import type { CheckoutForm } from '../lib/validation';

export type OrderStatus = 'pending_verification' | 'confirmed' | 'demo';

export interface Order {
  id: string;
  createdAt: string;
  status: OrderStatus;
  lines: CartLine[];
  subtotalMinor: number;
  shippingMinor: number;
  totalMinor: number;
  customer: Pick<CheckoutForm, 'fullName' | 'email' | 'city' | 'state'>;
  paymentId?: string;
  demo: boolean;
}

export const FREE_SHIPPING_THRESHOLD_MINOR = 999900; // ₹9,999
export const SHIPPING_MINOR = 29900; // ₹299

export function shippingFor(subtotalMinor: number): number {
  if (subtotalMinor <= 0) return 0;
  return subtotalMinor >= FREE_SHIPPING_THRESHOLD_MINOR ? 0 : SHIPPING_MINOR;
}

const DEMO_KEY = 'infinite-aura-demo-orders';

function readDemoOrders(): Order[] {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    return raw ? (JSON.parse(raw) as Order[]) : [];
  } catch {
    return [];
  }
}

function writeDemoOrder(order: Order): void {
  try {
    const orders = readDemoOrders();
    orders.unshift(order);
    localStorage.setItem(DEMO_KEY, JSON.stringify(orders.slice(0, 50)));
  } catch {
    // Storage unavailable — order still returned to the caller.
  }
}

export function listDemoOrders(): Order[] {
  return readDemoOrders();
}

function newOrderId(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `IA-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

/**
 * Create an order.
 *
 * - With Supabase configured: inserts into `orders` (RLS-protected) and
 *   returns the persisted row. Payment verification must happen
 *   server-side; the order is created as `pending_verification`.
 * - Without Supabase: persists locally as a clearly-flagged DEMO order.
 *   Demo orders are never presented as real purchases.
 */
export async function createOrder(input: {
  lines: CartLine[];
  form: CheckoutForm;
  paymentId?: string;
  status?: OrderStatus;
}): Promise<Order> {
  const subtotalMinor = input.lines.reduce((s, l) => s + l.priceMinor * l.quantity, 0);
  const shippingMinor = shippingFor(subtotalMinor);
  const totalMinor = subtotalMinor + shippingMinor;
  const status: OrderStatus = input.status ?? 'pending_verification';

  const supabase = await loadSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('orders')
      .insert({
        status,
        subtotal_minor: subtotalMinor,
        shipping_minor: shippingMinor,
        total_minor: totalMinor,
        currency: env.currency,
        customer_name: input.form.fullName,
        customer_email: input.form.email,
        shipping_address: {
          address: input.form.address,
          city: input.form.city,
          state: input.form.state,
          postal_code: input.form.postalCode,
          phone: input.form.phone,
        },
        items: input.lines.map((l) => ({
          product_id: l.productId,
          name: l.name,
          size: l.size,
          quantity: l.quantity,
          price_minor: l.priceMinor,
        })),
        payment_id: input.paymentId ?? null,
      })
      .select('id, created_at')
      .single();

    if (error) {
      throw new Error(`Order could not be saved: ${error.message}`);
    }
    return {
      id: data.id,
      createdAt: data.created_at,
      status,
      lines: input.lines,
      subtotalMinor,
      shippingMinor,
      totalMinor,
      customer: {
        fullName: input.form.fullName,
        email: input.form.email,
        city: input.form.city,
        state: input.form.state,
      },
      paymentId: input.paymentId,
      demo: false,
    };
  }

  const order: Order = {
    id: newOrderId(),
    createdAt: new Date().toISOString(),
    status: 'demo',
    lines: input.lines,
    subtotalMinor,
    shippingMinor,
    totalMinor,
    customer: {
      fullName: input.form.fullName,
      email: input.form.email,
      city: input.form.city,
      state: input.form.state,
    },
    paymentId: input.paymentId,
    demo: true,
  };
  writeDemoOrder(order);
  return order;
}

/** Fetch the signed-in user's orders (Supabase) or demo orders (local). */
export async function listOrders(): Promise<Order[]> {
  const supabase = await loadSupabase();
  if (!supabase) return listDemoOrders();

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return [];

  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  return data.map((row) => {
    const items = (row.items as Array<Record<string, unknown>>) ?? [];
    const addr = (row.shipping_address as Record<string, unknown>) ?? {};
    return {
      id: String(row.id),
      createdAt: String(row.created_at),
      status: (row.status as OrderStatus) ?? 'pending_verification',
      lines: items.map((it) => ({
        productId: String(it.product_id ?? ''),
        slug: '',
        name: String(it.name ?? 'Item'),
        image: '',
        size: String(it.size ?? ''),
        priceMinor: Number(it.price_minor ?? 0),
        quantity: Number(it.quantity ?? 1),
      })),
      subtotalMinor: Number(row.subtotal_minor ?? 0),
      shippingMinor: Number(row.shipping_minor ?? 0),
      totalMinor: Number(row.total_minor ?? 0),
      customer: {
        fullName: String(row.customer_name ?? ''),
        email: String(row.customer_email ?? ''),
        city: String(addr.city ?? ''),
        state: String(addr.state ?? ''),
      },
      paymentId: row.payment_id ? String(row.payment_id) : undefined,
      demo: false,
    };
  });
}
