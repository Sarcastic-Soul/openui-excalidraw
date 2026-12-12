/** Tables, lists, metrics and the card-block components. */
import type { ElementNode } from "@openuidev/lang-core";
import { drawer, itemsOf, type Draw } from "../core/draw.ts";
import { toneOf } from "../core/theme.ts";
import { paged } from "./layout.ts";

type Node = ElementNode;
const isNode = (v: unknown): v is Node => !!v && typeof v === "object" && (v as Node).type === "element";
const nodes = (v: unknown) => itemsOf(v).filter(isNode);
const str = (v: unknown) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

interface Column {
  label: string;
  cells: unknown[];
  numeric: boolean;
}

/** Column widths: each column's natural width, scaled down to fit. */
function columnWidths(d: Draw, cols: Column[], width: number) {
  const size = d.theme.size.small;
  const style = { size, font: "sans" as const, oneLine: true };
  const cells = (c: Column) => c.cells.slice(0, 50).filter((cell) => !isNode(cell)).map(str);
  const natural = cols.map((c) =>
    Math.min(320, Math.max(d.measure(c.label, style).width, ...cells(c).map((t) => d.measure(t, style).width), ...(c.cells.some(isNode) ? [100] : [])) + 24),
  );
  // A column never gets narrower than its longest word, so words are not cut in two.
  const longestWord = (texts: string[]) => Math.max(0, ...texts.flatMap((t) => t.split(/\s+/)).map((w) => d.measure(w, style).width));
  const least = cols.map((c, i) => Math.min(natural[i], Math.min(160, longestWord([c.label, ...cells(c)])) + 24));
  const total = natural.reduce((a, b) => a + b, 0);
  if (total <= width) return natural.map((w) => w + (width - total) / natural.length);
  const floor = least.reduce((a, b) => a + b, 0);
  if (floor >= width) return least.map((w) => (w / floor) * width);
  const slack = total - floor;
  return natural.map((w, i) => least[i] + ((w - least[i]) / (slack || 1)) * (width - floor));
}

/** Draws a grid table. `cellPress` makes cells interactive (EditableTable). */
function grid(
  d: Draw,
  box: { x: number; y: number; width: number },
  cols: Column[],
  cellPress?: (row: number, col: number, el: import("../core/scene.ts").DraftElement) => void,
) {
  if (!cols.length) return { width: 0, height: 0 };
  const rows = Math.max(0, ...cols.map((c) => c.cells.length));
  const widths = columnWidths(d, cols, box.width);
  const size = d.theme.size.small;
  return d.group("table", () => {
    const frame = d.rect("frame", box.x, box.y, box.width, 0, { strokeColor: d.theme.rule });
    const head = d.rect("head", box.x, box.y, box.width, 0, { strokeColor: "transparent", backgroundColor: d.theme.sunk, fillStyle: "solid", roughness: 0 });
    let x = box.x;
    let headH = 0;
    cols.forEach((c, i) => {
      const t = d.text(`h${i}`, x + 12, box.y + 10, widths[i] - 24, c.label, { size, font: "sans", align: c.numeric ? "right" : "left" });
      headH = Math.max(headH, t.height);
      x += widths[i];
    });
    head.height = headH + 20;
    let y = box.y + head.height;
    d.line("hrule", box.x, y, [[0, 0], [box.width, 0]], { strokeColor: d.theme.rule });
    for (let r = 0; r < rows; r++) {
      let rowH = 0;
      x = box.x;
      cols.forEach((c, i) => {
        const cell = c.cells[r];
        const cellBox = { x: x + 12, y: y + 10, width: widths[i] - 24 };
        if (isNode(cell)) rowH = Math.max(rowH, d.child(cell, cellBox, `r${r}c${i}:`).height);
        else {
          const t = d.text(`c${r}.${i}`, cellBox.x, cellBox.y, cellBox.width, str(cell), {
            size,
            font: "sans",
            align: c.numeric ? "right" : "left",
          });
          rowH = Math.max(rowH, t.height || size * 1.35);
          if (cellPress) {
            const hit = d.rect(`hit${r}.${i}`, x + 2, y + 2, widths[i] - 4, 0, { strokeColor: "transparent", roughness: 0 });
            hit.height = Math.max(rowH, t.height || size * 1.35) + 16;
            cellPress(r, i, hit);
          }
        }
        x += widths[i];
      });
      y += rowH + 20;
      if (r < rows - 1) d.line(`rule${r}`, box.x, y, [[0, 0], [box.width, 0]], { strokeColor: d.theme.faint, roughness: 0 });
    }
    x = box.x;
    widths.slice(0, -1).forEach((w, i) => {
      x += w;
      d.line(`vrule${i}`, x, box.y, [[0, 0], [0, y - box.y]], { strokeColor: d.theme.faint, roughness: 0 });
    });
    frame.height = y - box.y;
    return { width: box.width, height: frame.height };
  });
}

