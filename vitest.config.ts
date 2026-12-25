import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Milestone 26 quality gate: unit + integration tests in jsdom.
// Browser-level coverage lives in playwright.config.ts (CI-runnable;
// see README "Testing" for what runs where).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', 'e2e/**'],
  },
});
