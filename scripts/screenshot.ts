/**
 * Screenshots of the demo while a saved program streams and after it finishes, with the whole
 * drawing in view.
 *   npx tsx scripts/screenshot.ts support-desk [outDir]
 * Needs the dev server (npm run dev). PORT picks the port (default 5303), CHROME_PATH a browser
 * other than Playwright's Chromium.
 */
import { chromium } from "@playwright/test";

const program = process.argv[2] ?? "support-desk";
const out = process.argv[3] ?? "docs/screenshots";
const port = Number(process.env.PORT ?? 5303);
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("console", (m) => m.type() === "error" && console.log("console:", m.text()));
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.goto(`http://127.0.0.1:${port}/?program=${program}&autoplay=1&speed=1`);
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/${program}-streaming.png` });
await page.waitForFunction(() => window.__oui?.done, null, { timeout: 60000 });
await page.waitForTimeout(800);
await page.evaluate(() => {
  const api = window.__oui!.api!;
  api.scrollToContent(window.__oui!.renderer!.getElements(), { fitToContent: true });
});
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/${program}.png` });
await browser.close();
console.log("saved", program);
