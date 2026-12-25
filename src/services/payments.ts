import { env } from '../lib/env';

/**
 * Razorpay integration.
 *
 * Security contract:
 * - Only the PUBLIC Key ID is used in the browser.
 * - The secret key is never referenced here.
 * - A successful Razorpay checkout handler does NOT mean the payment is
 *   verified. Verification requires a server-side signature check
 *   (razorpay_order_id + razorpay_payment_id + razorpay_signature).
 *   Until a verification endpoint exists, orders are created as
 *   `pending_verification` and the UI says so plainly.
 */

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (response: unknown) => void) => void;
    };
  }
}

export interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
}

let scriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
  return scriptPromise;
}

export interface PayOptions {
  amountMinor: number;
  name: string;
  email: string;
  phone: string;
  description: string;
}

/**
 * Open Razorpay checkout. Resolves with the payment response, or rejects
 * with a human-readable error (dismissed / failed / not configured).
 * Never resolves a fake success.
 */
export async function openRazorpayCheckout(
  options: PayOptions,
  onDismiss?: () => void,
): Promise<RazorpaySuccess> {
  if (!env.paymentsConfigured || !env.razorpayKeyId) {
    throw new Error(
      'Payments are not configured. Razorpay Key ID is missing from the deployment environment.',
    );
  }
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new Error('Could not load the Razorpay checkout script. Check your connection and retry.');
  }

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: env.razorpayKeyId,
      amount: options.amountMinor,
      currency: env.currency,
      name: env.storeName,
      description: options.description,
      prefill: { name: options.name, email: options.email, contact: options.phone },
      theme: { color: '#8b7cf6' },
      modal: {
        ondismiss: () => {
          onDismiss?.();
          reject(new Error('Payment was dismissed before completion. No charge was made.'));
        },
      },
      handler: (response: RazorpaySuccess) => {
        if (response && response.razorpay_payment_id) {
          resolve(response);
        } else {
          reject(new Error('Payment response was incomplete. Please contact support with your reference.'));
        }
      },
    });
    rzp.on('payment.failed', (response: unknown) => {
      const err = response as { error?: { description?: string } } | undefined;
      reject(new Error(err?.error?.description ?? 'Payment failed. No charge was made.'));
    });
    rzp.open();
  });
}
