import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://127.0.0.1:7499', ...devices['iPhone 13'], browserName: 'chromium', viewport: { width: 390, height: 844 } },
  webServer: { command: 'node bin/session-board.mjs --demo --port 7499', url: 'http://127.0.0.1:7499/api/board', reuseExistingServer: false },
});
