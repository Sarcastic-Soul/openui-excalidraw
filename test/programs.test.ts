import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OpenUIScene } from "../src/scene";
import { createDeskTools } from "../demo/tools";

const dir = new URL("../demo/programs/", import.meta.url);
// broken-answer.oui has mistakes on purpose (test/excalidraw.test.ts checks how they show)
const programs = readdirSync(dir).filter((f) => f.endsWith(".oui") && f !== "broken-answer.oui");

describe("demo programs", () => {
  for (const file of programs) {
    it(`${file} draws without errors`, async () => {
      const errors: unknown[] = [];
      const scene = new OpenUIScene({ toolProvider: createDeskTools(), onError: (e) => errors.push(...e) });
      const result = scene.update(readFileSync(new URL(file, dir), "utf8"), false);
      await new Promise((r) => setTimeout(r, 20));
      await scene.settled();
      const final = scene.result!;
      console.log(file, result.elements.length, "->", final.elements.length, "elements,", final.hits.length, "hits");
      expect(final.elements.length).toBeGreaterThan(10);
      expect(errors).toEqual([]);
      scene.dispose();
    });
  }
});
