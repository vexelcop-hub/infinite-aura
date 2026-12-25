import { defineConfig } from '@playwright/test';

// Milestone 26: browser/E2E gate. Runs in GitHub Actions (workflow installs
// Chromium there). In the Arena sandbox the browser CDN is unreachable, so
// `npm run test:e2e` honestly reports NOT EXECUTED locally — never fake-pass.
// Viewport projects mirror the brief's responsive matrix.
//
// CI cleanup: smoke/a11y/DOM visual captures run across all five projects
// (responsive commerce coverage); the expensive `#/world-preview` WebGL
// journey runs on desktop + mobile only (skip lives in visual.spec.ts).
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  // CI runs a single worker: parallel Chromium instances software-render
  // the WebGL portal (SwiftShader) and saturate the runner — observed as
  // page.evaluate / captureScreenshot timeouts in the visual suite (M30
  // run passed, the M30-fix run flaked on the same code). One renderer at
  // a time keeps main threads responsive; assertions are unchanged.
  workers: process.env.CI ? 1 : undefined,
  forbidOnly: !!process.env.CI,
  // One CI retry absorbs a transient SwiftShader hiccup; deterministic
  // failures still fail, and the M31 saturation cause is already handled
  // by the single-worker setting above.
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop-1440x900', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'laptop-1280x800', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'tablet-768x1024', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'mobile-390x844', use: { viewport: { width: 390, height: 844 } } },
    { name: 'mobile-360x800', use: { viewport: { width: 360, height: 800 } } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
