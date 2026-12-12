/** One-shot conversion, no canvas needed: OpenUI Lang text to Excalidraw elements or a file. */
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { finalizeElements } from "./core/scene.ts";
import { toExcalidrawFile } from "./file.ts";
import { OpenUIScene, type SceneOptions } from "./scene.ts";

/**
 * Draws a complete OpenUI Lang program. Waits for queries (with a `toolProvider`) and defaults
 * to settle, then returns the final elements.
 */
export async function openuiToExcalidrawElements(text: string, options: SceneOptions = {}): Promise<ExcalidrawElement[]> {
  const scene = new OpenUIScene(options);
  try {
    scene.update(text, false);
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 0));
      await scene.settled();
    }
    return finalizeElements(scene.result?.elements ?? [], new Map(), new Map(), Date.now());
  } finally {
    scene.dispose();
  }
}

/** The same, as the text of a .excalidraw file. */
export async function openuiToExcalidrawFile(text: string, options: SceneOptions = {}): Promise<string> {
  return toExcalidrawFile(await openuiToExcalidrawElements(text, options));
}