export const Table = drawer({
  draw: (p, d, box) =>
    grid(
      d,
      box,
      nodes(p.columns).map((c) => ({
        label: str(c.props.label),
        cells: Array.isArray(c.props.data) ? c.props.data : itemsOf(c.props.data),
        numeric: c.props.type === "number",
      })),
    ),
});

export const Col = drawer({
  draw: (p, d, box) => grid(d, box, [{ label: str(p.label), cells: itemsOf(p.data), numeric: p.type === "number" }]),
});

type EditRow = { id: string; values: unknown[] };

/** EditableTable: click a cell to edit it, then "Save changes" submits like react-ui does. */
export const EditableTable = drawer({
  draw: (p, d, box) => {
    const name = String(p.name ?? "table");
    const columns = itemsOf(p.columns) as { type?: string; key?: string; header?: string; options?: { value: string; label: string }[] }[];
    const initial = (itemsOf(p.data) as EditRow[]).filter((r) => r && Array.isArray(r.values));
    const stored = d.view.getFieldValue(name, name) as EditRow[] | undefined;
    const [edits, setEdits] = d.state<Record<string, unknown>>("edits", {});
    const base = stored ?? initial;
    const rows = base.map((row, r) => ({ id: row.id, values: columns.map((_, c) => (`${r}:${c}` in edits ? edits[`${r}:${c}`] : row.values[c])) }));
    const changed = Object.keys(edits).length;
    const cols: Column[] = columns.map((c, i) => ({
      label: str(c.header ?? c.key ?? `Column ${i + 1}`),
      cells: rows.map((r) => {
        const v = r.values[i];
        return c.type === "select" ? c.options?.find((o) => o.value === v)?.label ?? str(v) : str(v);
      }),
      numeric: c.type === "number",
    }));
    const table = grid(d, box, cols, (r, c, el) => {
      const col = columns[c];
      const value = rows[r].values[c];
      if (col.type === "select" && col.options?.length) {
        const opts = col.options;
        d.press(el, () => {
          const at = opts.findIndex((o) => o.value === value);
          setEdits({ ...edits, [`${r}:${c}`]: opts[(at + 1) % opts.length].value });
        });
      } else
        d.editable(el, {
          value: str(value),
          inputType: col.type === "number" ? "number" : col.type === "date-single" ? "date" : col.type === "url" ? "url" : "text",
          fontSize: d.theme.size.small,
          set: (v) => setEdits({ ...edits, [`${r}:${c}`]: col.type === "number" && v !== "" ? Number(v) : v }),
        });
    });
    if (!changed) return table;
    const y = box.y + table.height + 12;
    const label = `Save changes (${changed})`;
    const w = d.measure(label, { size: 14 }).width + 28;
    const btn = d.rect("save", box.x + box.width - w, y, w, 34, {
      rounded: true,
      strokeColor: d.theme.accent.stroke,
      backgroundColor: d.theme.accent.fill,
      fillStyle: "solid",
      strokeWidth: 2,
    });
    d.label("save.t", btn, label, { size: 14 });
    d.press(btn, () => {
      d.view.setFieldValue(name, "EditableTable", name, rows);
      setEdits({});
      d.view.triggerAction("Save Changes", name);
    });
    return { width: box.width, height: table.height + 46 };
  },
});

// ─── Lists and small text blocks ───

const TEXT_SIZE = { xs: 12, sm: 14, md: 16, lg: 20 } as const;

