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
  // Evidence-based budget (run 51813689733): the desktop journey timed
  // out inside page.screenshot under SwiftShader — software readback of
  // the full desktop scene at DPR 2 is throughput-bound, not hung.
  // 240 s + deviceScaleFactor 1 (below) bounds it honestly; mobile
  // passed within the old budget and keeps its native scale.
  timeout: 240_000,
  expect: { timeout: 10_000 },
  // Serial: two WebGL journeys software-rendering in parallel is exactly
  // the saturation failure mode the main config avoids with workers: 1.
  workers: 1,
  // No retries: a readback-bound capture repeats the same cost; a retry
  // would only burn the strict 10-minute job budget twice.
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
    launchOptions: {
      // M05: desktop screenshots hung even at 240s with the ANGLE flag
      // pair (runs 51813689733/51814964089) while the flag-free main
      // suite has captured WebGL frames reliably for many milestones.
      // Keep SwiftShader backend selection, drop the legacy --use-gl
      // pairing and the unsafe-fallback flag Playwright does not need.
      args: ['--use-angle=swiftshader', '--disable-dev-shm-usage'],
    },
  },
  projects: [
    // deviceScaleFactor 1: quarter the raster/readback cost of the
    // desktop scene under SwiftShader; composition evidence is identical.
    { name: 'desktop-1440x900', use: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
    { name: 'mobile-390x844', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
