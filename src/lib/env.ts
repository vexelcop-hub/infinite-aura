/**
 * Environment configuration — single source of truth for frontend config.
 *
 * Only PUBLIC credentials are read here. Service-role keys, Razorpay
 * secrets and any private material must never be referenced from
 * frontend code. Missing optional values degrade the store into an
 * explicitly labelled demo mode instead of crashing.
 */

export interface EnvConfig {
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  razorpayKeyId: string | null;
  storeName: string;
  currency: string;
  /** True when Supabase is configured. */
  supabaseConfigured: boolean;
  /** True when a Razorpay public key is present. */
  paymentsConfigured: boolean;
  /** True when the store is running without live backend services. */
  demoMode: boolean;
}

function read(key: string): string | null {
  const value = import.meta.env[key] as string | undefined;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export const env: EnvConfig = (() => {
  const supabaseUrl = read('VITE_SUPABASE_URL');
  const supabaseAnonKey = read('VITE_SUPABASE_ANON_KEY');
  const razorpayKeyId = read('VITE_RAZORPAY_KEY_ID');
  const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
  const paymentsConfigured = Boolean(razorpayKeyId);
  return {
    supabaseUrl,
    supabaseAnonKey,
    razorpayKeyId,
    storeName: read('VITE_STORE_NAME') ?? 'INFINITE AURA®',
    currency: read('VITE_STORE_CURRENCY') ?? 'INR',
    supabaseConfigured,
    paymentsConfigured,
    demoMode: !supabaseConfigured || !paymentsConfigured,
  };
})();

/** Human-readable explanation of what is not yet configured. */
export function demoModeReasons(): string[] {
  const reasons: string[] = [];
  if (!env.supabaseConfigured) {
    reasons.push('Supabase is not configured — catalogue, accounts and order history run locally.');
  }
  if (!env.paymentsConfigured) {
    reasons.push('Razorpay is not configured — payments are disabled and no order can be completed.');
  }
  return reasons;
}