function valueText(d: Draw, p: Record<string, any>, box: { x: number; y: number; width: number }, bold: boolean) {
  const size = (TEXT_SIZE[p.size as keyof typeof TEXT_SIZE] ?? 16) + (bold ? 4 : 0);
  const v = d.text("v", box.x, box.y, box.width, p.value, { size, font: p.variant === "number" ? "sans" : "hand" });
  const subColor = p.subtextVariant === "metric" ? d.theme.tones.success.stroke : d.theme.muted;
  const s = d.text("s", box.x, box.y + v.height + 2, box.width, p.subtext, { size: d.theme.size.small, color: subColor });
  return { width: Math.max(v.width, s.width), height: v.height + (s.height ? s.height + 2 : 0) };
}

export const Text = drawer({ draw: (p, d, box) => valueText(d, p, box, false) });
export const BoldText = drawer({ draw: (p, d, box) => valueText(d, p, box, true) });

export const EntityList = drawer({
  draw: (p, d, box) => {
    type Row = { left?: string; right?: string; rightVariant?: string };
    const size = p.size === "small" ? 14 : 16;
    let y = box.y;
    const row = (part: string, r: Row, color = d.theme.ink, heavy = false) => {
      const right = d.measure(str(r.right), { size, font: r.rightVariant === "number" ? "sans" : "hand", oneLine: true });
      const l = d.text(`${part}.l`, box.x, y, box.width - right.width - 16, str(r.left), { size: heavy ? size + 1 : size, color });
      d.text(`${part}.r`, box.x + box.width - right.width, y, right.width, str(r.right), {
        size,
        color,
        font: r.rightVariant === "number" ? "sans" : "hand",
        oneLine: true,
      });
      y += Math.max(l.height, right.height) + 10;
    };
    const header = p.header as Row | undefined;
    if (header) {
      row("head", header, d.theme.muted);
      d.line("hr", box.x, y - 5, [[0, 0], [box.width, 0]], { strokeColor: d.theme.rule });
      y += 4;
    }
    (itemsOf(p.rows) as Row[]).forEach((r, i) => {
      row(`row${i}`, r);
    });
    const footer = p.footer as Row | undefined;
    if (footer) {
      d.line("fr", box.x, y - 3, [[0, 0], [box.width, 0]], { strokeColor: d.theme.rule });
      y += 6;
      row("foot", footer, d.theme.ink, true);
    }
    return { width: box.width, height: Math.max(0, y - box.y - 10) };
  },
});

export const ListBlock = drawer({
  draw: (p, d, box) => {
    const items = nodes(p.items);
    const small = p.size === "small";
    let y = box.y;
    items.forEach((item, i) => {
      const ip = item.props;
      const lead = small ? 28 : 40;
      d.group(`item${i}`, () => {
        if (p.variant === "image" && ip.image) {
          const img = ip.image as { src?: string; alt?: string };
          d.image(`img${i}`, box.x, y, lead, lead, img.src, img.alt);
        } else {
          const dot = d.ellipse(`n${i}`, box.x, y + (small ? 0 : 4), lead - 8, lead - 8, { strokeColor: d.theme.rule });
          d.label(`n${i}.t`, dot, String(i + 1), { size: d.theme.size.small, color: d.theme.muted });
        }
        const actionLabel = str(ip.actionLabel);
        const actionW = actionLabel ? d.measure(actionLabel, { size: 14 }).width + 24 : 0;
        const textW = box.width - lead - 10 - (actionW ? actionW + 10 : 0);
        const t = d.text(`t${i}`, box.x + lead + 10, y + 2, textW, ip.title, { size: small ? 14 : 16 });
        const s = d.text(`s${i}`, box.x + lead + 10, y + 4 + t.height, textW, ip.subtitle, { size: 13, color: d.theme.muted });
        const h = Math.max(lead, t.height + s.height + 6);
        if (actionLabel) {
          const btn = d.rect(`a${i}`, box.x + box.width - actionW, y + (h - 30) / 2, actionW, 30, { rounded: true, strokeColor: d.theme.ink });
          d.label(`a${i}.t`, btn, actionLabel, { size: 14 });
          if (ip.action) d.press(btn, () => !d.isStreaming && d.trigger(str(ip.title), ip.action));
        } else if (ip.action && t.el) d.press(t.el, () => !d.isStreaming && d.trigger(str(ip.title), ip.action));
        y += h + 12;
      });
      if (i < items.length - 1) d.line(`sep${i}`, box.x, y - 6, [[0, 0], [box.width, 0]], { strokeColor: d.theme.faint, roughness: 0 });
    });
    return { width: box.width, height: Math.max(0, y - box.y - 12) };
  },
});

