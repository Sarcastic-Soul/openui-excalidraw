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
import { lineHeightOf } from "./text.ts";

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
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** The fields compared to decide whether an element changed between two renders. */
const VOLATILE = new Set(["version", "versionNonce", "updated", "index", "seed"]);
function signature(el: Record<string, unknown>): string {
  return JSON.stringify(el, (k, v) => (VOLATILE.has(k) ? undefined : v));
}

export interface Mark {
  elements: number;
  overlay: number;
  hits: number;
}

/** Collects the elements of one render pass. */
export class SceneBuilder {
  readonly elements: DraftElement[] = [];
  /** Elements drawn above everything else (open dropdowns, modals). */
  readonly overlay: DraftElement[] = [];
  private layer: DraftElement[] = this.elements;
  private groupStack: string[] = [];
  private used = new Set<string>();
  frameId: string | null = null;

  constructor(readonly owner: string) {}

  /** Run `fn` with new elements going to the overlay layer. */
  inOverlay<T>(fn: () => T): T {
    const previous = this.layer;
    this.layer = this.overlay;
    try {
      return fn();
    } finally {
      this.layer = previous;
    }
  }

  /** Run `fn` with every element it creates grouped (Excalidraw groupIds) under `groupId`. */
  inGroup<T>(groupId: string, fn: () => T): T {
    this.groupStack.push(groupId);
    try {
      return fn();
    } finally {
      this.groupStack.pop();
    }
  }

  mark(hits: number): Mark {
    return { elements: this.elements.length, overlay: this.overlay.length, hits };
  }

  /** Move everything drawn since `mark` (used by the layout to align and justify). */
  shift(mark: Mark, dx: number, dy: number): void {
    if (!dx && !dy) return;
    for (const list of [
      this.elements.slice(mark.elements),
      this.overlay.slice(mark.overlay),
    ])
      for (const el of list) {
        el.x += dx;
        el.y += dy;
      }
  }

  /** Drop everything drawn since `mark` (a drawer threw). */
  rollback(mark: Mark): void {
    for (const el of this.elements.splice(mark.elements)) this.used.delete(el.id);
    for (const el of this.overlay.splice(mark.overlay)) this.used.delete(el.id);
  }

  private uniqueId(id: string): string {
    let unique = id;
    for (let n = 2; this.used.has(unique); n++) unique = `${id}~${n}`;
    this.used.add(unique);
    return unique;
  }

  private base(
    id: string,
    type: string,
    x: number,
    y: number,
    width: number,
    height: number,
    style: Style,
    data: OpenUIElementData["openui"],
  ): DraftElement {
    const el: DraftElement = {
      id: this.uniqueId(id),
      type,
      x: round(x),
      y: round(y),
      width: round(Math.max(0, width)),
      height: round(Math.max(0, height)),
      angle: 0,
      strokeColor: style.strokeColor ?? "#1e1e1e",
      backgroundColor: style.backgroundColor ?? "transparent",
      fillStyle: style.fillStyle ?? "solid",
      strokeWidth: style.strokeWidth ?? 1,
      strokeStyle: style.strokeStyle ?? "solid",
      roughness: style.roughness ?? 1,
      opacity: style.opacity ?? 100,
      groupIds: [...this.groupStack].reverse(),
      frameId: this.frameId,
      roundness: null,
      seed: 0,
      version: 1,
      versionNonce: 0,
      index: null,
      isDeleted: false,
      boundElements: null,
      updated: 1,
      link: null,
      locked: false,
      customData: { openui: data },
    };
    el.seed = (hash(el.id) % 2_000_000_000) + 1;
    this.layer.push(el);
    return el;
  }

  shape(
    id: string,
    type: "rectangle" | "ellipse" | "diamond",
    x: number,
    y: number,
    width: number,
    height: number,
    style: Style,
    data: OpenUIElementData["openui"],
  ): DraftElement {
    const el = this.base(id, type, x, y, width, height, style, data);
    if (style.rounded) el.roundness = { type: 3 };
    return el;
  }

  /** A line through `points` (relative to x, y). Closed when the last point equals the first. */
  line(
    id: string,
    x: number,
    y: number,
    points: [number, number][],
    style: Style,
    data: OpenUIElementData["openui"],
  ): DraftElement {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    // Excalidraw keeps the first point at 0,0
    const [ox, oy] = points[0] ?? [0, 0];
    const el = this.base(
      id,
      "line",
      x + ox,
      y + oy,
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
      style,
      data,
    );
    el.points = points.map(([px, py]) => [round(px - ox), round(py - oy)]);
    el.lastCommittedPoint = null;
    el.startBinding = null;
    el.endBinding = null;
    el.startArrowhead = null;
    el.endArrowhead = null;
    if (style.rounded) el.roundness = { type: 2 };
    return el;
  }

