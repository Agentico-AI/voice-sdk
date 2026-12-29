import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "apps/demo/e2e",
  timeout: 60_000,
  use: { baseURL: "http://localhost:3077", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "npm run start -w voice-sdk-demo", url: "http://localhost:3077/plain.html", reuseExistingServer: true, timeout: 120_000 },
});
