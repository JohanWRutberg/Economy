import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

const port = 3100;
export const TEST_DB = "postgresql://economy:economy@localhost:5433/economy_test";

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/setup.ts",
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${port}`, locale: "sv-SE", timezoneId: "Europe/Stockholm", trace: "retain-on-failure" },
  webServer: {
    command: `npx next start -p ${port}`,
    reuseExistingServer: !process.env.CI,
    url: `http://localhost:${port}`,
    env: { DATABASE_URL: TEST_DB, BETTER_AUTH_URL: `http://localhost:${port}`, ADMIN_EMAILS: "admin@test.local", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", SMTP_URL: "smtp://localhost:1025" },
  },
});
