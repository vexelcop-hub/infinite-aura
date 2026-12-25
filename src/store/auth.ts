import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import { loadSupabase } from '../lib/supabase';
import { env } from '../lib/env';

interface AuthState {
  user: User | null;
  initialized: boolean;
  init: () => void;
  signOut: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  initialized: false,

  init: () => {
    if (!env.supabaseConfigured) {
      set({ initialized: true });
      return;
    }
    void loadSupabase().then(async (supabase) => {
      if (!supabase) {
        set({ initialized: true });
        return;
      }
      const { data } = await supabase.auth.getSession();
      set({ user: data.session?.user ?? null, initialized: true });
      supabase.auth.onAuthStateChange((_event, session) => {
        set({ user: session?.user ?? null, initialized: true });
      });
    });
  },

  signOut: async () => {
    const supabase = await loadSupabase();
    if (supabase) await supabase.auth.signOut();
    set({ user: null });
  },
}));
