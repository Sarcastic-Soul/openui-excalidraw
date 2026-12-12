/**
 * OpenUIScene: one OpenUI message drawn as Excalidraw elements, with no Excalidraw dependency.
 *
 * It drives lang-core's renderer runtime (createRendererRuntime) the way the framework ports do:
 * render -> mount / commit -> render, a permanent subscription that draws again on every store
 * or query change, and a fresh draw of the evaluated tree each time. State, $bindings, forms,
 * actions, @functions, Query / Mutation and streaming all come from the runtime.
 */
import { mergeStatements, type ActionEvent, type Library, type OpenUIError, type ParseResult } from "@openuidev/lang-core";
import {
  createRendererRuntime,
  type RendererRuntime,
  type RendererTree,
  type RendererView,
  type ToolProviderInput,
} from "@openuidev/lang-core/runtime";
import { Draw, type ComponentDrawer, type FileRequest, type Hit, type ImageStatus, type Painter } from "./core/draw.ts";
import { SceneBuilder, type DraftElement } from "./core/scene.ts";
import { createLineMeasurer, type LineMeasurer } from "./core/text.ts";
import { defaultTheme, type Theme } from "./core/theme.ts";
import { openuiExcalidrawLibrary } from "./library/standard.ts";

export interface SceneOptions {
  /** Component library whose components are drawers. Default: the standard OpenUI library. */
  library?: Library<ComponentDrawer>;
  /** Width of the drawn UI in scene px (default 760). */
  width?: number;
  /** Top-left corner on the canvas (default 0, 0). */
  origin?: { x: number; y: number };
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
export function completeStatements(patch: string): string {
  let text = patch;
  const fence = /```[a-z-]*\n/i.exec(text);
  if (fence) {
    text = text.slice(fence.index + fence[0].length);
    const close = text.indexOf("```");
    if (close >= 0) return text.slice(0, close);
  }
  const starts = [...text.matchAll(/^\$?[A-Za-z_]\w*\s*=(?!=)/gm)].map((m) => m.index ?? 0);
  if (!starts.length) return "";
  const last = text.slice(starts[starts.length - 1]);
  // The last statement counts as done once its line has ended with every bracket and string closed.
  return last.endsWith("\n") && closed(last) ? text : text.slice(0, starts[starts.length - 1]);
}

/** Whether all brackets and strings in a statement are closed. */
function closed(statement: string): boolean {
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < statement.length; i++) {
    const c = statement[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
  }
  return !quote && depth === 0;
}

export interface DrawResult {
  /** Frame first, then the UI, then overlays (open dropdowns, dialogs). */
  elements: DraftElement[];
  hits: Hit[];
  files: FileRequest[];
  tree: RendererTree;
  view: RendererView;
}

let instances = 0;

export class OpenUIScene {
  readonly id: string;
  readonly runtime: RendererRuntime;
  readonly library: Library<ComponentDrawer>;
  origin: { x: number; y: number };
  width: number;
  /** Called after every draw (streaming chunk, state change, UI change). */
  onDraw: ((result: DrawResult) => void) | null = null;
  /** Called right before a draw (the Excalidraw binding reads the user's edits here). */
  beforeDraw: (() => void) | null = null;

  private response: string | null = null;
  /** The last complete program: what an edit is merged into. */
  private base: string | null = null;
  private errors: OpenUIError[] = [];
  private unresolved: string[] = [];
  private flushing = false;
  private streaming = false;
  private mounted = false;
  private disposed = false;
  private scheduled = false;
  private stop: () => void;
  private ui = new Map<string, unknown>();
  private failures = new Map<string, object>();
  private theme: Theme;
  private measure: LineMeasurer;
  private last: DrawResult | null = null;

