import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 45000,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4173/fridge-menu/', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit-mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'webkit' } },
  ],
  webServer: [
    {
      command: 'npm run start',
      url: 'http://127.0.0.1:8790/api/health',
      reuseExistingServer: !process.env.CI,
      env: { PORT: '8790', DATA_PATH: ':memory:', SHIWEI_TEST_MODE: '1' },
    },
    {
      command: 'npm run preview -- --port 4173 --outDir dist-e2e',
      url: 'http://127.0.0.1:4173/fridge-menu/',
      reuseExistingServer: !process.env.CI,
      env: { SHIWEI_API_TARGET: 'http://127.0.0.1:8790' },
    },
    {
      command: 'npm run preview -- --port 4174 --outDir dist-cloud-test',
      url: 'http://127.0.0.1:4174/fridge-menu/',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
