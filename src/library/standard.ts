/**
 * The standard OpenUI library (react-ui's `openuiLibrary`: same 82 components, same prop
 * schemas, same system prompt) with Excalidraw drawers as its components.
 */
import { createLibrary, defineComponent, type Library } from "@openuidev/lang-core";
import type { ComponentDrawer } from "../core/draw.ts";
import * as charts from "../draw/charts.ts";
import * as content from "../draw/content.ts";
import * as data from "../draw/data.ts";
import * as forms from "../draw/forms.ts";
import * as layout from "../draw/layout.ts";
import { standardComponentSchemas } from "./standard-schemas.ts";
import { standardComponentGroups, standardPromptOptions, standardRoot } from "./standard-prompt.ts";

/** Every drawer by component name. */
export const standardDrawers: Record<string, ComponentDrawer> = Object.fromEntries(
  Object.entries({ ...layout, ...content, ...forms, ...charts, ...data }).filter(
    ([name, value]) => /^[A-Z]/.test(name) && !!value && typeof (value as ComponentDrawer).draw === "function",
  ),
) as Record<string, ComponentDrawer>;

/** The standard library, drawn on Excalidraw. */
export const openuiExcalidrawLibrary: Library<ComponentDrawer> = createLibrary<ComponentDrawer>({
  components: standardComponentSchemas.map(({ name, description, props }) => {
    const drawer = standardDrawers[name];
    if (!drawer) throw new Error(`[openui-excalidraw] no drawer for standard component ${name}`);
    return defineComponent({ name, description, props, component: drawer });
  }),
  componentGroups: standardComponentGroups,
  root: standardRoot,
});

/** Prompt options of the web library: `openuiExcalidrawLibrary.prompt(standardPromptOptions)`. */
export { standardPromptOptions };
