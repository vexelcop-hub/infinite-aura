import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Production build configuration.
 *
 * - `base: '/'` — absolute asset paths so deep links (/product/x) and
 *   refreshes resolve assets correctly on any static host.
 * - No dev-only plugins in production builds.
 * - Manual chunking keeps the Three.js immersive scene out of the
 *   initial bundle (lazy-loaded only on /experience).
 */
export default defineConfig({
  base: '/',
  plugins: [react()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          three: ['three'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
  // Dev/preview servers accept the sandbox preview hostname. Production is
  // served as static files by Vercel/Netlify/Cloudflare, so this has no
  // effect on the deployed site.
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
});
