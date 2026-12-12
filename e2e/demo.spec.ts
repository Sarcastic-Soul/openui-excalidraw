/**
 * Browser checks of the demo: streaming into Excalidraw and clicking the drawn UI.
 * Screenshots land in docs/screenshots (they are the README images).
 */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { fit, SHOTS, clickDrawn, find, play, state, texts, toScreen } from "./helpers";

test("streams a program onto the canvas element by element", async ({ page }) => {
  await page.goto("/?program=support-desk&autoplay=1&speed=0.5");
  // Mid-stream: some UI is drawn, the rest is still arriving
  await page.waitForFunction(() => (window.__oui?.api?.getSceneElements().length ?? 0) > 15, null, { timeout: 30_000 });
  const midCount = await page.evaluate(() => window.__oui!.api!.getSceneElements().length);
  const midIds = await page.evaluate(() => window.__oui!.api!.getSceneElements().map((e: any) => e.id));
  await page.screenshot({ path: `${SHOTS}/streaming.png` });
  await page.waitForFunction(() => window.__oui?.done === true, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  const finalIds = await page.evaluate(() => window.__oui!.api!.getSceneElements().map((e: any) => e.id));
  expect(finalIds.length).toBeGreaterThan(midCount);
  // Stable ids: what was drawn mid-stream is updated in place, not replaced
  const kept = midIds.filter((id) => finalIds.includes(id)).length;
  expect(kept / midIds.length).toBeGreaterThan(0.8);
  // Every element is a native Excalidraw element tagged with its OpenUI component
  const kinds = await page.evaluate(() => [...new Set(window.__oui!.api!.getSceneElements().map((e: any) => e.type))]);
  expect(kinds).toEqual(expect.arrayContaining(["frame", "rectangle", "text", "line", "ellipse"]));
  await page.screenshot({ path: `${SHOTS}/support-desk.png` });
});

test("counter: drawn buttons run @Set and the dependent text redraws", async ({ page }) => {
  await play(page, "counter");
  for (let i = 0; i < 3; i++) await clickDrawn(page, { text: "+1" });
  expect(await state(page, "$count")).toBe(3);
  expect(await texts(page)).toContain("Count: 3");
  expect(await texts(page)).toContain("Nice");
  await page.screenshot({ path: `${SHOTS}/counter-after-clicks.png` });
  await clickDrawn(page, { text: "Reset" });
  expect(await state(page, "$count")).toBe(0);
});

test("support desk: select, switch and slider change $state, the query reruns, a mutation runs", async ({ page }) => {
  await play(page, "support-desk");
  const before = await texts(page);
  expect(before).toContain("T-101");
  // Select: open the drawn dropdown, pick an option
  await clickDrawn(page, { text: "All regions" });
  expect(await find(page, { text: "APAC" })).not.toBeNull();
  await page.screenshot({ path: `${SHOTS}/select-open.png` });
  await clickDrawn(page, { text: "APAC" });
  await page.waitForTimeout(400);
  expect(await state(page, "$region")).toBe("apac");
  let now = await texts(page);
  expect(now).toContain("T-103");
  expect(now).not.toContain("T-101");
  // Switch: include closed tickets
  await clickDrawn(page, { text: "Show closed" });
  expect(await state(page, "$opts")).toEqual({ showClosed: true });
  now = await texts(page);
  expect(now).toContain("T-106");
  // Slider: click near the right end of the track
  const track = await find(page, { component: "Slider", type: "rectangle" });
  expect(track).not.toBeNull();
  await clickDrawn(page, { component: "Slider", type: "rectangle" }, 0.8, 0.5);
  expect(await state(page, "$minAge")).toEqual([8]);
  now = await texts(page);
  expect(now).toContain("T-106");
  expect(now).not.toContain("T-103");
  // Tabs: the chart view
  await clickDrawn(page, { text: "By status" });
  expect(await find(page, { component: "BarChart", type: "rectangle" })).not.toBeNull();
  await fit(page);
  await page.screenshot({ path: `${SHOTS}/support-desk-after.png` });
  // Mutation + query refresh + @Set through one button
  await clickDrawn(page, { text: "Close tickets older than 5 days" });
  await page.waitForTimeout(600);
  expect(await state(page, "$closed")).toBe(true);
  expect(await texts(page)).toContain("Closed");
});

test("signup form: typing in a drawn input, validation, radio, chips, checkboxes, modal", async ({ page }) => {
  await play(page, "signup-form");
  // Submitting empty shows the validation errors under the fields
  await clickDrawn(page, { text: "Create account" });
  expect(await page.evaluate(() => window.__oui!.events.length)).toBe(0);
  const errs = (await texts(page)).filter((t) => /required/i.test(t));
  expect(errs.length).toBeGreaterThan(0);
  await fit(page);
  await page.screenshot({ path: `${SHOTS}/form-validation.png` });
  // Type into the drawn Name input: a text box opens over it
  await clickDrawn(page, { component: "Input", type: "rectangle", nth: 0 });
  await page.keyboard.type("Ada Lovelace");
  await page.keyboard.press("Enter");
  expect(await texts(page)).toContain("Ada Lovelace");
  await clickDrawn(page, { component: "Input", type: "rectangle", nth: 1 });
  await page.keyboard.type("ada@example.com");
  await page.keyboard.press("Enter");
  // Date
  await clickDrawn(page, { component: "DatePicker", type: "rectangle" });
  await page.locator(".openui-excalidraw-editor").fill("2026-12-20");
  await page.keyboard.press("Enter");
  // Radio, chips, checkbox
  await clickDrawn(page, { text: "Company" });
  await clickDrawn(page, { text: "Charts" });
  await clickDrawn(page, { text: "Beta builds" });
  const form = await page.evaluate(() => window.__oui!.renderer!.scene.view!.getFieldValue("signup", "topics"));
  expect(form).toEqual(["canvas", "charts"]);
  await fit(page);
  await page.screenshot({ path: `${SHOTS}/form-filled.png` });
  await clickDrawn(page, { text: "Create account" });
  const events = await page.evaluate(() => window.__oui!.events);
  expect(events[0].type).toBe("continue_conversation");
  expect(events[0].humanFriendlyMessage).toBe("Create my beta account");
  expect(JSON.stringify(events[0].formState)).toContain("Ada Lovelace");
  // Modal via @Set($showTerms, true)
  await clickDrawn(page, { text: "Read the terms" });
  expect(await find(page, { text: "Beta terms" })).not.toBeNull();
  await fit(page);
  await page.screenshot({ path: `${SHOTS}/modal.png` });
  await clickDrawn(page, { text: "Got it" });
  expect(await find(page, { text: "Beta terms" })).toBeNull();
});

test("edit mode: clicks select like plain Excalidraw; moved parts stay moved after redraws", async ({ page }) => {
  await play(page, "counter");
  await page.getByTestId("interactive").uncheck();
  await clickDrawn(page, { text: "+1" });
  expect(await state(page, "$count")).toBe(0);
  const selected = await page.evaluate(() => Object.keys(window.__oui!.api!.getAppState().selectedElementIds).length);
  expect(selected).toBeGreaterThan(0);
  // Drag the title somewhere else, back to use mode, click +1: the title stays where it was put
  const title = (await find(page, { text: "Counter" }))!;
  const from = await toScreen(page, title.x + 10, title.y + 8);
  await page.keyboard.press("Escape");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 120, from.y + 10, { steps: 6 });
  await page.mouse.up();
  const moved = (await find(page, { text: "Counter" }))!;
  expect(moved.x - title.x).toBeGreaterThan(50);
  await page.getByTestId("interactive").check();
  await clickDrawn(page, { text: "+1" });
  expect(await state(page, "$count")).toBe(1);
  const after = (await find(page, { text: "Counter" }))!;
  expect(Math.round(after.x)).toBe(Math.round(moved.x));
  await fit(page);
  await page.screenshot({ path: `${SHOTS}/edited.png` });
});

