/**
 * The standard OpenUI library (react-ui's `openuiLibrary`: same 82 components, same prop
 * schemas, same system prompt) with Excalidraw drawers as its components.
 */
import { createLibrary, defineComponent } from "@openuidev/lang-core";
import * as charts from "../draw/charts.js";
import * as content from "../draw/content.js";
import * as data from "../draw/data.js";
import * as forms from "../draw/forms.js";
import * as layout from "../draw/layout.js";
import { standardComponentSchemas } from "./standard-schemas.js";
import { standardComponentGroups, standardPromptOptions, standardRoot } from "./standard-prompt.js";
/** Every drawer by component name. */
export const standardDrawers = Object.fromEntries(Object.entries({ ...layout, ...content, ...forms, ...charts, ...data }).filter(([name, value]) => /^[A-Z]/.test(name) && !!value && typeof value.draw === "function"));
/** The standard library, drawn on Excalidraw. */
export const openuiExcalidrawLibrary = createLibrary({
    components: standardComponentSchemas.map(({ name, description, props }) => {
        const drawer = standardDrawers[name];
        if (!drawer)
            throw new Error(`[openui-excalidraw] no drawer for standard component ${name}`);
        return defineComponent({ name, description, props, component: drawer });
    }),
    componentGroups: standardComponentGroups,
    root: standardRoot,
});
/** Prompt options of the web library: `openuiExcalidrawLibrary.prompt(standardPromptOptions)`. */
export { standardPromptOptions };
