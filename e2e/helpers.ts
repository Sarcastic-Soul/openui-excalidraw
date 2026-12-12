import type { Page } from "@playwright/test";

export const SHOTS = "docs/screenshots";

/** Open the demo with a saved program streaming and wait until the stream is complete. */
export async function play(page: Page, program: string, speed = 3) {
  await page.goto(`/?program=${program}&autoplay=1&speed=${speed}`);
  await page.waitForFunction(() => window.__oui?.done === true, null, { timeout: 60_000 });
  await page.waitForTimeout(300);
}

type Match = { text?: string; component?: string; type?: string; statementId?: string; nth?: number };

/** Scene info about the first drawn element matching `m` (text elements by their text). */
export async function find(page: Page, m: Match) {
  return page.evaluate((m) => {
    // Only the renderer's own elements, not copies the user made of them
    const els = window.__oui!.renderer!.getElements().filter((el: any) => {
      const ou = el.customData?.openui;
      if (!ou) return false;
      if (m.type && el.type !== m.type) return false;
      if (m.text !== undefined && (el.type !== "text" || el.text !== m.text)) return false;
      if (m.component && ou.component !== m.component) return false;
      if (m.statementId && ou.statementId !== m.statementId) return false;
      return true;
    });
    const el: any = els[m.nth ?? 0];
    return el ? { id: el.id, x: el.x, y: el.y, width: el.width, height: el.height, text: el.text } : null;
  }, m);
}

export async function texts(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    window.__oui!.renderer!.getElements()
      .filter((el: any) => el.type === "text")
      .map((el: any) => String(el.text).replace(/\s+/g, " ")),
  );
}

/** Scroll the canvas so a scene point is in view, then return its viewport position. */
export async function toScreen(page: Page, x: number, y: number) {
  const scrolled = await page.evaluate(
    ([x, y]) => {
      const api = window.__oui!.api!;
      const s = api.getAppState();
      const z = s.zoom.value;
      const vx = (x + s.scrollX) * z;
      const vy = (y + s.scrollY) * z;
      if (vx >= 40 && vy >= 120 && vx <= s.width - 40 && vy <= s.height - 80) return false;
      api.updateScene({ appState: { scrollX: s.width / 2 / z - x, scrollY: s.height / 2 / z - y } });
      return true;
    },
    [x, y],
  );
  if (scrolled) await page.waitForTimeout(150);
  return page.evaluate(
    ([x, y]) => {
      const s = window.__oui!.api!.getAppState();
      const z = s.zoom.value;
      return { x: (x + s.scrollX) * z + s.offsetLeft, y: (y + s.scrollY) * z + s.offsetTop };
    },
    [x, y],
  );
}

/** Click the drawn element matching `m` at a fraction of its box (default: center). */
export async function clickDrawn(page: Page, m: Match, fx = 0.5, fy = 0.5) {
  const el = await find(page, m);
  if (!el) throw new Error(`nothing drawn for ${JSON.stringify(m)}`);
  await page.waitForTimeout(100);
  const p = await toScreen(page, el.x + el.width * fx, el.y + el.height * fy);
  const size = page.viewportSize()!;
  if (p.x < 340 || p.y < 0 || p.x > size.width || p.y > size.height) throw new Error(`off screen: ${JSON.stringify(p)}`);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(250);
}

export async function state(page: Page, name: string) {
  return page.evaluate((name) => window.__oui!.renderer!.scene.view!.store.get(name), name);
}

/**
 * Before a screenshot: zoom and scroll so the whole drawing is in view, clear of Excalidraw's
 * toolbar (top) and zoom control (bottom left).
 */
export async function fit(page: Page) {
  await page.evaluate(() => {
    const api = window.__oui!.api!;
    const els = window.__oui!.renderer!.getElements();
    if (!els.length) return;
    const x0 = Math.min(...els.map((e) => e.x)), y0 = Math.min(...els.map((e) => e.y));
    const x1 = Math.max(...els.map((e) => e.x + e.width)), y1 = Math.max(...els.map((e) => e.y + e.height));
    const s = api.getAppState();
    const top = 110, bottom = 72, side = 40;
    const zoom = Math.min(1, (s.width - side * 2) / (x1 - x0), (s.height - top - bottom) / (y1 - y0));
    api.updateScene({
      appState: {
        zoom: { value: zoom as never },
        scrollX: (s.width / zoom - (x1 - x0)) / 2 - x0,
        scrollY: top / zoom - y0,
      },
    });
  });
  await page.waitForTimeout(250);
}