test("export: the drawing downloads as a .excalidraw file", async ({ page }) => {
  await play(page, "trip-planner");
  await page.screenshot({ path: `${SHOTS}/trip-planner.png` });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export .excalidraw" }).click();
  const file = await download;
  const path = await file.path();
  const json = JSON.parse(readFileSync(path, "utf8"));
  expect(json.type).toBe("excalidraw");
  expect(json.elements.length).toBeGreaterThan(50);
});

test("recorded live answer: the model's stage filter drives @Filter and @Each", async ({ page }) => {
  await play(page, "live-crm");
  expect(await texts(page)).toContain("Starter API Integration");
  await clickDrawn(page, { text: "All Stages", component: "Select" });
  await clickDrawn(page, { text: "Closed Won", component: "Select" });
  expect(await state(page, "$stage")).toBe("Closed Won");
  const now = await texts(page);
  expect(now).toContain("Annual Cloud Expansion");
  expect(now).not.toContain("Starter API Integration");
  await page.screenshot({ path: `${SHOTS}/live-crm-filtered.png` });
});

test("gallery: charts, an editable table and option cards", async ({ page }) => {
  await play(page, "gallery");
  await page.screenshot({ path: `${SHOTS}/gallery-charts.png` });
  await clickDrawn(page, { text: "Data" });
  expect(await texts(page)).toContain("Catering");
  // Edit a number cell: an input opens over it
  await clickDrawn(page, { text: "800" });
  await page.locator(".openui-excalidraw-editor").fill("950");
  await page.keyboard.press("Enter");
  expect(await texts(page)).toContain("950");
  expect((await texts(page)).some((t) => t.startsWith("Save changes"))).toBe(true);
  await page.screenshot({ path: `${SHOTS}/gallery-data.png` });
  await clickDrawn(page, { text: "Choices" });
  await clickDrawn(page, { text: "Company" });
  const plan = await page.evaluate(() => window.__oui!.renderer!.scene.view!.getFieldValue(undefined, "plan"));
  expect(JSON.stringify(plan)).toContain("org");
  await page.screenshot({ path: `${SHOTS}/gallery-choices.png` });
});

