import { finalizeElements } from "./core/scene.js";
import { toExcalidrawFile } from "./file.js";
import { OpenUIScene } from "./scene.js";
/**
 * Draws a complete OpenUI Lang program. Waits for queries (with a `toolProvider`) and defaults
 * to settle, then returns the final elements.
 */
export async function openuiToExcalidrawElements(text, options = {}) {
    const scene = new OpenUIScene(options);
    try {
        scene.update(text, false);
        for (let i = 0; i < 10; i++) {
            await new Promise((r) => setTimeout(r, 0));
            await scene.settled();
        }
        return finalizeElements(scene.result?.elements ?? [], new Map(), new Map(), Date.now());
    }
    finally {
        scene.dispose();
    }
}
/** The same, as the text of a .excalidraw file. */
export async function openuiToExcalidrawFile(text, options = {}) {
    return toExcalidrawFile(await openuiToExcalidrawElements(text, options));
}
