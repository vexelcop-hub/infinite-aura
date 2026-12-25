import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

/**
 * Supabase client — created ONLY when public configuration is present.
 *
 * The SDK is imported dynamically so that visitors who never touch
 * accounts or server orders never download it (~60 kB gzipped). When
 * configuration is missing the promise resolves to `null` and every
 * caller degrades into the explicitly labelled demo mode.
 *
 * Only the anon (public) key is used here. Service-role keys and Razorpay
 * secrets must never reach frontend code.
 */
let clientPromise: Promise<SupabaseClient | null> | null = null;

export function loadSupabase(): Promise<SupabaseClient | null> {
  if (!env.supabaseConfigured || !env.supabaseUrl || !env.supabaseAnonKey) {
    return Promise.resolve(null);
  }
  if (!clientPromise) {
    const url = env.supabaseUrl;
    const anonKey = env.supabaseAnonKey;
    clientPromise = import('@supabase/supabase-js')
      .then(({ createClient }) =>
        createClient(url, anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        }),
      )
      .catch((error: unknown) => {
        console.warn('Supabase could not be initialised — falling back to demo mode.', error);
        return null;
      });
  }
  return clientPromise;
}
