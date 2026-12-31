import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 90_000,
  fullyParallel: true,
  // An action that waits for ever says nothing about where it stopped.
  use: { actionTimeout: 20_000 },
  forbidOnly: Boolean(process.env.CI),
});