export const ListItem = drawer({
  draw: (p, d, box) => {
    const t = d.text("t", box.x, box.y, box.width, p.title);
    const s = d.text("s", box.x, box.y + t.height + 2, box.width, p.subtitle, { size: 13, color: d.theme.muted });
    return { width: box.width, height: t.height + (s.height ? s.height + 2 : 0) };
  },
});

const ICON_SIZES: Record<string, number> = { xs: 16, s: 20, sm: 20, m: 24, md: 24, l: 32, lg: 32, xl: 40 };

export const IconText = drawer({
  draw: (p, d, box) => {
    const iconSize = ICON_SIZES[p.iconSize as string] ?? 24;
    const tone = p.iconVariant === "inverted" || p.iconVariant === "filled" ? d.theme.accent : toneOf(d.theme, p.iconVariant);
    const name = isNode(p.icon) ? p.icon.props.name : p.icon;
    const vertical = p.layout === "vertical";
    const bubble = iconSize + 16;
    d.ellipse("bub", box.x, box.y, bubble, bubble, { strokeColor: tone.stroke, backgroundColor: tone.fill, fillStyle: "solid" });
    d.icon("icon", name, box.x + 8, box.y + 8, iconSize, tone.stroke);
    const tx = vertical ? box.x : box.x + bubble + 12;
    const ty = vertical ? box.y + bubble + 8 : box.y + 2;
    const tw = vertical ? box.width : box.width - bubble - 12;
    const t = d.text("t", tx, ty, tw, p.title, { size: p.bold ? 18 : 16 });
    const s = d.text("s", tx, ty + t.height + 2, tw, p.subtitle, { size: 13, color: d.theme.muted });
    const textH = t.height + (s.height ? s.height + 2 : 0);
    return { width: box.width, height: vertical ? bubble + 8 + textH : Math.max(bubble, textH + 2) };
  },
});

export const ImageText = drawer({
  draw: (p, d, box) => {
    const size = Math.min(Number(p.imageSize) || 48, 120);
    const vertical = p.layout === "vertical";
    d.image("img", box.x, box.y, size, size, p.src, p.alt);
    const tx = vertical ? box.x : box.x + size + 12;
    const ty = vertical ? box.y + size + 8 : box.y + 2;
    const tw = vertical ? box.width : box.width - size - 12;
    const t = d.text("t", tx, ty, tw, p.title, { size: p.bold ? 18 : 16 });
    const s = d.text("s", tx, ty + t.height + 2, tw, p.subtitle, { size: 13, color: d.theme.muted });
    const textH = t.height + (s.height ? s.height + 2 : 0);
    return { width: box.width, height: vertical ? size + 8 + textH : Math.max(size, textH) };
  },
});

export const ImageTextLarge = drawer({
  draw: (p, d, box) => {
    const h = Math.round(Math.min(box.width * 0.56, 220));
    d.image("img", box.x, box.y, box.width, h, p.src, p.alt);
    const t = d.text("t", box.x, box.y + h + 10, box.width, p.title, { size: p.bold ? 20 : 18 });
    const s = d.text("s", box.x, box.y + h + 12 + t.height, box.width, p.subtitle, { size: 13, color: d.theme.muted });
    return { width: box.width, height: h + 12 + t.height + s.height };
  },
});

function trend(d: Draw, t: unknown, x: number, y: number) {
  const tr = t as { direction?: string; value?: number } | undefined;
  if (!tr || tr.value == null) return 0;
  const up = tr.direction !== "down";
  const tone = up ? d.theme.tones.success : d.theme.tones.danger;
  d.icon("trend", up ? "arrow-trending-up" : "arrow-trending-down", x, y + 2, 18, tone.stroke);
  return 22 + d.text("trend.t", x + 22, y + 1, 80, `${tr.value}%`, { size: 14, color: tone.stroke, oneLine: true }).width;
}

