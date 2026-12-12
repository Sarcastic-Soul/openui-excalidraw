/**
 * The drawing context component drawers receive, and the layout.
 *
 * Layout is "width in, size out": a drawer gets a box (x, y and the width it may use), draws its
 * elements top-down and returns the size it used. Rows and alignment are done by drawing first
 * and moving what was drawn (SceneBuilder.shift), so every element is created exactly once.
 */
import type { ElementNode } from "@openuidev/lang-core";
import { parseStructuredRules } from "@openuidev/lang-core";
import type { StateField } from "@openuidev/lang-core";
import type { RendererView } from "@openuidev/lang-core/runtime";
import type { DraftElement, Mark, SceneBuilder, Style } from "./scene.js";
import { FONT, type LineMeasurer, type TextBlock } from "./text.js";
import type { Theme } from "./theme.js";
export interface Box {
    x: number;
    y: number;
    width: number;
}
export interface Size {
    width: number;
    height: number;
}
/** How one OpenUI component draws itself. This is the `component` value in the library. */
export interface ComponentDrawer<P = Record<string, any>> {
    draw(props: P, d: Draw, box: Box): Size;
    /** Natural width inside a row. Without it, the component shares the row's free space. */
    width?(props: P, d: Draw): number | undefined;
}
/** Typed helper for defining drawers. */
export declare const drawer: <P = Record<string, any>>(def: ComponentDrawer<P>) => ComponentDrawer<P>;
/** Something the user can click or type into, attached to one drawn element. */
export type Hit = HitBase & ({
    kind: "press";
    /** fx, fy: where the click landed inside the element, 0..1. */
    run(at: {
        fx: number;
        fy: number;
    }): void;
    /** Keep calling run while the pointer is dragged (sliders). */
    drag?: boolean;
} | {
    kind: "text";
    value: string;
    placeholder?: string;
    multiline?: boolean;
    inputType?: string;
    fontSize: number;
    fontFamily: number;
    set(value: string): void;
});
interface HitBase {
    elementId: string;
    key: string;
    component: string;
    statementId?: string;
}
/** An image the host should load and add to Excalidraw's files. */
export interface FileRequest {
    fileId: string;
    src: string;
}
export type ImageStatus = "loaded" | "pending" | "failed";
/** Shared by every Draw of one render pass. */
export interface Painter {
    builder: SceneBuilder;
    hits: Hit[];
    measure: LineMeasurer;
    theme: Theme;
    view: RendererView;
    /** Look up a component's drawer. */
    drawerOf(typeName: string): ComponentDrawer | undefined;
    /** Local UI state (open tab, open dropdown...), kept across renders by node key. */
    ui: Map<string, unknown>;
    /** Draw again soon (after a UI-state change). */
    redraw(): void;
    defaults: Parameters<RendererView["applyDefault"]>[0][];
    files: FileRequest[];
    imageStatus(src: string): ImageStatus;
    /** Report or clear a drawer failure (lang-core's render-error). */
    renderError(key: string, component: string, error: unknown | null): void;
    forms: Map<string, FormScope>;
}
/** Validation for the fields of one Form (react-lang's FormValidationContext). */
export interface FormScope {
    name: string;
    fields: Map<string, {
        rules: ReturnType<typeof parseStructuredRules>;
        getValue: () => unknown;
    }>;
}
export interface StackLayout {
    direction?: "row" | "column";
    gap?: number;
    align?: string;
    justify?: string;
    wrap?: boolean;
    /** Minimum width of a flexible item before a wrapping row breaks. */
    minItemWidth?: number;
}
export interface TextStyle {
    size?: number;
    font?: keyof typeof FONT;
    color?: string;
    align?: "left" | "center" | "right";
    /** Wrap to this width (default: the box width given to text()). */
    maxWidth?: number;
    /** Cut to one line with an ellipsis instead of wrapping. */
    oneLine?: boolean;
    opacity?: number;
}
/** Flattens nested arrays and drops what renders nothing. */
export declare function itemsOf(value: unknown): unknown[];
/** The drawing API for one node. */
export declare class Draw {
    readonly painter: Painter;
    /** Stable path of this node, used for element ids. */
    readonly key: string;
    readonly node: ElementNode | null;
    readonly formName: string | undefined;
    private childCount;
    constructor(painter: Painter, 
    /** Stable path of this node, used for element ids. */
    key: string, node: ElementNode | null, formName: string | undefined);
    get theme(): Theme;
    get view(): RendererView;
    get isStreaming(): boolean;
    get component(): string;
    private data;
    private id;
    rect(part: string, x: number, y: number, width: number, height: number, style?: Style): DraftElement;
    ellipse(part: string, x: number, y: number, width: number, height: number, style?: Style): DraftElement;
    diamond(part: string, x: number, y: number, width: number, height: number, style?: Style): DraftElement;
    line(part: string, x: number, y: number, points: [number, number][], style?: Style): DraftElement;
    private sketch;
    /** Wraps and measures without drawing. */
    measure(text: unknown, style?: TextStyle, maxWidth?: number): TextBlock;
    /**
     * Words are not cut in two: when the longest word is wider than the line, the text gets
     * smaller (down to 70% and at least 10 px). Only a word that still does not fit is broken.
     */
    private fitWords;
    /**
     * Draws text at x, y, wrapped to `width`. With align center/right the text is placed inside
     * [x, x + width]. Returns the size of the text.
     */
    text(part: string, x: number, y: number, width: number, text: unknown, style?: TextStyle): Size & {
        el: DraftElement | null;
    };
    /** A label inside a shape, bound to it the Excalidraw way (it follows the shape). */
    label(part: string, container: DraftElement, text: unknown, style?: TextStyle): DraftElement;
    private textOptions;
    /** A Heroicon drawn as lines in a size x size box. Unknown names draw a small circle. */
    icon(part: string, name: unknown, x: number, y: number, size: number, color?: string, category?: unknown): {
        width: number;
        height: number;
    };
    /**
     * An image element once the host has loaded `src`; until then (or when it cannot load) a
     * sketched placeholder with the alt text.
     */
    image(part: string, x: number, y: number, width: number, height: number, src: unknown, alt?: unknown): DraftElement;
    /** Groups the elements `fn` draws (one Excalidraw group: they select and move together). */
    group<T>(part: string, fn: () => T): T;
    /** Draws above everything else (dropdown lists, dialogs). */
    overlay<T>(fn: () => T): T;
    mark(): Mark;
    /** Moves what was drawn since `mark`, hit regions included (they follow their elements). */
    shift(mark: Mark, dx: number, dy: number): void;
    /** Draws any value: a component, a list (as a column), or a string/number as text. */
    child(value: unknown, box: Box, hint?: string): Size;
    /** Runs a drawer with an error boundary (lang-core's render-error). */
    run(drawer: ComponentDrawer, box: Box): Size;
    /**
     * A sketched note listing the answer's errors, so they show on the canvas and not only in
     * `onError`: unknown components (`[Unknown: Foo]`), render errors, unresolved references.
     */
    issues(errors: readonly {
        code?: string;
        component?: string;
        statementId?: string;
        message?: string;
    }[], box: Box): Size;
    private nextIndex;
    /** Natural width of a value inside a row, if its drawer has one. */
    naturalWidth(value: unknown): number | undefined;
    /** Lays values out as a flex column or row (Stack semantics). */
    stack(values: unknown, box: Box, layout?: StackLayout, hint?: string): Size;
    private column;
    private row;
    /** Clicking `el` runs `run`. */
    press(el: DraftElement, run: (at: {
        fx: number;
        fy: number;
    }) => void, opts?: {
        drag?: boolean;
    }): void;
    /** Clicking `el` opens a text editor over it; `set` receives what the user types. */
    editable(el: DraftElement, spec: {
        value: string;
        placeholder?: string;
        multiline?: boolean;
        inputType?: string;
        fontSize?: number;
        set(v: string): void;
    }): void;
    private hitBase;
    private markInteractive;
    /** Adds an Excalidraw hyperlink to an element (its native link badge opens it). */
    link(el: DraftElement, url: unknown): void;
    /** Local UI state of this node (open tab, open dropdown). Setting it redraws. */
    state<T>(name: string, initial: T): [T, (next: T) => void];
    /**
     * A form field or `$binding` (react-lang's useStateField). `componentType` is stored with a
     * form field's value; the standard components leave it out, as react-ui does.
     */
    field<T = unknown>(name: unknown, value: unknown, componentType?: string): StateField<T>;
    /** Persist a component default once streaming has finished (applied after the render). */
    applyDefault(request: {
        componentType?: string;
        name: string;
        existingValue: unknown;
        defaultValue: unknown;
    }): void;
    /** Fire an action the way react-lang's useTriggerAction does. */
    trigger(label: string, action?: unknown): void;
    /** Draw children inside a form scope. */
    inForm<T>(name: string, fn: (d: Draw) => T): T;
    /** Register a field's rules with its form (validated when a primary button submits). */
    registerField(name: string, rules: unknown, getValue: () => unknown): void;
    /** The validation error currently shown for a field. */
    fieldError(name: string): string | undefined;
    /** Re-check one field after the user changed it, if it shows an error. */
    revalidate(name: string, value: unknown, rules: unknown): void;
    /** Validate every field of the enclosing form; shows the errors. True when all pass. */
    validateForm(): boolean;
}
export declare const fileIdOf: (src: string) => string;
export {};