test("edit the answer: a saved patch streams in, untouched parts keep their elements", async ({ page }) => {
  await play(page, "support-desk");
  const filtersBefore = await page.evaluate(() =>
    window.__oui!.renderer!.getElements().filter((e: any) => e.customData.openui.statementId === "regionField").map((e) => [e.id, e.version]),
  );
  expect(filtersBefore.length).toBeGreaterThan(0);
  await page.getByTestId("apply-edit").click();
  await page.waitForFunction(() => window.__oui?.done === true, null, { timeout: 60_000 });
  await page.waitForTimeout(300);
  const now = await texts(page);
  expect(now.some((t) => t.startsWith("Edited:"))).toBe(true);
  expect(now).toContain("Closed");
  const filtersAfter = await page.evaluate(() =>
    window.__oui!.renderer!.getElements().filter((e: any) => e.customData.openui.statementId === "regionField").map((e) => [e.id, e.version]),
  );
  expect(filtersAfter).toEqual(filtersBefore);
  await fit(page);
  await page.screenshot({ path: `${SHOTS}/support-desk-edited.png` });
});

test("an answer with mistakes: the problems are drawn on the canvas", async ({ page }) => {
  await play(page, "broken-answer");
  const now = await texts(page);
  expect(now.some((t) => t.includes("[Unknown: Sparkline]"))).toBe(true);
  expect(now.some((t) => t.includes("weekTotal is used but never defined"))).toBe(true);
  expect(now).toContain("Mon");
  await expect(page.getByTestId("issues")).toContainText("unknown-component");
  await fit(page);
  await page.screenshot({ path: `${SHOTS}/broken-answer.png` });
});

