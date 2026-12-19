import { fileURLToPath } from "url";

import { defineConfig, devices } from "@playwright/test";

process.env["VITE_INTEGRATION_TEST"] = "true";

/** https://playwright.dev/docs/test-configuration. */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: process.env["CI"] ? 2 : 0,
  ...(process.env["CI"] ? { workers: 1 } : {}),
  reporter: [
    ["line"],
    ["html"],
    ...(process.env["CI"] ? ([["github"]] as const) : []),
  ],
  use: {
    baseURL: "http://localhost:5173",
    screenshot: "only-on-failure",
    trace: "on-first-retry",
  },
  webServer: {
    reuseExistingServer: true,
    command: "pnpm start:e2e",
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    port: 5173,
    env: {
      VITE_COVERAGE: "1",
    },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },
    // {
    //   name: 'webkit',
    //   use: { ...devices['Desktop Safari'] },
    // },
  ],
});
