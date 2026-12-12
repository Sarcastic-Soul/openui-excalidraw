/**
 * OpenUIScene: one OpenUI message drawn as Excalidraw elements, with no Excalidraw dependency.
 *
 * It drives lang-core's renderer runtime (createRendererRuntime) the way the framework ports do:
 * render -> mount / commit -> render, a permanent subscription that draws again on every store
 * or query change, and a fresh draw of the evaluated tree each time. State, $bindings, forms,
 * actions, @functions, Query / Mutation and streaming all come from the runtime.
 */
import { type ActionEvent, type Library, type OpenUIError, type ParseResult } from "@openuidev/lang-core";
import { type RendererRuntime, type RendererTree, type RendererView, type ToolProviderInput } from "@openuidev/lang-core/runtime";
import { type ComponentDrawer, type FileRequest, type Hit, type ImageStatus } from "./core/draw.js";
import { type DraftElement } from "./core/scene.js";
import { type LineMeasurer } from "./core/text.js";
import { type Theme } from "./core/theme.js";
export interface SceneOptions {
    /** Component library whose components are drawers. Default: the standard OpenUI library. */
    library?: Library<ComponentDrawer>;
    /** Width of the drawn UI in scene px (default 760). */
    width?: number;
    /** Top-left corner on the canvas (default 0, 0). */
    origin?: {
        x: number;
        y: number;
    };
    /** Frame title, or false for no frame (default "OpenUI"). */
    frameName?: string | false;
    theme?: Partial<Theme>;
    /** Prefix of every element id; one per message on the same canvas. */
    id?: string;
    initialState?: Record<string, unknown>;
    toolProvider?: ToolProviderInput;
    onAction?: (event: ActionEvent) => void;
    onStateUpdate?: (state: Record<string, unknown>) => void;
    onError?: (errors: OpenUIError[]) => void;
    onParseResult?: (result: ParseResult | null) => void;
    /** Text measurement (default: canvas with the Excalidraw fonts, or an estimate in Node). */
    measure?: LineMeasurer;
    /** Whether an image src is ready as an Excalidraw file (default: never, draws placeholders). */
    imageStatus?: (src: string) => ImageStatus;
    /**
     * Draw a note under the UI that lists the answer's errors (unknown components, render errors,
     * bad references) once streaming ends. Default true. They also go to `onError`.
     */
    showIssues?: boolean;
}
/**
 * The part of a streaming edit that is safe to merge: whole statements only. The statement
 * still being written is held back until its line ends with every bracket and string closed
 * (or the next statement starts, or the stream ends).
 */
export declare function completeStatements(patch: string): string;
export interface DrawResult {
    /** Frame first, then the UI, then overlays (open dropdowns, dialogs). */
    elements: DraftElement[];
    hits: Hit[];
    files: FileRequest[];
    tree: RendererTree;
    view: RendererView;
}
export declare class OpenUIScene {
    private options;
    readonly id: string;
    readonly runtime: RendererRuntime;
    readonly library: Library<ComponentDrawer>;
    origin: {
        x: number;
        y: number;
    };
    width: number;
    /** Called after every draw (streaming chunk, state change, UI change). */
    onDraw: ((result: DrawResult) => void) | null;
    /** Called right before a draw (the Excalidraw binding reads the user's edits here). */
    beforeDraw: (() => void) | null;
    private response;
    /** The last complete program: what an edit is merged into. */
    private base;
    private errors;
    private unresolved;
    private flushing;
    private streaming;
    private mounted;
    private disposed;
    private scheduled;
    private stop;
    private ui;
    private failures;
    private theme;
    private measure;
    private last;
    constructor(options?: SceneOptions);
    /** Feed the full text so far. Call with isStreaming false once the answer is complete. */
    update(text: string | null, isStreaming: boolean): DrawResult;
    /**
     * Apply an edit-mode reply (language.md section 7) to the last complete program, with
     * lang-core's mergeStatements. Call it with the reply so far while it streams, then once more
     * with isStreaming false. Statements the edit does not touch keep their elements and ids.
     */
    applyPatch(patch: string, isStreaming: boolean): DrawResult;
    /** The program being drawn (after any edits). */
    get text(): string | null;
    /** The errors the runtime reported for the current answer. */
    get issues(): readonly OpenUIError[];
    /** The last draw. */
    get result(): DrawResult | null;
    /** Draw again soon (coalesced). */
    schedule(): void;
    /** Resolves once scheduled draws have run. */
    settled(): Promise<void>;
    /** Render with the runtime, then draw. */
    flush(): DrawResult;
    private flushNow;
    private draw;
    private reportRenderError;
    /** The topmost interactive element of this scene under a scene point. */
    hitAt(x: number, y: number, elements: readonly {
        id: string;
        x: number;
        y: number;
        width: number;
        height: number;
        isDeleted?: boolean;
    }[]): {
        hit: Hit;
        el: {
            id: string;
            x: number;
            y: number;
            width: number;
            height: number;
            isDeleted?: boolean;
        };
        fx: number;
        fy: number;
    } | null;
    /**
     * Find a hit by statement id, element id or node key; failing that, the first one drawn
     * inside that statement (the Input inside `nameField = FormControl(...)`).
     */
    findHit(target: string, kind?: Hit["kind"]): Hit | undefined;
    /** Click a drawn component (a Button by its statement id, a tab by its element id...). */
    click(target: string, at?: {
        fx: number;
        fy: number;
    }): boolean;
    /** Type into a drawn field (Input, TextArea, DatePicker, table cell). */
    type(target: string, text: string): boolean;
    get view(): RendererView | null;
    dispose(): void;
}
