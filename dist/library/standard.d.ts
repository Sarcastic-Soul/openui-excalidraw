/**
 * The standard OpenUI library (react-ui's `openuiLibrary`: same 82 components, same prop
 * schemas, same system prompt) with Excalidraw drawers as its components.
 */
import { type Library } from "@openuidev/lang-core";
import type { ComponentDrawer } from "../core/draw.js";
import { standardPromptOptions } from "./standard-prompt.js";
/** Every drawer by component name. */
export declare const standardDrawers: Record<string, ComponentDrawer>;
/** The standard library, drawn on Excalidraw. */
export declare const openuiExcalidrawLibrary: Library<ComponentDrawer>;
/** Prompt options of the web library: `openuiExcalidrawLibrary.prompt(standardPromptOptions)`. */
export { standardPromptOptions };
