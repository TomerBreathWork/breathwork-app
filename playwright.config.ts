import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';
import { firstPracticeKey, firstPracticeValue } from './src/first-practice-acknowledgement';

const production = process.env.PLAYWRIGHT_TEST_PRODUCTION === '1';
const url = 'http://127.0.0.1:5174/breathwork-app/';

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: url,
    // Existing exercise suites bypass first-run messages; dedicated tests start fresh.
    storageState: { cookies: [], origins: [{ origin: "http://127.0.0.1:5174", localStorage: [
      { name: "breath-flow-analytics-consent", value: "denied" },
      { name: "breath-flow-kids-welcome-v1", value: "1" },
      { name: firstPracticeKey, value: firstPracticeValue },
    ] }] },
    // Existing network-mocking tests exercise application logic directly. The
    // dedicated production PWA suite explicitly enables real service workers.
    serviceWorkers: 'block',
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH ||
        (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      args: ['--no-sandbox'],
    },
  },
  webServer: {
    command: production
      ? 'npm run preview -- --port 5174 --strictPort'
      : 'npm run dev -- --port 5174 --strictPort',
    url,
    reuseExistingServer: false,
  },
  reporter: 'list',
});