export const MetricIndicatorInline = drawer({
  draw: (p, d, box) => {
    // The trend sits beside the value when both fit, else under it (a value is never split).
    const hasTrend = (p.trend as { value?: unknown } | undefined)?.value != null;
    const beside = !hasTrend || d.measure(p.value, { size: 24, oneLine: true }).width + 100 <= box.width;
    const v = d.text("v", box.x, box.y, beside && hasTrend ? box.width - 100 : box.width, p.value, { size: 24 });
    let y = box.y + v.height;
    if (beside) trend(d, p.trend, box.x + v.width + 10, box.y + 6);
    else {
      trend(d, p.trend, box.x, y);
      y += 22;
    }
    const s = d.text("s", box.x, y + 2, box.width, p.subtext, { size: 13, color: d.theme.muted });
    return { width: box.width, height: y - box.y + (s.height ? s.height + 2 : 0) };
  },
});

export const MetricIndicatorWithStrikethrough = drawer({
  draw: (p, d, box) => {
    const v = d.text("v", box.x, box.y, box.width, p.value, { size: 24 });
    // The old value and the trend go beside the value when they fit, else on the next line
    const prevWidth = p.previousValue ? d.measure(p.previousValue, { size: 16, oneLine: true }).width + 10 : 0;
    const trendWidth = p.trend ? 70 : 0;
    const beside = v.width + 10 + prevWidth + trendWidth <= box.width;
    let x = beside ? box.x + v.width + 10 : box.x;
    const y = beside ? box.y + 6 : box.y + v.height + 2;
    let extra = 0;
    if (p.previousValue) {
      const prev = d.text("prev", x, y, Math.min(120, box.width), p.previousValue, { size: 16, color: d.theme.muted, oneLine: true });
      d.line("strike", x - 2, y + prev.height / 2, [[0, 0], [prev.width + 4, 0]], { strokeColor: d.theme.muted });
      x += prev.width + 10;
      extra = prev.height;
    }
    if (p.trend) extra = Math.max(extra, 20);
    trend(d, p.trend, x, y);
    const top = box.y + v.height + (beside || !extra ? 0 : extra + 2);
    const s = d.text("s", box.x, top + 2, box.width, p.subtext, { size: 13, color: d.theme.muted });
    return { width: box.width, height: top - box.y + (s.height ? s.height + 2 : 0) };
  },
});

// ─── Card blocks: a grid (or carousel) of small cards, clickable when the block has an action ───

/** react-ui's withItemContext: the clicked item's details go to the action. */
function withItemContext(action: unknown, context: Record<string, unknown>) {
  const clean = Object.fromEntries(Object.entries(context).filter(([, v]) => v !== undefined));
  const plan = action as { steps?: { type: string; context?: unknown }[] } | undefined;
  if (!plan) return { type: "continue_conversation", params: clean };
  if (!Array.isArray(plan.steps)) return action;
  const suffix = `Selected item: ${JSON.stringify(clean)}`;
  return {
    ...plan,
    steps: plan.steps.map((s) =>
      s.type !== "continue_conversation"
        ? s
        : { ...s, context: s.context == null ? suffix : `${typeof s.context === "string" ? s.context : JSON.stringify(s.context)}\n${suffix}` },
    ),
  };
}

const prop = (n: unknown, key: string) => (isNode(n) ? (n.props[key] as unknown) : undefined);

