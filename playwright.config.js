// End-to-end tests of the web app in WebKit (the engine of iOS's WKWebView) at
// iPad size. Supabase, SMK and the Capacitor AdMob plugin are mocked (see
// tests/helpers.js), so no network or device is needed.
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'webkit-ipad',
      use: { ...devices['iPad Pro 11'], browserName: 'webkit' },
    },
  ],
  webServer: {
    command: 'node tests/serve.js 4173',
    url: 'http://127.0.0.1:4173/index.html',
    reuseExistingServer: !process.env.CI,
  },
});