  constructor(private options: SceneOptions = {}) {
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
        onError: (errors: OpenUIError[]) => {
          const changed = JSON.stringify(errors) !== JSON.stringify(this.errors);
          this.errors = errors;
          this.options.onError?.(errors);
          if (changed && !this.flushing) this.schedule();
        },
        onParseResult: (result: ParseResult | null) => {
          this.unresolved = result?.meta?.unresolved ?? [];
          this.options.onParseResult?.(result);
        },
      }),
    });
    this.stop = this.runtime.subscribe(() => this.schedule());
  }

  /** Feed the full text so far. Call with isStreaming false once the answer is complete. */
  update(text: string | null, isStreaming: boolean): DrawResult {
    this.response = text;
    this.streaming = isStreaming;
    if (!isStreaming) this.base = text;
    return this.flush();
  }

  /**
   * Apply an edit-mode reply (language.md section 7) to the last complete program, with
   * lang-core's mergeStatements. Call it with the reply so far while it streams, then once more
   * with isStreaming false. Statements the edit does not touch keep their elements and ids.
   */
  applyPatch(patch: string, isStreaming: boolean): DrawResult {
    const base = this.base ?? "";
    const part = isStreaming ? completeStatements(patch) : patch;
    const merged = part.trim() ? mergeStatements(base, part) : base;
    return this.update(merged, isStreaming);
  }

  /** The program being drawn (after any edits). */
  get text(): string | null {
    return this.response;
  }

  /** The errors the runtime reported for the current answer. */
  get issues(): readonly OpenUIError[] {
    return this.errors;
  }

  /** The last draw. */
  get result(): DrawResult | null {
    return this.last;
  }

  /** Draw again soon (coalesced). */
  schedule(): void {
    if (this.scheduled || this.disposed) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      if (!this.disposed && this.mounted) this.flush();
    });
  }

  /** Resolves once scheduled draws have run. */
  async settled(): Promise<void> {
    for (let i = 0; i < 5 && this.scheduled; i++) await new Promise((r) => setTimeout(r, 0));
  }

  /** Render with the runtime, then draw. */
  flush(): DrawResult {
    if (this.disposed && this.last) return this.last;
    this.flushing = true;
    try {
      return this.flushNow();
    } finally {
      this.flushing = false;
    }
  }

  private flushNow(): DrawResult {
    let out = this.runtime.render(this.response, this.streaming);
    if (!this.mounted) {
      this.mounted = true;
      this.runtime.mount();
    } else this.runtime.commit();
    out = this.runtime.render(this.response, this.streaming);
    this.beforeDraw?.();
    const result = this.draw(out.view, out.tree);
    this.last = result;
    // Defaults are effects in the web renderer: apply after the draw; they schedule a redraw.
    for (const request of result.defaults) out.view.applyDefault(request);
    this.onDraw?.(result);
    return result;
  }

  private draw(view: RendererView, tree: RendererTree): DrawResult & { defaults: Painter["defaults"] } {
    const builder = new SceneBuilder(this.id);
    const frameName = this.options.frameName ?? "OpenUI";
    const frameId = frameName === false ? null : `${this.id}:frame`;
    builder.frameId = frameId;
    const painter: Painter = {
      builder,
      hits: [],
      measure: this.measure,
      theme: this.theme,
      view,
      drawerOf: (name) => this.library.components[name]?.component as ComponentDrawer | undefined,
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
    const elements: DraftElement[] = [];
    if (frameId && (height || builder.overlay.length)) {
      const bottom = Math.max(
        this.origin.y + pad + height,
        ...builder.overlay.map((el) => el.y + el.height),
      );
      elements.push(builder.frame(frameId, this.origin.x, this.origin.y, this.width, bottom - this.origin.y + pad, frameName as string));
    }
    elements.push(...builder.elements, ...builder.overlay);
    return { elements, hits: painter.hits, files: painter.files, tree, view, defaults: painter.defaults };
  }

  private reportRenderError(key: string, component: string, error: unknown | null) {
    let owner = this.failures.get(key);
    if (error === null) {
      if (owner) {
        this.runtime.setRenderError(owner, null);
        this.failures.delete(key);
      }
      return;
    }
    if (!owner) this.failures.set(key, (owner = {}));
    this.runtime.setRenderError(owner, { component, error });
  }

  // ─── Interaction, for hosts and tests ───

  /** The topmost interactive element of this scene under a scene point. */
  hitAt(x: number, y: number, elements: readonly { id: string; x: number; y: number; width: number; height: number; isDeleted?: boolean }[]) {
    const hits = this.last?.hits ?? [];
    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i];
      if (el.isDeleted || x < el.x || y < el.y || x > el.x + el.width || y > el.y + el.height) continue;
      const hit = hits.find((h) => h.elementId === el.id);
      if (hit) return { hit, el, fx: el.width ? (x - el.x) / el.width : 0.5, fy: el.height ? (y - el.y) / el.height : 0.5 };
    }
    return null;
  }

  /**
   * Find a hit by statement id, element id or node key; failing that, the first one drawn
   * inside that statement (the Input inside `nameField = FormControl(...)`).
   */
  findHit(target: string, kind?: Hit["kind"]): Hit | undefined {
    const hits = (this.last?.hits ?? []).filter((h) => !kind || h.kind === kind);
    const exact = (h: Hit) => h.statementId === target || h.elementId === target || h.key === target || h.key.endsWith(`/${target}`);
    return hits.find(exact) ?? hits.find((h) => h.key.includes(`/${target}/`));
  }

  /** Click a drawn component (a Button by its statement id, a tab by its element id...). */
  click(target: string, at = { fx: 0.5, fy: 0.5 }): boolean {
    const hit = this.findHit(target, "press");
    if (hit?.kind !== "press") return false;
    hit.run(at);
    return true;
  }

  /** Type into a drawn field (Input, TextArea, DatePicker, table cell). */
  type(target: string, text: string): boolean {
    const hit = this.findHit(target, "text");
    if (hit?.kind !== "text") return false;
    hit.set(text);
    return true;
  }

  get view(): RendererView | null {
    return this.last?.view ?? null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.runtime.unmount();
  }
}
