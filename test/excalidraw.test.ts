/**
 * renderOpenUIToExcalidraw against a small stand-in for the Excalidraw API (no DOM): what it
 * writes, what it leaves alone, and edits (applyPatch).
 */
import { readFileSync } from "node:fs";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { describe, expect, it } from "vitest";
import { createDeskTools } from "../demo/tools";
import { estimateLineWidth, renderOpenUIToExcalidraw } from "../src";
import { completeStatements } from "../src/scene";

const program = (name: string) => readFileSync(new URL(`../demo/programs/${name}.oui`, import.meta.url), "utf8");
const patch = (name: string) => readFileSync(new URL(`../demo/patches/${name}.oui`, import.meta.url), "utf8");
const tick = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
};

function fakeExcalidraw() {
  let elements: ExcalidrawElement[] = [];
  const appState = {
    width: 1200,
    height: 800,
    offsetLeft: 0,
    offsetTop: 0,
    scrollX: 0,
    scrollY: 0,
    zoom: { value: 1 },
    activeTool: { type: "selection" },
    viewBackgroundColor: "#ffffff",
  };
  const api = {
    getSceneElementsIncludingDeleted: () => elements,
    getSceneElements: () => elements.filter((e) => !e.isDeleted),
    getAppState: () => appState,
    getFiles: () => ({}),
    addFiles: () => {},
    onChange: () => () => {},
    onScrollChange: () => () => {},
    scrollToContent: () => {},
    setCursor: () => {},
    resetCursor: () => {},
    updateScene: (u: { elements?: ExcalidrawElement[]; appState?: Record<string, unknown> }) => {
      if (u.elements) elements = [...u.elements];
      if (u.appState) Object.assign(appState, u.appState);
    },
  };
  return { api: api as unknown as ExcalidrawImperativeAPI, all: () => elements, set: (next: ExcalidrawElement[]) => (elements = next) };
}

describe("renderOpenUIToExcalidraw", () => {
  it("leaves the user's copies of drawn elements alone", async () => {
    const canvas = fakeExcalidraw();
    const ui = renderOpenUIToExcalidraw(canvas.api, { measure: estimateLineWidth, follow: false });
    ui.update(program("counter"), false);
    await tick();
    const ours = canvas.all().length;
    // Copy/paste keeps customData but gives new ids
    const copies = canvas.all().slice(1, 6).map((el) => ({ ...el, id: `copy-${el.id}`, x: el.x + 900 }));
    canvas.set([...canvas.all(), ...copies] as ExcalidrawElement[]);
    const plus = ui.scene.result!.hits.find((h) => h.kind === "press" && ui.scene.result!.elements.some((e) => e.id === h.elementId))!;
    // Click "+1": the UI redraws
    const button = ui.scene.result!.elements.find((e) => e.type === "text" && (e as unknown as { text: string }).text === "+1")!;
    const found = ui.scene.hitAt(button.x + 2, button.y + 2, ui.scene.result!.elements);
    expect(found && plus).toBeTruthy();
    if (found?.hit.kind === "press") found.hit.run({ fx: 0.5, fy: 0.5 });
    await tick();
    expect(ui.scene.view!.store.get("$count")).toBe(1);
    expect(canvas.all().filter((e) => e.id.startsWith("copy-"))).toHaveLength(5);
    expect(canvas.all().length).toBe(ours + 5);
    expect(ui.getElements().some((e) => e.id.startsWith("copy-"))).toBe(false);
    ui.dispose({ removeElements: true });
    expect(canvas.all().map((e) => e.id).sort()).toEqual(copies.map((e) => e.id).sort());
  });

  it("applies a streamed edit; untouched statements keep their elements", async () => {
    const canvas = fakeExcalidraw();
    const ui = renderOpenUIToExcalidraw(canvas.api, { measure: estimateLineWidth, follow: false, toolProvider: createDeskTools() });
    ui.update(program("support-desk"), false);
    await tick();
    const before = new Map(canvas.all().map((e) => [e.id, e]));
    const filters = canvas.all().filter((e) => (e.customData as { openui?: { key: string } }).openui?.key.includes("/filters"));
    expect(filters.length).toBeGreaterThan(5);
    const edit = patch("support-desk");
    for (let end = 10; end < edit.length; end += 23) {
      ui.applyPatch(edit.slice(0, end), true);
      const ids = canvas.all().map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
      // The filters statement is never touched: same ids the whole time
      for (const el of filters) expect(ids).toContain(el.id);
    }
    ui.applyPatch(edit, false);
    await tick();
    const after = canvas.all();
    const texts = after.filter((e) => e.type === "text").map((e) => (e as unknown as { text: string }).text);
    expect(texts).toContain("Closed");
    expect(texts.some((t) => t.startsWith("Edited:"))).toBe(true);
    // Unchanged elements are the very same objects (no version bump)
    const same = filters.filter((el) => after.find((e) => e.id === el.id) === before.get(el.id));
    expect(same.length).toBe(filters.length);
    expect(ui.text).toContain("kpiClosed = Card(");
    expect(ui.text).toContain("filters = Card(");
  });

  it("draws the answer's errors on the canvas", async () => {
    const canvas = fakeExcalidraw();
    const errors: string[] = [];
    const ui = renderOpenUIToExcalidraw(canvas.api, { measure: estimateLineWidth, follow: false, onError: (e) => errors.push(...e.map((x) => x.code)) });
    ui.update(program("broken-answer"), false);
    await tick();
    expect(errors).toContain("unknown-component");
    const texts = canvas.all().filter((e) => e.type === "text").map((e) => (e as unknown as { text: string }).text);
    expect(texts.some((t) => t.includes("[Unknown: Sparkline]"))).toBe(true);
    expect(texts.some((t) => t.includes("weekTotal is used but never defined"))).toBe(true);
    expect(texts).toContain("Mon");
  });
});

describe("completeStatements", () => {
  it("holds back the statement still being written", () => {
    expect(completeStatements("a = 1\nb = Card([")).toBe("a = 1\n");
    expect(completeStatements("a = 1\n")).toBe("");
    expect(completeStatements("Sure:\n```openui\na = 1\nb = 2\n```\nDone")).toBe("a = 1\nb = 2\n");
  });
});