  /** A free text element; `block` comes from layoutText so the size matches Excalidraw's. */
  text(
    id: string,
    x: number,
    y: number,
    block: { text: string; width: number; height: number },
    opts: TextOptions,
    data: OpenUIElementData["openui"],
  ): DraftElement {
    const el = this.base(
      id,
      "text",
      x,
      y,
      block.width,
      block.height,
      { strokeColor: opts.color, opacity: opts.opacity },
      data,
    );
    Object.assign(el, {
      fontSize: opts.fontSize,
      fontFamily: opts.fontFamily,
      text: block.text,
      originalText: block.text,
      textAlign: opts.align ?? "left",
      verticalAlign: opts.verticalAlign ?? "top",
      containerId: null,
      autoResize: true,
      lineHeight: lineHeightOf(opts.fontFamily),
    });
    return el;
  }

  /** Text bound to a container shape (a button label): Excalidraw keeps it centered when edited. */
  boundText(
    id: string,
    container: DraftElement,
    block: { text: string; width: number; height: number },
    opts: TextOptions,
    data: OpenUIElementData["openui"],
  ): DraftElement {
    const align = opts.align ?? "center";
    const pad = 5;
    const x =
      align === "center"
        ? container.x + (container.width - block.width) / 2
        : align === "right"
          ? container.x + container.width - pad - block.width
          : container.x + pad;
    const el = this.text(
      id,
      x,
      container.y + (container.height - block.height) / 2,
      block,
      { ...opts, align, verticalAlign: "middle" },
      data,
    );
    el.containerId = container.id;
    container.boundElements = [...(container.boundElements ?? []), { type: "text", id: el.id }];
    return el;
  }

  image(
    id: string,
    x: number,
    y: number,
    width: number,
    height: number,
    fileId: string,
    data: OpenUIElementData["openui"],
  ): DraftElement {
    const el = this.base(id, "image", x, y, width, height, { strokeColor: "transparent" }, data);
    Object.assign(el, { fileId, status: "saved", scale: [1, 1], crop: null });
    return el;
  }

  frame(id: string, x: number, y: number, width: number, height: number, name: string): DraftElement {
    const saved = this.layer;
    const savedFrame = this.frameId;
    this.frameId = null;
    const el = this.base(
      id,
      "frame",
      x,
      y,
      width,
      height,
      { strokeColor: "#bbb", strokeWidth: 2, roughness: 0 },
      { owner: this.owner, key: "", component: "Frame" },
    );
    this.frameId = savedFrame;
    // A frame goes before its children in z-order: take it out of the layer, the caller places it.
    saved.splice(saved.indexOf(el), 1);
    el.name = name;
    return el;
  }
}

export interface Overrides {
  dx: number;
  dy: number;
  deleted?: boolean;
  style?: Record<string, unknown>;
  text?: { text: string; originalText: string; width: number; height: number };
}

/**
 * Turns drafts into final elements: applies the user's edits (`overrides`), then reuses the
 * previous object when the element did not change, else bumps its version.
 */
export function finalizeElements(
  drafts: DraftElement[],
  previous: ReadonlyMap<string, ExcalidrawElement>,
  overrides: ReadonlyMap<string, Overrides>,
  now: number,
): ExcalidrawElement[] {
  const out: ExcalidrawElement[] = [];
  for (const draft of drafts) {
    const edit = overrides.get(draft.id);
    if (edit) {
      if (edit.deleted) continue;
      draft.x = round(draft.x + edit.dx);
      draft.y = round(draft.y + edit.dy);
      if (edit.style) Object.assign(draft, edit.style);
      if (edit.text && draft.type === "text") Object.assign(draft, edit.text);
    }
    const prev = previous.get(draft.id) as Record<string, unknown> | undefined;
    if (prev && !prev.isDeleted) {
      // Excalidraw may have assigned an index or other keys: compare our keys only
      const comparable = Object.fromEntries(Object.keys(draft).map((k) => [k, prev[k]]));
      if (signature(comparable) === signature(draft)) {
        out.push(prev as unknown as ExcalidrawElement);
        continue;
      }
      draft.version = ((prev.version as number) ?? 0) + 1;
      draft.index = (prev.index as string | null) ?? null;
    }
    draft.versionNonce = hash(`${draft.id}:${draft.version}:${now}`);
    draft.updated = now;
    out.push(draft as unknown as ExcalidrawElement);
  }
  return out;
}
