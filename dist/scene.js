/**
 * OpenUIScene: one OpenUI message drawn as Excalidraw elements, with no Excalidraw dependency.
 *
 * It drives lang-core's renderer runtime (createRendererRuntime) the way the framework ports do:
 * render -> mount / commit -> render, a permanent subscription that draws again on every store
 * or query change, and a fresh draw of the evaluated tree each time. State, $bindings, forms,
 * actions, @functions, Query / Mutation and streaming all come from the runtime.
 */
import { mergeStatements } from "@openuidev/lang-core";
import { createRendererRuntime, } from "@openuidev/lang-core/runtime";
import { Draw } from "./core/draw.js";
import { SceneBuilder } from "./core/scene.js";
import { createLineMeasurer } from "./core/text.js";
import { defaultTheme } from "./core/theme.js";
import { openuiExcalidrawLibrary } from "./library/standard.js";
/**
 * The part of a streaming edit that is safe to merge: whole statements only. The statement
 * still being written is held back until its line ends with every bracket and string closed
 * (or the next statement starts, or the stream ends).
 */
export function completeStatements(patch) {
    let text = patch;
    const fence = /```[a-z-]*\n/i.exec(text);
    if (fence) {
        text = text.slice(fence.index + fence[0].length);
        const close = text.indexOf("```");
        if (close >= 0)
            return text.slice(0, close);
    }
    const starts = [...text.matchAll(/^\$?[A-Za-z_]\w*\s*=(?!=)/gm)].map((m) => m.index ?? 0);
    if (!starts.length)
        return "";
    const last = text.slice(starts[starts.length - 1]);
    // The last statement counts as done once its line has ended with every bracket and string closed.
    return last.endsWith("\n") && closed(last) ? text : text.slice(0, starts[starts.length - 1]);
}
/** Whether all brackets and strings in a statement are closed. */
function closed(statement) {
    let depth = 0;
    let quote = null;
    for (let i = 0; i < statement.length; i++) {
        const c = statement[i];
        if (quote) {
            if (c === "\\")
                i++;
            else if (c === quote)
                quote = null;
        }
        else if (c === '"' || c === "'" || c === "`")
            quote = c;
        else if (c === "(" || c === "[" || c === "{")
            depth++;
        else if (c === ")" || c === "]" || c === "}")
            depth--;
    }
    return !quote && depth === 0;
}
let instances = 0;
export class OpenUIScene {
    options;
    id;
    runtime;
    library;
    origin;
    width;
    /** Called after every draw (streaming chunk, state change, UI change). */
    onDraw = null;
    /** Called right before a draw (the Excalidraw binding reads the user's edits here). */
    beforeDraw = null;
    response = null;
    /** The last complete program: what an edit is merged into. */
    base = null;
    errors = [];
    unresolved = [];
    flushing = false;
    streaming = false;
    mounted = false;
    disposed = false;
    scheduled = false;
    stop;
    ui = new Map();
    failures = new Map();
    theme;
    measure;
    last = null;
    constructor(options = {}) {
        this.options = options;
        this.id = options.id ?? `oui${++instances}`;
        this.library = options.library ?? openuiExcalidrawLibrary;
        this.origin = { ...(options.origin ?? { x: 0, y: 0 }) };
        this.width = options.width ?? 760;
        this.theme = { ...defaultTheme, ...options.theme };
        this.measure = options.measure ?? createLineMeasurer();
        this.runtime = createRendererRuntime({
            library: this.library,
            initialState: () => this.options.initialState,
            toolProvider: () => this.options.toolProvider,
            callbacks: () => ({
                onAction: this.options.onAction,
                onStateUpdate: this.options.onStateUpdate,
                onError: (errors) => {
                    const changed = JSON.stringify(errors) !== JSON.stringify(this.errors);
                    this.errors = errors;
                    this.options.onError?.(errors);
                    if (changed && !this.flushing)
                        this.schedule();
                },
                onParseResult: (result) => {
                    this.unresolved = result?.meta?.unresolved ?? [];
                    this.options.onParseResult?.(result);
                },
            }),
        });
        this.stop = this.runtime.subscribe(() => this.schedule());
    }
    /** Feed the full text so far. Call with isStreaming false once the answer is complete. */
    update(text, isStreaming) {
        this.response = text;
        this.streaming = isStreaming;
        if (!isStreaming)
            this.base = text;
        return this.flush();
    }
    /**
     * Apply an edit-mode reply (language.md section 7) to the last complete program, with
     * lang-core's mergeStatements. Call it with the reply so far while it streams, then once more
     * with isStreaming false. Statements the edit does not touch keep their elements and ids.
     */
    applyPatch(patch, isStreaming) {
        const base = this.base ?? "";
        const part = isStreaming ? completeStatements(patch) : patch;
        const merged = part.trim() ? mergeStatements(base, part) : base;
        return this.update(merged, isStreaming);
    }
    /** The program being drawn (after any edits). */
    get text() {
        return this.response;
    }
    /** The errors the runtime reported for the current answer. */
    get issues() {
        return this.errors;
    }
    /** The last draw. */
    get result() {
        return this.last;
    }
    /** Draw again soon (coalesced). */
    schedule() {
        if (this.scheduled || this.disposed)
            return;
        this.scheduled = true;
        queueMicrotask(() => {
            this.scheduled = false;
            if (!this.disposed && this.mounted)
                this.flush();
        });
    }
    /** Resolves once scheduled draws have run. */
    async settled() {
        for (let i = 0; i < 5 && this.scheduled; i++)
            await new Promise((r) => setTimeout(r, 0));
    }
    /** Render with the runtime, then draw. */
    flush() {
        if (this.disposed && this.last)
            return this.last;
        this.flushing = true;
        try {
            return this.flushNow();
        }
        finally {
            this.flushing = false;
        }
    }
    flushNow() {
        let out = this.runtime.render(this.response, this.streaming);
        if (!this.mounted) {
            this.mounted = true;
            this.runtime.mount();
        }
        else
            this.runtime.commit();
        out = this.runtime.render(this.response, this.streaming);
        this.beforeDraw?.();
        const result = this.draw(out.view, out.tree);
        this.last = result;
        // Defaults are effects in the web renderer: apply after the draw; they schedule a redraw.
        for (const request of result.defaults)
            out.view.applyDefault(request);
        this.onDraw?.(result);
        return result;
    }
    draw(view, tree) {
        const builder = new SceneBuilder(this.id);
        const frameName = this.options.frameName ?? "OpenUI";
        const frameId = frameName === false ? null : `${this.id}:frame`;
        builder.frameId = frameId;
        const painter = {
            builder,
            hits: [],
            measure: this.measure,
            theme: this.theme,
            view,
            drawerOf: (name) => this.library.components[name]?.component,
            ui: this.ui,
            redraw: () => this.schedule(),
            defaults: [],
            files: [],
            imageStatus: (src) => this.options.imageStatus?.(src) ?? "failed",
            renderError: (key, component, error) => this.reportRenderError(key, component, error),
            forms: new Map(),
        };
        const pad = frameId ? 28 : 0;
        const root = new Draw(painter, "root", null, undefined);
        const size = root.child(tree.root, {
            x: this.origin.x + pad,
            y: this.origin.y + pad,
            width: this.width - pad * 2,
        });
        let height = size.height;
        const issues = [
            ...this.errors,
            ...this.unresolved.map((name) => ({ code: "unresolved", statementId: name, message: `${name} is used but never defined.` })),
        ];
        if (this.options.showIssues !== false && !view.isStreaming && issues.length) {
            const top = this.origin.y + pad + height + (height ? 16 : 0);
            height = top - this.origin.y - pad + root.issues(issues, { x: this.origin.x + pad, y: top, width: this.width - pad * 2 }).height;
        }
        const elements = [];
        if (frameId && (height || builder.overlay.length)) {
            const bottom = Math.max(this.origin.y + pad + height, ...builder.overlay.map((el) => el.y + el.height));
            elements.push(builder.frame(frameId, this.origin.x, this.origin.y, this.width, bottom - this.origin.y + pad, frameName));
        }
        elements.push(...builder.elements, ...builder.overlay);
        return { elements, hits: painter.hits, files: painter.files, tree, view, defaults: painter.defaults };
    }
    reportRenderError(key, component, error) {
        let owner = this.failures.get(key);
        if (error === null) {
            if (owner) {
                this.runtime.setRenderError(owner, null);
                this.failures.delete(key);
            }
            return;
        }
        if (!owner)
            this.failures.set(key, (owner = {}));
        this.runtime.setRenderError(owner, { component, error });
    }
    // ─── Interaction, for hosts and tests ───
    /** The topmost interactive element of this scene under a scene point. */
    hitAt(x, y, elements) {
        const hits = this.last?.hits ?? [];
        for (let i = elements.length - 1; i >= 0; i--) {
            const el = elements[i];
            if (el.isDeleted || x < el.x || y < el.y || x > el.x + el.width || y > el.y + el.height)
                continue;
            const hit = hits.find((h) => h.elementId === el.id);
            if (hit)
                return { hit, el, fx: el.width ? (x - el.x) / el.width : 0.5, fy: el.height ? (y - el.y) / el.height : 0.5 };
        }
        return null;
    }
    /**
     * Find a hit by statement id, element id or node key; failing that, the first one drawn
     * inside that statement (the Input inside `nameField = FormControl(...)`).
     */
    findHit(target, kind) {
        const hits = (this.last?.hits ?? []).filter((h) => !kind || h.kind === kind);
        const exact = (h) => h.statementId === target || h.elementId === target || h.key === target || h.key.endsWith(`/${target}`);
        return hits.find(exact) ?? hits.find((h) => h.key.includes(`/${target}/`));
    }
    /** Click a drawn component (a Button by its statement id, a tab by its element id...). */
    click(target, at = { fx: 0.5, fy: 0.5 }) {
        const hit = this.findHit(target, "press");
        if (hit?.kind !== "press")
            return false;
        hit.run(at);
        return true;
    }
    /** Type into a drawn field (Input, TextArea, DatePicker, table cell). */
    type(target, text) {
        const hit = this.findHit(target, "text");
        if (hit?.kind !== "text")
            return false;
        hit.set(text);
        return true;
    }
    get view() {
        return this.last?.view ?? null;
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.stop();
        this.runtime.unmount();
    }
}
