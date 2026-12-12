/**
 * Builds Excalidraw elements with stable ids.
 *
 * Every element id is derived from the OpenUI node it belongs to (its key) plus a part name, so
 * the same button, bar or label keeps its id across streaming chunks and state changes. Its
 * roughjs `seed` comes from the id too, so a redrawn element keeps the same hand-drawn wobble.
 * `finalize` reuses the previous object when nothing changed and bumps `version` when it did,
 * which is what Excalidraw expects for an in-place update.
 */
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
/** A mutable element while the scene is being built; frozen into an ExcalidrawElement after. */
export type DraftElement = Record<string, any> & {
    id: string;
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
    groupIds: string[];
    customData?: OpenUIElementData & Record<string, unknown>;
};
/** What this renderer stores in `customData.openui` on every element it owns. */
export interface OpenUIElementData {
    openui: {
        /** The renderer instance that owns the element. */
        owner: string;
        /** The OpenUI node key (path of statement ids / component names). */
        key: string;
        /** Component type name, e.g. "Button". */
        component: string;
        statementId?: string;
        /** Set when clicking or typing on the element does something. */
        interactive?: "press" | "text";
        /** On the text showing a field's value: the field name. */
        field?: string;
    };
}
export interface Style {
    strokeColor?: string;
    backgroundColor?: string;
    fillStyle?: "hachure" | "cross-hatch" | "solid" | "zigzag";
    strokeWidth?: number;
    strokeStyle?: "solid" | "dashed" | "dotted";
    roughness?: number;
    opacity?: number;
    /** Corner radius on (Excalidraw "round" edges) for rectangles; curved segments for lines. */
    rounded?: boolean;
}
export interface TextOptions {
    fontSize: number;
    fontFamily: number;
    color?: string;
    align?: "left" | "center" | "right";
    verticalAlign?: "top" | "middle" | "bottom";
    opacity?: number;
}
/** 32-bit FNV-1a: stable seeds and nonces from ids. */
export declare function hash(text: string): number;
export interface Mark {
    elements: number;
    overlay: number;
    hits: number;
}
/** Collects the elements of one render pass. */
export declare class SceneBuilder {
    readonly owner: string;
    readonly elements: DraftElement[];
    /** Elements drawn above everything else (open dropdowns, modals). */
    readonly overlay: DraftElement[];
    private layer;
    private groupStack;
    private used;
    frameId: string | null;
    constructor(owner: string);
    /** Run `fn` with new elements going to the overlay layer. */
    inOverlay<T>(fn: () => T): T;
    /** Run `fn` with every element it creates grouped (Excalidraw groupIds) under `groupId`. */
    inGroup<T>(groupId: string, fn: () => T): T;
    mark(hits: number): Mark;
    /** Move everything drawn since `mark` (used by the layout to align and justify). */
    shift(mark: Mark, dx: number, dy: number): void;
    /** Drop everything drawn since `mark` (a drawer threw). */
    rollback(mark: Mark): void;
    private uniqueId;
    private base;
    shape(id: string, type: "rectangle" | "ellipse" | "diamond", x: number, y: number, width: number, height: number, style: Style, data: OpenUIElementData["openui"]): DraftElement;
    /** A line through `points` (relative to x, y). Closed when the last point equals the first. */
    line(id: string, x: number, y: number, points: [number, number][], style: Style, data: OpenUIElementData["openui"]): DraftElement;
    /** A free text element; `block` comes from layoutText so the size matches Excalidraw's. */
    text(id: string, x: number, y: number, block: {
        text: string;
        width: number;
        height: number;
    }, opts: TextOptions, data: OpenUIElementData["openui"]): DraftElement;
    /** Text bound to a container shape (a button label): Excalidraw keeps it centered when edited. */
    boundText(id: string, container: DraftElement, block: {
        text: string;
        width: number;
        height: number;
    }, opts: TextOptions, data: OpenUIElementData["openui"]): DraftElement;
    image(id: string, x: number, y: number, width: number, height: number, fileId: string, data: OpenUIElementData["openui"]): DraftElement;
    frame(id: string, x: number, y: number, width: number, height: number, name: string): DraftElement;
}
export interface Overrides {
    dx: number;
    dy: number;
    deleted?: boolean;
    style?: Record<string, unknown>;
    text?: {
        text: string;
        originalText: string;
        width: number;
        height: number;
    };
}
/**
 * Turns drafts into final elements: applies the user's edits (`overrides`), then reuses the
 * previous object when the element did not change, else bumps its version.
 */
export declare function finalizeElements(drafts: DraftElement[], previous: ReadonlyMap<string, ExcalidrawElement>, overrides: ReadonlyMap<string, Overrides>, now: number): ExcalidrawElement[];
