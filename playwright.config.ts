import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  timeout: 60_000,
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "demo", testDir: "apps/demo/e2e", use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:3077" } },
    { name: "site", testDir: "apps/site/e2e", use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:3088" } },
  ],
  webServer: [
    { command: "npm run start -w voice-sdk-demo", url: "http://localhost:3077/plain.html", reuseExistingServer: true, timeout: 120_000 },
    { command: "npm run start -w voice-sdk-site", url: "http://localhost:3088/", reuseExistingServer: true, timeout: 120_000 },
  ],
});
