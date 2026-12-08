import { defineConfig, devices } from '@playwright/test';

// The Explorer's speed budgets, measured on a real build (DATA_ROOT=. npm run build). Run with: npm run test:perf
export default defineConfig({
  testDir: 'tests/perf',
  workers: 1,
  retries: 0, // a budget that passes on the second try has not been met
  timeout: 180_000,
  use: { baseURL: 'http://localhost:8787' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx wrangler dev --port 8787',
    url: 'http://localhost:8787',
    reuseExistingServer: !process.env.CI,
  },
});
