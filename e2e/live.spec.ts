/**
 * One real model call through the demo server (OpenUI Gateway). Skipped unless OPENUI_LIVE=1,
 * so normal test runs never spend a call. The answer is saved to demo/recorded/ by the server.
 */
import { expect, test } from "@playwright/test";
import { SHOTS } from "./helpers";

test.skip(!process.env.OPENUI_LIVE, "set OPENUI_LIVE=1 to make a real model call");

test("live: a Gateway answer streams onto the canvas", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/?mode=live");
  const prompt = process.env.OPENUI_PROMPT;
  if (prompt) await page.locator("#prompt").fill(prompt);
  await expect(page.getByTestId("generate")).toBeEnabled();
  await page.getByTestId("generate").click();
  await page.waitForFunction(() => (window.__oui?.api?.getSceneElements().length ?? 0) > 20, null, { timeout: 120_000 });
  await page.screenshot({ path: `${SHOTS}/live-streaming.png` });
  await page.waitForFunction(() => window.__oui?.done === true, null, { timeout: 150_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/live.png` });
  const count = await page.evaluate(() => window.__oui!.api!.getSceneElements().length);
  expect(count).toBeGreaterThan(20);
  await expect(page.getByRole("alert")).toHaveCount(0);
});
