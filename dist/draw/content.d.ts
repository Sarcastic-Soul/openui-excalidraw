/** Content components: text, markdown, callouts, images, code, tags, icons. */
import { type Draw } from "../core/draw.js";
export declare const TextContent: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Label: import("../index.js").ComponentDrawer<Record<string, any>>;
/** Draws markdown as Excalidraw text: headings, lists, quotes, code blocks, tables, rules. */
export declare function drawMarkdown(d: Draw, part: string, md: string, box: {
    x: number;
    y: number;
    width: number;
}): {
    width: number;
    height: number;
};
export declare const MarkDownRenderer: import("../index.js").ComponentDrawer<Record<string, any>>;
/** Callout: with a `$visible` binding it hides itself after 3 s, like the web library. */
export declare const Callout: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const TextCallout: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Image: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const ImageBlock: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const ImageGallery: import("../index.js").ComponentDrawer<Record<string, any>>;
/** A sunk code panel in Excalidraw's code font. */
export declare function codeBox(d: Draw, part: string, code: string, language: string, box: {
    x: number;
    y: number;
    width: number;
}): {
    width: number;
    height: number;
};
export declare const CodeBlock: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const InlineHeader: import("../index.js").ComponentDrawer<Record<string, any>>;
/** A pill with an optional icon. Returns its size. */
export declare function pill(d: Draw, part: string, x: number, y: number, text: string, opts: {
    size?: "sm" | "md" | "lg";
    variant?: string;
    icon?: string;
}): {
    width: number;
    height: number;
};
export declare const Tag: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const TagBlock: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Icon: import("../index.js").ComponentDrawer<Record<string, any>>;
