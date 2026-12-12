import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 1,
  reporter: [["list"]],
  outputDir: ".scratch/playwright",
  use: {
    baseURL: "http://localhost:5303",
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] },
  },
  webServer: {
    command: "npx vite",
    url: "http://localhost:5303",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
