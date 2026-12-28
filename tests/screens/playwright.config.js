import process from "node:process";
import { defineConfig, devices } from "@playwright/test";
import { requireEmulators } from "../support/onlyEmulators.js";

requireEmulators();

export default defineConfig({
  testDir: ".",
  outputDir: "../../test-results",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0, // a test that only sometimes passes must be seen, not repeated
  workers: process.env.CI ? 4 : 8,
  timeout: 90_000,
  // Offline, Firestore tries for about 10 seconds before it gives up.
  expect: { timeout: 25_000 },
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "../../playwright-report" }],
  ],
  use: {
    baseURL: "http://127.0.0.1:4173",
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
    screenshot: "only-on-failure",
    // No effect when the calendar changes month: during one, the old dates are there
    // twice. monthEffect.spec.js switches it on again.
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    { name: "phone", use: devices["Pixel 7"] },
    { name: "computer", use: devices["Desktop Chrome"] },
  ],
  webServer: {
    command:
      "npx vite build -c tests/screens/vite.config.js && npx vite preview -c tests/screens/vite.config.js",
    cwd: "../..",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
  },
});
