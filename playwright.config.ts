import { defineConfig } from "@playwright/test";

/** Same as vite.config.ts: PORT in the environment, default 5303. */
const port = Number(process.env.PORT ?? 5303);
const url = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 1,
  reporter: [["list"]],
  outputDir: ".scratch/playwright",
  use: {
    baseURL: url,
    viewport: { width: 1440, height: 900 },
    // Playwright's own Chromium (npx playwright install chromium); CHROME_PATH picks another browser.
    launchOptions: {
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
      args: ["--no-sandbox"],
    },
  },
  webServer: {
    command: "npx vite",
    url,
    env: { PORT: String(port) },
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