function cardBlock(
  d: Draw,
  p: Record<string, any>,
  box: { x: number; y: number; width: number },
  drawItem: (item: Node, d: Draw, box: { x: number; y: number; width: number }) => number,
  context: (item: Node, i: number) => { label: string; context: Record<string, unknown> },
) {
  const items = nodes(p.items);
  const gap = typeof p.gap === "number" ? p.gap : 12;
  const card = (item: Node, i: number, b: { x: number; y: number; width: number }) =>
    d.group(`card${i}`, () => {
      const bg = d.rect(`card${i}`, b.x, b.y, b.width, 0, { rounded: true, strokeColor: d.theme.ink });
      const h = drawItem(item, d, { x: b.x + 14, y: b.y + 14, width: b.width - 28 });
      bg.height = h + 28;
      if (p.action) {
        const { label, context: ctx } = context(item, i);
        d.press(bg, () => !d.isStreaming && d.trigger(label, withItemContext(p.action, ctx)));
      }
      return { width: b.width, height: bg.height };
    });
  const children = items.map((item, i) => ({ item, i }));
  const drawChild = (b: { x: number; y: number; width: number }, c: { item: Node; i: number }) => card(c.item, c.i, b);
  if (p.layout === "carousel") return paged(d, box, children, 240, gap, (c, b) => drawChild(b, c));
  const cols = Math.max(1, Math.min(items.length, Math.floor((box.width + gap) / (200 + gap))));
  const w = (box.width - gap * (cols - 1)) / cols;
  let y = box.y;
  let rowH = 0;
  children.forEach((c, k) => {
    if (k % cols === 0 && k) {
      y += rowH + gap;
      rowH = 0;
    }
    rowH = Math.max(rowH, drawChild({ x: box.x + (k % cols) * (w + gap), y, width: w }, c).height);
  });
  return { width: box.width, height: items.length ? y + rowH - box.y : 0 };
}

const drawSlot = (d: Draw, v: unknown, box: { x: number; y: number; width: number }) => d.child(v, box).height;

export const SnippetCardBlock = drawer({
  draw: (p, d, box) =>
    cardBlock(
      d,
      p,
      box,
      (item, dd, b) => {
        const rhsW = item.props.rhs ? Math.min(120, b.width * 0.4) : 0;
        const lh = drawSlot(dd, item.props.lhs, { ...b, width: b.width - rhsW - (rhsW ? 8 : 0) });
        const m = dd.mark();
        const rh = item.props.rhs ? dd.child(item.props.rhs, { x: b.x + b.width - rhsW, y: b.y, width: rhsW }) : { width: 0, height: 0 };
        dd.shift(m, rhsW - rh.width, 0);
        return Math.max(lh, rh.height);
      },
      (item, i) => ({
        label: str(prop(item.props.lhs, "title") ?? item.props.id ?? `Snippet card ${i + 1}`),
        context: {
          itemIndex: i,
          itemId: item.props.id,
          itemTitle: prop(item.props.lhs, "title"),
          itemSubtitle: prop(item.props.lhs, "subtitle"),
          itemValue: prop(item.props.rhs, "value"),
        },
      }),
    ),
});

export const OverviewCardBlock = drawer({
  draw: (p, d, box) =>
    cardBlock(
      d,
      p,
      box,
      (item, dd, b) => {
        const top = drawSlot(dd, item.props.top, b);
        const bottom = item.props.bottom ? drawSlot(dd, item.props.bottom, { ...b, y: b.y + top + 12 }) : 0;
        return top + (bottom ? bottom + 12 : 0);
      },
      (item, i) => ({
        label: str(prop(item.props.top, "title") ?? prop(item.props.top, "value") ?? item.props.id ?? `Overview card ${i + 1}`),
        context: { itemIndex: i, itemId: item.props.id, itemTitle: prop(item.props.top, "title") ?? prop(item.props.top, "value"), itemValue: prop(item.props.bottom, "value") },
      }),
    ),
});

