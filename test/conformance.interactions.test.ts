/**
 * Level 2 of the OpenUI 1.0 conformance suite (interactions.json), run through this renderer:
 * each program is drawn onto a scene, then the steps click the drawn Button and type into the
 * drawn Input by statement name, exactly as a user's click on the canvas does (scene.click and
 * scene.type call the same handlers as the pointer). Checks follow upstream's runner
 * (lang-core runtime/renderer/__tests__/conformance.interactions.test.ts, MIT).
 */
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { ActionEvent } from "@openuidev/lang-core";
import { afterAll, describe, expect, it } from "vitest";
import { OpenUIScene, estimateLineWidth } from "../src";
import { FIXTURES, fixtureDirs, fixtureLibrary, readFixture } from "./fixture-library";

type Dict = Record<string, unknown>;

const json = (v: unknown) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const same = (a: unknown, b: unknown) => isDeepStrictEqual(json(a), json(b));
const str = JSON.stringify;

async function runInteractions(program: string, { interactions: steps, expected }: { interactions: Dict[]; expected: Dict }) {
  const events: Dict[] = [];
  const toolCalls: Dict[] = [];
  const tools: Record<string, (args: Dict) => Promise<unknown>> = {};
  const setTool = (name: string, result: unknown) => {
    tools[name] = async (args) => (toolCalls.push({ tool: name, args: json(args) }), json(result));
  };
  let i = 0;
  for (; i < steps.length && "tool" in steps[i]; i++) setTool(steps[i].tool as string, steps[i].result);

  const scene = new OpenUIScene({
    library: fixtureLibrary,
    toolProvider: tools,
    measure: estimateLineWidth,
    onAction: (e: ActionEvent) => events.push(e as unknown as Dict),
  });
  const settle = async () => {
    for (let k = 0; k < 5; k++) {
      await new Promise((r) => setTimeout(r, 0));
      await scene.settled();
    }
  };
  const diffs: string[] = [];
  try {
    scene.update(program, false);
    await settle();
    for (; i < steps.length; i++) {
      const s = steps[i];
      if ("tool" in s) {
        setTool(s.tool as string, s.result);
        continue;
      }
      const [id, text] = "type" in s ? (s.type as [string, string]) : [s.click as string, ""];
      const done = "type" in s ? scene.type(id, text) : scene.click(id);
      if (!done) {
        diffs.push(`step ${i}: nothing drawn for ${id}`);
        break;
      }
      await settle();
    }
    const want = (expected.events as Dict[]) ?? [];
    const eventsOk = want.length === events.length && want.every((w, k) => Object.entries(w).every(([key, v]) => same(v, events[k][key])));
    if (!eventsOk) diffs.push(`events: expected ${str(want)}, got ${str(json(events))}`);
    for (const [key, v] of Object.entries((expected.state as Dict) ?? {})) {
      const got = scene.view!.store.get(key);
      if (!same(v, got)) diffs.push(`state ${key}: expected ${str(v)}, got ${str(got)}`);
    }
    const calls = toolCalls.filter((c, k) => k === 0 || !same(c, toolCalls[k - 1]));
    if (expected.toolCalls && !same(expected.toolCalls, calls)) diffs.push(`toolCalls: expected ${str(expected.toolCalls)}, got ${str(calls)}`);
  } finally {
    scene.dispose();
  }
  return diffs;
}

const cases = fixtureDirs().flatMap((area) =>
  fixtureDirs(area)
    .filter((name) => fs.existsSync(path.join(FIXTURES, area, name, "interactions.json")))
    .map((name) => [area, name] as const),
);
const results: Record<string, string> = {};

describe("OpenUI conformance (interactions), drawn on an Excalidraw scene", () => {
  it("finds the interaction cases", () => expect(cases.length).toBeGreaterThan(0));

  for (const [area, name] of cases) {
    const id = `${area}/${name}#interactions`;
    it(id, async () => {
      const diffs = await runInteractions(readFixture(area, name, "input.oui"), JSON.parse(readFixture(area, name, "interactions.json")));
      results[id] = diffs.length ? "fail" : "pass";
      if (diffs.length) expect.fail(`${id}\n  ${diffs.join("\n  ")}`);
    });
  }

  afterAll(() => {
    const report = process.env.OPENUI_CONFORMANCE_REPORT;
    if (report) fs.writeFileSync(`${report}.interactions.json`, JSON.stringify(results, null, 2) + "\n");
  });
});
