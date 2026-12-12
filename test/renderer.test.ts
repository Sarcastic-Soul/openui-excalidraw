import { readFileSync } from "node:fs";
import type { ActionEvent } from "@openuidev/lang-core";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { openuiPromptOptions } from "@openuidev/react-ui/genui-lib/prompt-options";
import { describe, expect, it } from "vitest";
import { createDeskTools } from "../demo/tools";
import {
  OpenUIScene,
  estimateLineWidth,
  openuiExcalidrawLibrary,
  openuiToExcalidrawElements,
  openuiToExcalidrawFile,
  standardPromptOptions,
  type DrawResult,
} from "../src";
import { finalizeElements } from "../src/core/scene";
import { flattenPath, iconPolylines, resolveIcon } from "../src/core/icons";

const program = (name: string) => readFileSync(new URL(`../demo/programs/${name}.oui`, import.meta.url), "utf8");

async function settle(scene: OpenUIScene) {
  for (let k = 0; k < 8; k++) {
    await new Promise((r) => setTimeout(r, 0));
    await scene.settled();
  }
  return scene.result!;
}

/** Click where a drawn text sits, the way a pointer on the canvas does. */
function clickText(scene: OpenUIScene, text: string, at?: { fx: number; fy: number }) {
  const r = scene.result!;
  const el = r.elements.find((e) => e.type === "text" && (e as unknown as { text?: string }).text === text);
  if (!el) throw new Error(`no drawn text "${text}"`);
  const found = scene.hitAt(el.x + el.width / 2, el.y + el.height / 2, r.elements as never);
  if (!found) throw new Error(`"${text}" is not clickable`);
  if (found.hit.kind !== "press") throw new Error(`"${text}" is a text field`);
  found.hit.run(at ?? { fx: found.fx, fy: found.fy });
}

const texts = (r: DrawResult) => r.elements.filter((e) => e.type === "text").map((e) => (e as unknown as { text: string }).text);

describe("standard library", () => {
  it("draws all 82 components of openuiLibrary with the same schemas and prompt", () => {
    const ours = openuiExcalidrawLibrary;
    expect(Object.keys(ours.components)).toHaveLength(82);
    expect(Object.keys(ours.components).sort()).toEqual(Object.keys(openuiLibrary.components).sort());
    for (const [name, c] of Object.entries(ours.components)) expect(typeof c.component.draw, name).toBe("function");
    expect(ours.toJSONSchema()).toEqual(openuiLibrary.toJSONSchema());
    expect(ours.prompt(standardPromptOptions)).toBe(openuiLibrary.prompt(openuiPromptOptions));
  });

  it("draws every prompt example without errors", async () => {
    const examples = (standardPromptOptions.examples ?? []).map((e) => e.slice(e.indexOf("root =")));
    expect(examples.length).toBeGreaterThan(3);
    for (const text of examples) {
      const errors: unknown[] = [];
      const els = await openuiToExcalidrawElements(text, { measure: estimateLineWidth, onError: (e) => errors.push(...e), toolProvider: createDeskTools() });
      expect(els.length, text.slice(0, 60)).toBeGreaterThan(3);
      expect(errors.filter((e) => (e as { source?: string }).source === "render"), text.slice(0, 60)).toEqual([]);
    }
  });
});

describe("streaming", () => {
  it("keeps element ids stable while the text grows", () => {
    const text = program("support-desk");
    const scene = new OpenUIScene({ measure: estimateLineWidth, toolProvider: createDeskTools() });
    const seen = new Map<string, number>();
    let kept = 0;
    let total = 0;
    for (let end = 40; end < text.length; end += 37) {
      const r = scene.update(text.slice(0, end), true);
      const ids = new Set(r.elements.map((e) => e.id));
      expect(ids.size, "ids are unique").toBe(r.elements.length);
      for (const [id] of seen) {
        total++;
        if (ids.has(id)) kept++;
      }
      for (const id of ids) seen.set(id, end);
    }
    // Elements only disappear when the statement they belong to was still incomplete.
    expect(kept / total).toBeGreaterThan(0.95);
    scene.dispose();
  });

  it("reuses unchanged elements and bumps the version of changed ones", () => {
    const scene = new OpenUIScene({ measure: estimateLineWidth });
    const first = finalizeElements(scene.update(program("counter"), false).elements, new Map(), new Map(), 1);
    const byId = new Map(first.map((e) => [e.id, e]));
    clickText(scene, "+1");
    const again = finalizeElements(scene.flush().elements, byId, new Map(), 2);
    const changed = again.filter((e) => e !== byId.get(e.id));
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.length).toBeLessThan(again.length / 2);
    for (const e of changed) if (byId.has(e.id)) expect(e.version).toBeGreaterThan(byId.get(e.id)!.version);
    expect(again.find((e) => e.type === "text" && (e as { text: string }).text === "Count: 1")).toBeTruthy();
    scene.dispose();
  });
});