export const ContextCardBlock = drawer({
  draw: (p, d, box) =>
    cardBlock(
      d,
      p,
      box,
      (item, dd, b) => {
        let y = b.y;
        if (item.props.bgImageSrc) {
          dd.image(`bg${item.props.id ?? ""}`, b.x, y, b.width, 90, item.props.bgImageSrc, item.props.bgImageAlt);
          y += 100;
        }
        y += isNode(item.props.title) ? dd.child(item.props.title, { ...b, y }).height : dd.text(`t`, b.x, y, b.width, item.props.title, { size: 17 }).height;
        // body is markdown; the canvas shows it as plain text
        const plain = typeof item.props.body === "string" ? item.props.body.replace(/(\*\*|__|`)(.+?)\1/g, "$2").replace(/(^|\s)[*_](\S.*?\S|\S)[*_](?=\s|$|[.,!?])/g, "$1$2") : item.props.body;
        const body = dd.text("b", b.x, y + 6, b.width, plain, { size: 14, color: dd.theme.muted });
        return y - b.y + (body.height ? body.height + 6 : 0);
      },
      (item, i) => ({
        label: str(isNode(item.props.title) ? prop(item.props.title, "text") : item.props.title) || `Context card ${i + 1}`,
        context: { itemIndex: i, itemId: item.props.id, itemTitle: isNode(item.props.title) ? prop(item.props.title, "text") : item.props.title, itemBody: item.props.body },
      }),
    ),
});

export const CompositeCardBlock = drawer({
  draw: (p, d, box) =>
    cardBlock(
      d,
      p,
      box,
      (item, dd, b) => {
        let y = b.y;
        if (item.props.header) y += drawSlot(dd, item.props.header, b) + 10;
        for (const part of itemsOf(item.props.body)) y += drawSlot(dd, part, { ...b, y }) + 10;
        const footer = item.props.footer as { price?: unknown; button?: unknown } | undefined;
        if (footer?.price || footer?.button) {
          if (b.width >= 320 || !footer.price || !footer.button) {
            // Price on the left, button on the right
            const m = dd.mark();
            const btn = footer.button ? dd.child(footer.button, { x: b.x, y, width: b.width / 2 }) : { width: 0, height: 0 };
            dd.shift(m, b.width - btn.width, 0);
            const price = footer.price ? drawSlot(dd, footer.price, { x: b.x, y, width: b.width - btn.width - 8 }) : 0;
            y += Math.max(btn.height, price) + 10;
          } else {
            // Narrow card: price, then the button under it
            y += drawSlot(dd, footer.price, b.width ? { ...b, y } : b) + 8;
            y += dd.child(footer.button, { x: b.x, y, width: b.width }).height + 10;
          }
        }
        return y - b.y - 10;
      },
      (item, i) => {
        const header = item.props.header;
        const footer = item.props.footer as { price?: Node; button?: Node } | undefined;
        const body = itemsOf(item.props.body);
        return {
          label: str(prop(header, "title") ?? prop(header, "alt") ?? item.props.id ?? `Composite card ${i + 1}`),
          context: {
            itemIndex: i,
            itemId: item.props.id,
            itemHeaderTitle: prop(header, "title"),
            itemHeaderSubtitle: prop(header, "subtitle"),
            itemHeaderAlt: prop(header, "alt"),
            itemBodyCount: body.length,
            itemFooterPrice: prop(footer?.price, "value"),
            itemFooterButtonLabel: prop(footer?.button, "label"),
          },
        };
      },
    ),
});

export const VisualCardBlock = drawer({
  draw: (p, d, box) =>
    cardBlock(
      d,
      p,
      box,
      (item, dd, b) => {
        const h = 120;
        dd.image("bg", b.x, b.y, b.width, h, item.props.bgImageSrc, item.props.bgImageAlt);
        let y = b.y + h + 10;
        if (item.props.tag) y += drawSlot(dd, item.props.tag, { ...b, y }) + 8;
        y += drawSlot(dd, item.props.body, { ...b, y });
        return y - b.y;
      },
      (item, i) => ({
        label: str(prop(item.props.body, "value") ?? item.props.id ?? `Visual card ${i + 1}`),
        context: { itemIndex: i, itemId: item.props.id, itemTitle: prop(item.props.body, "value") },
      }),
    ),
});

/** Card items drawn on their own (outside a block). */
const itemCard = (inner: (p: Record<string, any>, d: Draw, b: { x: number; y: number; width: number }) => number) =>
  drawer({
    draw: (p, d, box) =>
      d.group("card", () => {
        const bg = d.rect("bg", box.x, box.y, box.width, 0, { rounded: true });
        bg.height = inner(p, d, { x: box.x + 14, y: box.y + 14, width: box.width - 28 }) + 28;
        return { width: box.width, height: bg.height };
      }),
  });

export const SnippetCardItem = itemCard((p, d, b) => drawSlot(d, p.lhs, b));
export const OverviewCardItem = itemCard((p, d, b) => drawSlot(d, p.top, b));
export const ContextCardItem = itemCard((p, d, b) => (isNode(p.title) ? drawSlot(d, p.title, b) : d.text("t", b.x, b.y, b.width, p.title).height));
export const CompositeCardItem = itemCard((p, d, b) => drawSlot(d, p.header, b));
export const VisualCardItem = itemCard((p, d, b) => drawSlot(d, p.body, b));
