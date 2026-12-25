import { describe, it, expect, beforeEach } from 'vitest';
import { shippingFor, FREE_SHIPPING_THRESHOLD_MINOR, SHIPPING_MINOR } from './orders';

describe('shippingFor', () => {
  it('is free at or above the threshold', () => {
    expect(shippingFor(FREE_SHIPPING_THRESHOLD_MINOR)).toBe(0);
    expect(shippingFor(FREE_SHIPPING_THRESHOLD_MINOR + 1)).toBe(0);
  });

  it('charges the flat rate below the threshold', () => {
    expect(shippingFor(FREE_SHIPPING_THRESHOLD_MINOR - 1)).toBe(SHIPPING_MINOR);
    expect(shippingFor(100)).toBe(SHIPPING_MINOR);
  });

  it('is zero for an empty cart', () => {
    expect(shippingFor(0)).toBe(0);
  });
});

describe('demo order persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('stores demo orders locally with demo flag', async () => {
    const { createOrder, listDemoOrders } = await import('./orders');
    const order = await createOrder({
      lines: [
        {
          productId: 'void-hoodie',
          slug: 'void-hoodie',
          name: 'Void Hoodie',
          image: '/images/product-void-hoodie.webp',
          size: 'M',
          priceMinor: 499900,
          quantity: 1,
        },
      ],
      form: {
        email: 'you@aura.world',
        fullName: 'Aria Nair',
        address: '14 Obsidian Lane, Kowdiar',
        city: 'Thiruvananthapuram',
        state: 'Kerala',
        postalCode: '695003',
        phone: '+91 98765 43210',
      },
      status: 'demo',
    });
    expect(order.demo).toBe(true);
    expect(order.status).toBe('demo');
    expect(order.totalMinor).toBe(499900 + SHIPPING_MINOR);
    expect(listDemoOrders()).toHaveLength(1);
    expect(listDemoOrders()[0].id).toBe(order.id);
  });
});
