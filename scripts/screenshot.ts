/**
 * Screenshots of the demo while a saved program streams and after it finishes.
 *   npx tsx scripts/screenshot.ts support-desk [outDir]   (dev server on :5303)
 */
import { chromium } from "@playwright/test";

const program = process.argv[2] ?? "support-desk";
const out = process.argv[3] ?? "docs/screenshots";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("console", (m) => m.type() === "error" && console.log("console:", m.text()));
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.goto(`http://localhost:5303/?program=${program}&autoplay=1&speed=1`);
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/${program}-streaming.png` });
await page.waitForFunction(() => window.__oui?.done, null, { timeout: 60000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/${program}.png` });
await browser.close();
console.log("saved", program);