describe("interaction", () => {
  it("counter: @Set, @Reset and a ternary that swaps components", async () => {
    const scene = new OpenUIScene({ measure: estimateLineWidth });
    scene.update(program("counter"), false);
    for (let i = 0; i < 3; i++) clickText(scene, "+1");
    let r = await settle(scene);
    expect(r.view.store.get("$count")).toBe(3);
    expect(texts(r)).toContain("Count: 3");
    expect(texts(r)).toContain("Nice");
    clickText(scene, "Reset");
    r = await settle(scene);
    expect(r.view.store.get("$count")).toBe(0);
    expect(texts(r)).not.toContain("Nice");
    scene.dispose();
  });

  it("support desk: select, switch, slider rerun the query; the button runs a mutation", async () => {
    const tools = createDeskTools();
    const scene = new OpenUIScene({ measure: estimateLineWidth, toolProvider: tools });
    scene.update(program("support-desk"), false);
    let r = await settle(scene);
    expect(texts(r)).toContain("T-101");
    clickText(scene, "All regions");
    r = await settle(scene);
    clickText(scene, "APAC");
    r = await settle(scene);
    expect(r.view.store.get("$region")).toBe("apac");
    expect(texts(r)).not.toContain("T-101");
    clickText(scene, "Show closed");
    r = await settle(scene);
    expect(r.view.store.get("$opts")).toEqual({ showClosed: true });
    const slider = r.hits.find((h) => h.component === "Slider" && h.kind === "press")!;
    expect(slider).toBeTruthy();
    if (slider.kind === "press") slider.run({ fx: 0.8, fy: 0.5 });
    r = await settle(scene);
    expect(r.view.store.get("$minAge")).toEqual([8]);
    clickText(scene, "Close tickets older than 5 days");
    r = await settle(scene);
    expect(r.view.store.get("$closed")).toBe(true);
    scene.dispose();
  });

  it("signup form: required fields block submit, typed values reach the action event", async () => {
    const events: ActionEvent[] = [];
    const scene = new OpenUIScene({ measure: estimateLineWidth, onAction: (e) => events.push(e) });
    scene.update(program("signup-form"), false);
    let r = await settle(scene);
    clickText(scene, "Create account");
    r = await settle(scene);
    expect(events).toHaveLength(0);
    expect(texts(r).some((t) => /required/i.test(t))).toBe(true);
    expect(scene.type("nameField", "Ada Lovelace")).toBe(true);
    expect(scene.type("emailField", "ada@example.com")).toBe(true);
    expect(scene.type("startField", "2026-12-20")).toBe(true);
    r = await settle(scene);
    clickText(scene, "Create account");
    r = await settle(scene);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("continue_conversation");
    expect(JSON.stringify(events[0].formState)).toContain("Ada Lovelace");
    scene.dispose();
  });
});

describe("icons", () => {
  it("maps model icon names onto Heroicons and flattens SVG paths", () => {
    expect(resolveIcon("calendar")).toBe("calendar");
    expect(resolveIcon("trash-2")).toBe("trash");
    expect(resolveIcon("circle-dollar-sign")).toBe("currency-dollar");
    expect(resolveIcon("not-an-icon-name-at-all")).toBeNull();
    const lines = flattenPath("M0 0 L10 0 C10 5 5 10 0 10 Z", 4);
    expect(lines).toHaveLength(1);
    expect(lines[0][0]).toEqual([0, 0]);
    expect(lines[0].at(-1)).toEqual([0, 0]);
    expect(iconPolylines("check").length).toBeGreaterThan(0);
  });
});

describe(".excalidraw export", () => {
  it("writes a file Excalidraw can open", async () => {
    const file = JSON.parse(await openuiToExcalidrawFile(program("trip-planner"), { measure: estimateLineWidth }));
    expect(file.type).toBe("excalidraw");
    expect(file.version).toBe(2);
    expect(file.elements.length).toBeGreaterThan(50);
    const ids = new Set(file.elements.map((e: { id: string }) => e.id));
    expect(ids.size).toBe(file.elements.length);
    for (const el of file.elements) {
      expect(typeof el.version).toBe("number");
      expect(el.customData?.openui?.component, el.id).toBeTruthy();
      if (el.containerId) expect(ids.has(el.containerId), el.id).toBe(true);
      if (el.frameId) expect(ids.has(el.frameId), el.id).toBe(true);
    }
    expect(file.elements[0].type).toBe("frame");
  });
});
