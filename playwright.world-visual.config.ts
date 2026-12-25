import { defineConfig } from '@playwright/test';

// Dedicated FAST visual-capture pipeline for the Impossible Portal
// (`#/world-preview`) — used by .github/workflows/world-visual.yml for
// creative iteration. Runs ONLY the five-stage WebGL journey test
// (via --grep world-preview) on desktop + mobile. The full regression
// matrix stays in playwright.config.ts / quality.yml.
//
// SwiftShader/ANGLE flags make software WebGL deterministic on plain CI
// runners. The journey test asserts a real WebGL context AND canvas
// before capturing — a fallback render fails closed, never passes as
// evidence.
export default defineConfig({
  testDir: './e2e',
  testMatch: 'visual.spec.ts',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  // Serial: two WebGL journeys software-rendering in parallel is exactly
  // the saturation failure mode the main config avoids with workers: 1.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
    launchOptions: {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  projects: [
    { name: 'desktop-1440x900', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile-390x844', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
