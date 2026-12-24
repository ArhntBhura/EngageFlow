import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 45000,
  expect: { timeout: 15000 },
  use: { baseURL: "http://localhost:3210", trace: "retain-on-failure" },
  webServer: {
    command: "pnpm dev --webpack -p 3210",
    url: "http://localhost:3210",
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
