/** One-shot conversion, no canvas needed: OpenUI Lang text to Excalidraw elements or a file. */
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { type SceneOptions } from "./scene.js";
/**
 * Draws a complete OpenUI Lang program. Waits for queries (with a `toolProvider`) and defaults
 * to settle, then returns the final elements.
 */
export declare function openuiToExcalidrawElements(text: string, options?: SceneOptions): Promise<ExcalidrawElement[]>;
/** The same, as the text of a .excalidraw file. */
export declare function openuiToExcalidrawFile(text: string, options?: SceneOptions): Promise<string>;
