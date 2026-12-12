/**
 * renderOpenUIToExcalidraw: binds an OpenUIScene to a live Excalidraw canvas.
 *
 * - Elements go in with `updateScene` (not added to undo history while streaming); ids are
 *   stable, so each chunk updates the canvas in place.
 * - The user's own drawing is never touched: only elements whose `customData.openui.owner` is
 *   this renderer are replaced.
 * - What the user does to the drawn UI is kept: moving the frame moves the whole UI, moved or
 *   restyled parts and deleted parts stay that way across redraws, and editing the text of a
 *   drawn field (double-click, Excalidraw's own text editor) writes the field's state.
 * - In "use" mode a click on a drawn control runs it (button actions, toggles, tabs, selects,
 *   sliders); a click on a drawn field opens a text box over it.
 */
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { fileIdOf } from "./core/draw.js";
import { OpenUIScene, type SceneOptions } from "./scene.js";
export interface ExcalidrawRendererOptions extends SceneOptions {
    /**
     * The element that contains <Excalidraw>. Optional: clicks are caught on the document and
     * matched to this canvas, so the renderer can be created inside the `excalidrawAPI` callback,
     * before the canvas is in the DOM. Pass it when several Excalidraw canvases share a page.
     */
    container?: HTMLElement | null;
    /** Clicks on drawn controls run them (default true). */
    interactive?: boolean;
    /** Keep the drawing in view while it streams (default true). */
    follow?: boolean;
    /** Fetch image srcs into Excalidraw files (default true). */
    loadImages?: boolean;
}
export interface OpenUIExcalidrawRenderer {
    /** Feed the whole answer so far; isStreaming false once it is complete. */
    update(text: string | null, isStreaming: boolean): void;
    /**
     * Apply an edit-mode reply to the drawn answer (lang-core mergeStatements). Feed the reply so
     * far while it streams, then once with isStreaming false. Untouched statements keep their
     * elements, ids and the user's edits.
     */
    applyPatch(patch: string, isStreaming?: boolean): void;
    /** The program now drawn, edits merged in. */
    readonly text: string | null;
    /** Turn clicking on drawn controls on or off (off: plain Excalidraw editing). */
    setInteractive(on: boolean): void;
    readonly interactive: boolean;
    /** The headless scene (runtime, click(), type(), hits). */
    readonly scene: OpenUIScene;
    /** This renderer's elements on the canvas now. */
    getElements(): readonly ExcalidrawElement[];
    /** The canvas as a .excalidraw file (JSON). `onlyOpenUI` leaves out the user's own drawing. */
    toExcalidrawFile(onlyOpenUI?: boolean): string;
    /** Remove the drawn UI (optional) and stop listening. */
    dispose(options?: {
        removeElements?: boolean;
    }): void;
}
export declare function renderOpenUIToExcalidraw(api: ExcalidrawImperativeAPI, options?: ExcalidrawRendererOptions): OpenUIExcalidrawRenderer;
export { fileIdOf };
