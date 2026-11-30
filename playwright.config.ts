import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

const apiBaseUrl = (process.env.MAZAPIN_API_URL || 'http://127.0.0.1:4000/api').replace(/\/+$/, '');
const expoUrl = 'http://localhost:8081';
const webUrl = 'http://127.0.0.1:3000';
const reuseExistingServer = process.env.PLAYWRIGHT_REUSE_EXISTING === 'true';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  outputDir: 'test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 35_000,
  expect: { timeout: 8_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    ...devices['Desktop Chrome'],
    browserName: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'expo-mobile',
      testMatch: 'mobile.spec.ts',
      use: { baseURL: expoUrl },
    },
    {
      name: 'web-pwa',
      testMatch: 'web.spec.ts',
      use: { baseURL: webUrl },
    },
    {
      name: 'api',
      testMatch: 'api.spec.ts',
    },
    {
      name: 'wearable-websocket',
      testMatch: 'wearable.spec.ts',
    },
  ],
  webServer: [
    {
      command: 'npx expo start --web --port 8081 --host localhost',
      url: expoUrl,
      cwd: process.cwd(),
      reuseExistingServer,
      timeout: 120_000,
      env: {
        CI: '1',
        BROWSER: 'none',
        EXPO_PUBLIC_API_URL: apiBaseUrl,
      },
    },
    {
      command: 'npm start',
      url: webUrl,
      cwd: resolve(process.cwd(), 'web'),
      reuseExistingServer,
      timeout: 120_000,
      env: {
        BROWSER: 'none',
        CI: 'true',
        HOST: '127.0.0.1',
        PORT: '3000',
        REACT_APP_API_BASE_URL: apiBaseUrl,
      },
    },
  ],
});