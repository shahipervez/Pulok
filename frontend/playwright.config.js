// End-to-end tests. Locally they run against the dev servers (frontend :5173 → backend :8000);
// set BASE_URL to test a deployed site, e.g. BASE_URL=https://sonarhorin-xyz.vercel.app npm run test:e2e
import fs from "fs";
import { defineConfig, devices } from "@playwright/test";

// optional local secrets for testing protected Vercel previews (git-ignored): VERCEL_BYPASS=...
try {
  for (const line of fs.readFileSync(new URL("./.env.e2e.local", import.meta.url), "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch { /* no local secrets */ }

const BASE_URL = process.env.BASE_URL || "http://localhost:5173";
// Vercel "Protection Bypass for Automation" (VERCEL_BYPASS) is added only to our own site's requests — see e2e/base.js.

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["json", { outputFile: "test-results/e2e.json" }]],
  use: { baseURL: BASE_URL, trace: "retain-on-failure", locale: "en-US", serviceWorkers: "block" },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "pixel-7", use: { ...devices["Pixel 7"] } },
    { name: "iphone-14", use: { ...devices["iPhone 14"] } },
  ],
});