test("showcase: card blocks, images, carousel paging, icon buttons", async ({ page }) => {
  await play(page, "showcase");
  const now = await texts(page);
  for (const t of ["Weekend in Porto", "Budget", "River flat", "Douro valley day trip", "Day 1", "Share this plan"]) expect(now).toContain(t);
  const images = await page.evaluate(() => window.__oui!.api!.getSceneElements().filter((e) => e.type === "image").length);
  expect(images).toBeGreaterThan(4);
  await fit(page);
  await page.screenshot({ path: `${SHOTS}/showcase.png` });
  // The carousel shows the slides that fit; the arrow pages on
  const day3 = await find(page, { text: "Day 3" });
  if (!day3) {
    await clickDrawn(page, { component: "Carousel", type: "ellipse", nth: 1 });
    expect(await find(page, { text: "Day 3" })).not.toBeNull();
  }
  await clickDrawn(page, { component: "IconButton", type: "ellipse", nth: 2 });
  const events = await page.evaluate(() => window.__oui!.events);
  expect(events[0].humanFriendlyMessage).toBe("Save the plan");
});

test("copies of the drawn UI are the user's: they survive redraws", async ({ page }) => {
  await play(page, "counter");
  await page.getByTestId("interactive").uncheck();
  const title = (await find(page, { text: "Counter" }))!;
  const at = await toScreen(page, title.x + 10, title.y + 8);
  await page.mouse.click(at.x, at.y);
  await page.keyboard.press("Control+d");
  await page.waitForTimeout(200);
  // Move the copy (it stays selected) clear of the original
  await page.evaluate(() => {
    const api = window.__oui!.api!;
    const picked = api.getAppState().selectedElementIds;
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((e) => (picked[e.id] ? { ...e, x: e.x + 900, version: e.version + 1 } : e)),
    });
  });
  const count = () => page.evaluate(() => window.__oui!.api!.getSceneElements().length);
  const withCopy = await count();
  const ours = await page.evaluate(() => window.__oui!.renderer!.getElements().length);
  expect(withCopy).toBeGreaterThan(ours);
  await page.keyboard.press("Escape");
  await page.getByTestId("interactive").check();
  await clickDrawn(page, { text: "+1" });
  await clickDrawn(page, { text: "+1" });
  expect(await state(page, "$count")).toBe(2);
  expect(await count()).toBe(withCopy);
});

test("resizing the frame lays the UI out again at the new width", async ({ page }) => {
  await play(page, "support-desk");
  const layout = () =>
    page.evaluate(() => {
      const els = window.__oui!.renderer!.getElements();
      const frame = els.find((e) => e.id.endsWith(":frame"))!;
      const right = Math.max(...els.filter((e) => e !== frame).map((e) => e.x + e.width));
      return { frameX: frame.x, frameWidth: frame.width, right, kpiYs: [...new Set(els.filter((e: any) => e.customData.openui.statementId?.startsWith("kpi") && e.type === "rectangle").map((e) => Math.round(e.y)))] };
    });
  const before = await layout();
  expect(before.frameWidth).toBe(760);
  // The user drags the frame's right edge in (Excalidraw calls onChange)
  await page.evaluate(() => {
    const api = window.__oui!.api!;
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((e) => (e.id.endsWith(":frame") ? { ...e, width: 400, version: e.version + 1 } : e)),
    });
  });
  await page.waitForTimeout(500);
  const after = await layout();
  expect(after.frameWidth).toBe(400);
  expect(after.right).toBeLessThanOrEqual(after.frameX + 400);
  // The three KPI cards no longer fit on one line
  expect(after.kpiYs.length).toBeGreaterThan(before.kpiYs.length);
  await fit(page);
  await page.screenshot({ path: `${SHOTS}/resized.png` });
});
