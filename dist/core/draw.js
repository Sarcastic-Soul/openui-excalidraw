import { parseStructuredRules, resolveStateField, validate } from "@openuidev/lang-core";
import { iconPolylines, resolveIcon } from "./icons.js";
import { hash } from "./scene.js";
import { FONT, layoutText, truncate } from "./text.js";
/** Typed helper for defining drawers. */
export const drawer = (def) => def;
const EMPTY = { width: 0, height: 0 };
/** The narrowest a stretching item in a row gets before the row wraps. */
const MIN_COLUMN = 120;
const isNode = (v) => !!v && typeof v === "object" && v.type === "element";
/** Flattens nested arrays and drops what renders nothing. */
export function itemsOf(value) {
    if (value == null || value === false || value === "")
        return [];
    if (Array.isArray(value))
        return value.flatMap(itemsOf);
    return [value];
}
/** The drawing API for one node. */
export class Draw {
    painter;
    key;
    node;
    formName;
    childCount = new Map();
    constructor(painter, 
    /** Stable path of this node, used for element ids. */
    key, node, formName) {
        this.painter = painter;
        this.key = key;
        this.node = node;
        this.formName = formName;
    }
    get theme() {
        return this.painter.theme;
    }
    get view() {
        return this.painter.view;
    }
    get isStreaming() {
        return this.painter.view.isStreaming;
    }
    get component() {
        return this.node?.typeName ?? "Text";
    }
    data() {
        return {
            owner: this.painter.builder.owner,
            key: this.key,
            component: this.component,
            ...(this.node?.statementId ? { statementId: this.node.statementId } : {}),
        };
    }
    id(part) {
        return `${this.painter.builder.owner}:${this.key}|${part}`;
    }
    // ─── Shapes ───
    rect(part, x, y, width, height, style = {}) {
        return this.painter.builder.shape(this.id(part), "rectangle", x, y, width, height, this.sketch(style), this.data());
    }
    ellipse(part, x, y, width, height, style = {}) {
        return this.painter.builder.shape(this.id(part), "ellipse", x, y, width, height, this.sketch(style), this.data());
    }
    diamond(part, x, y, width, height, style = {}) {
        return this.painter.builder.shape(this.id(part), "diamond", x, y, width, height, this.sketch(style), this.data());
    }
    line(part, x, y, points, style = {}) {
        return this.painter.builder.line(this.id(part), x, y, points, this.sketch(style), this.data());
    }
    sketch(style) {
        return { roughness: this.theme.sketch.roughness, ...style };
    }
    // ─── Text ───
    /** Wraps and measures without drawing. */
    measure(text, style = {}, maxWidth = Infinity) {
        const size = style.size ?? this.theme.size.body;
        const family = FONT[style.font ?? "hand"];
        const raw = String(text ?? "");
        if (style.oneLine) {
            const line = truncate(this.painter.measure, raw, size, family, style.maxWidth ?? maxWidth);
            return layoutText(this.painter.measure, line, size, family);
        }
        return layoutText(this.painter.measure, raw, size, family, style.maxWidth ?? maxWidth);
    }
    /**
     * Words are not cut in two: when the longest word is wider than the line, the text gets
     * smaller (down to 70% and at least 10 px). Only a word that still does not fit is broken.
     */
    fitWords(raw, style, maxWidth) {
        if (style.oneLine)
            return style;
        const size = style.size ?? this.theme.size.body;
        const family = FONT[style.font ?? "hand"];
        const longest = Math.max(...raw.split(/\s+/).map((w) => this.painter.measure(w, size, family)));
        if (longest <= maxWidth)
            return style;
        const fitted = Math.max(10, Math.round(size * 0.7), Math.floor((size * maxWidth) / longest));
        return fitted < size ? { ...style, size: fitted } : style;
    }
    /**
     * Draws text at x, y, wrapped to `width`. With align center/right the text is placed inside
     * [x, x + width]. Returns the size of the text.
     */
    text(part, x, y, width, text, style = {}) {
        const raw = String(text ?? "");
        if (!raw)
            return { width: 0, height: 0, el: null };
        style = this.fitWords(raw, style, Math.max(10, style.maxWidth ?? width));
        const block = this.measure(raw, style, Math.max(10, width));
        const align = style.align ?? "left";
        const left = align === "center" ? x + (width - block.width) / 2 : align === "right" ? x + width - block.width : x;
        const el = this.painter.builder.text(this.id(part), left, y, block, this.textOptions(style), this.data());
        return { width: block.width, height: block.height, el };
    }
    /** A label inside a shape, bound to it the Excalidraw way (it follows the shape). */
    label(part, container, text, style = {}) {
        const block = this.measure(text, { ...style, oneLine: style.oneLine ?? true }, Math.max(10, container.width - 10));
        return this.painter.builder.boundText(this.id(part), container, block, this.textOptions(style), this.data());
    }
    textOptions(style) {
        return {
            fontSize: style.size ?? this.theme.size.body,
            fontFamily: FONT[style.font ?? "hand"],
            color: style.color ?? this.theme.ink,
            align: style.align,
            opacity: style.opacity,
        };
    }
    // ─── Icons and images ───
    /** A Heroicon drawn as lines in a size x size box. Unknown names draw a small circle. */
    icon(part, name, x, y, size, color = this.theme.ink, category) {
        const resolved = resolveIcon(name, category);
        const lines = resolved ? iconPolylines(resolved) : [];
        const scale = size / 24;
        this.group(part, () => {
            if (!lines.length) {
                this.ellipse(`${part}.dot`, x + size * 0.2, y + size * 0.2, size * 0.6, size * 0.6, { strokeColor: color, roughness: 0 });
                return;
            }
            lines.forEach((poly, i) => this.line(`${part}.${i}`, x, y, poly.map(([px, py]) => [px * scale, py * scale]), { strokeColor: color, strokeWidth: size >= 28 ? 2 : 1, roughness: 0 }));
        });
        return { width: size, height: size };
    }
    /**
     * An image element once the host has loaded `src`; until then (or when it cannot load) a
     * sketched placeholder with the alt text.
     */
    image(part, x, y, width, height, src, alt) {
        const url = typeof src === "string" ? src.trim() : "";
        const status = url ? this.painter.imageStatus(url) : "failed";
        if (status === "loaded") {
            const fileId = fileIdOf(url);
            return this.painter.builder.image(this.id(part), x, y, width, height, fileId, this.data());
        }
        if (url && status === "pending")
            this.painter.files.push({ fileId: fileIdOf(url), src: url });
        const { faint, muted } = this.theme;
        const frame = this.rect(part, x, y, width, height, {
            strokeColor: faint,
            backgroundColor: this.theme.sunk,
            fillStyle: "solid",
        });
        // Mountain and sun, the universal "picture" sketch
        const s = Math.min(width, height);
        if (s > 40) {
            const cx = x + width / 2;
            const cy = y + height / 2;
            const r = s * 0.22;
            this.line(`${part}.m`, cx - r * 1.6, cy + r, [[0, 0], [r * 1.1, -r * 1.3], [r * 1.8, -r * 0.4], [r * 2.3, -r * 1.0], [r * 3.2, 0]], {
                strokeColor: muted,
            });
            this.ellipse(`${part}.s`, cx + r * 0.6, cy - r * 1.4, r * 0.6, r * 0.6, { strokeColor: muted });
        }
        const label = String(alt ?? "") || (status === "pending" ? "loading image" : "image");
        if (height > 60)
            this.text(`${part}.alt`, x + 8, y + height - 24, width - 16, label, { size: this.theme.size.tiny, color: muted, align: "center", oneLine: true });
        return frame;
    }
    // ─── Structure ───
    /** Groups the elements `fn` draws (one Excalidraw group: they select and move together). */
    group(part, fn) {
        return this.painter.builder.inGroup(this.id(`${part}#g`), fn);
    }
    /** Draws above everything else (dropdown lists, dialogs). */
    overlay(fn) {
        return this.painter.builder.inOverlay(fn);
    }
    mark() {
        return this.painter.builder.mark(this.painter.hits.length);
    }
    /** Moves what was drawn since `mark`, hit regions included (they follow their elements). */
    shift(mark, dx, dy) {
        this.painter.builder.shift(mark, dx, dy);
    }
    /** Draws any value: a component, a list (as a column), or a string/number as text. */
    child(value, box, hint = "") {
        if (value == null || value === false || value === "")
            return EMPTY;
        if (Array.isArray(value))
            return this.stack(value, box, { gap: this.theme.gap.s }, hint);
        if (!isNode(value)) {
            if (typeof value === "object")
                return EMPTY;
            return this.text(`${hint}text${this.nextIndex(`${hint}text`)}`, box.x, box.y, box.width, value);
        }
        const base = `${hint}${value.componentId ?? value.statementId ?? value.typeName}`;
        const n = this.nextIndex(base);
        const key = `${this.key}/${base}${n ? `~${n}` : ""}`;
        const drawer = this.painter.drawerOf(value.typeName);
        if (!drawer)
            return EMPTY;
        const d = new Draw(this.painter, key, value, this.formName);
        return d.run(drawer, box);
    }
    /** Runs a drawer with an error boundary (lang-core's render-error). */
    run(drawer, box) {
        const builder = this.painter.builder;
        const mark = this.mark();
        try {
            const size = drawer.draw(this.node?.props ?? {}, this, box);
            this.painter.renderError(this.key, this.component, null);
            return size;
        }
        catch (error) {
            // Drop what the failed drawer drew, keep everything else.
            builder.rollback(mark);
            this.painter.hits.length = mark.hits;
            this.painter.renderError(this.key, this.component, error);
            if (this.isStreaming)
                return EMPTY;
            const width = Math.min(box.width, 260);
            this.rect("error", box.x, box.y, width, 36, {
                strokeColor: this.theme.tones.danger.stroke,
                strokeStyle: "dashed",
            });
            this.text("error.t", box.x + 8, box.y + 9, width - 16, `${this.component} could not be drawn`, {
                size: this.theme.size.tiny,
                color: this.theme.tones.danger.stroke,
                oneLine: true,
            });
            return { width, height: 36 };
        }
    }
    /**
     * A sketched note listing the answer's errors, so they show on the canvas and not only in
     * `onError`: unknown components (`[Unknown: Foo]`), render errors, unresolved references.
     */
    issues(errors, box) {
        const tone = this.theme.tones.danger;
        return this.group("issues", () => {
            const frame = this.rect("issues", box.x, box.y, box.width, 0, {
                strokeColor: tone.stroke,
                strokeStyle: "dashed",
                backgroundColor: tone.fill,
                fillStyle: "hachure",
                opacity: 80,
            });
            // One line per issue; the same issue reported twice (the parser can list a name more
            // than once) is shown and counted once.
            const lines = [
                ...new Set(errors.map((e) => {
                    const what = e.code === "unresolved" ? "Missing value" : e.code === "unknown-component" && e.component ? `[Unknown: ${e.component}]` : e.component ? `${e.code}: ${e.component}` : (e.code ?? "error");
                    const where = e.statementId && e.code !== "unresolved" ? ` in ${e.statementId}` : "";
                    // The first sentence; the rest (e.g. the list of available components) is for the model.
                    const message = (e.message ?? "").split(/\n|(?<=[.!?])\s|\s(?=Available)/)[0].trim();
                    const line = `${what}${where}${message ? `: ${message}` : ""}`;
                    return line.length > 160 ? `${line.slice(0, 157)}...` : line;
                })),
            ];
            let y = box.y + 10;
            const n = lines.length;
            y += this.text("issues.title", box.x + 12, y, box.width - 24, `${n} ${n === 1 ? "issue" : "issues"} in this answer`, {
                size: this.theme.size.small,
                color: tone.stroke,
            }).height + 4;
            lines.slice(0, 8).forEach((line, i) => {
                y += this.text(`issues.${i}`, box.x + 12, y, box.width - 24, line, {
                    size: this.theme.size.tiny,
                    font: "sans",
                    color: this.theme.ink,
                }).height + 2;
            });
            if (n > 8)
                y += this.text("issues.more", box.x + 12, y, box.width - 24, `and ${n - 8} more`, { size: this.theme.size.tiny, color: this.theme.muted }).height;
            frame.height = y - box.y + 8;
            return { width: box.width, height: frame.height };
        });
    }
    nextIndex(base) {
        const n = this.childCount.get(base) ?? 0;
        this.childCount.set(base, n + 1);
        return n;
    }
    /** Natural width of a value inside a row, if its drawer has one. */
    naturalWidth(value) {
        if (!isNode(value)) {
            if (typeof value === "string" || typeof value === "number")
                return this.measure(String(value)).width;
            return undefined;
        }
        const drawer = this.painter.drawerOf(value.typeName);
        if (!drawer?.width)
            return undefined;
        const probe = new Draw(this.painter, `${this.key}/~probe`, value, this.formName);
        try {
            return drawer.width(value.props, probe);
        }
        catch {
            return undefined;
        }
    }
    /** Lays values out as a flex column or row (Stack semantics). */
    stack(values, box, layout = {}, hint = "") {
        const items = itemsOf(values);
        if (!items.length)
            return EMPTY;
        const gap = layout.gap ?? this.theme.gap.m;
        if ((layout.direction ?? "column") === "column")
            return this.column(items, box, gap, layout.align, hint);
        return this.row(items, box, gap, layout, hint);
    }
    column(items, box, gap, align, hint) {
        let y = box.y;
        let width = 0;
        let drawn = 0;
        for (const item of items) {
            const mark = this.mark();
            const size = this.child(item, { x: box.x, y: y + (drawn ? gap : 0), width: box.width }, hint);
            if (!size.height && !size.width)
                continue;
            if (drawn)
                y += gap;
            if (align === "center")
                this.shift(mark, (box.width - size.width) / 2, 0);
            else if (align === "end")
                this.shift(mark, box.width - size.width, 0);
            y += size.height;
            width = Math.max(width, size.width);
            drawn++;
        }
        return { width: Math.min(width, box.width), height: y - box.y };
    }
    row(items, box, gap, layout, hint) {
        const natural = items.map((item) => this.naturalWidth(item));
        // A row that does not wrap still wraps when its stretching items (cards, text) would get
        // narrower than MIN_COLUMN: columns that thin can only show text split into pieces.
        const flexItems = natural.filter((w) => w === undefined).length;
        const fixedSum = natural.reduce((sum, w) => sum + (w ?? 0), 0);
        const oneLineFlex = flexItems ? (box.width - fixedSum - gap * (items.length - 1)) / flexItems : Infinity;
        const tooNarrow = !layout.wrap && items.length > 1 && oneLineFlex < MIN_COLUMN;
        const wrap = layout.wrap || tooNarrow;
        const minFlex = layout.minItemWidth ?? (layout.wrap ? 220 : tooNarrow ? MIN_COLUMN : 80);
        // Break into lines (only when wrapping)
        const lines = [[]];
        let used = 0;
        items.forEach((_, i) => {
            const w = Math.min(natural[i] ?? minFlex, box.width);
            const line = lines[lines.length - 1];
            if (wrap && line.length && used + gap + w > box.width) {
                lines.push([i]);
                used = w;
            }
            else {
                line.push(i);
                used += (line.length > 1 ? gap : 0) + w;
            }
        });
        let y = box.y;
        let maxWidth = 0;
        lines.forEach((line, li) => {
            const fixed = line.reduce((sum, i) => sum + (natural[i] ?? 0), 0);
            const flexCount = line.filter((i) => natural[i] === undefined).length;
            const gaps = gap * (line.length - 1);
            const flexWidth = flexCount ? Math.max(40, (box.width - fixed - gaps) / flexCount) : 0;
            const slot = (i) => (natural[i] !== undefined ? Math.min(natural[i], box.width) : flexWidth);
            let x = box.x;
            const placed = [];
            for (const i of line) {
                const mark = this.mark();
                const size = this.child(items[i], { x, y, width: slot(i) }, hint);
                placed.push({ mark, size, slot: slot(i) });
                x += slot(i) + gap;
            }
            const lineHeight = Math.max(0, ...placed.map((p) => p.size.height));
            const lineWidth = x - gap - box.x;
            // Justify along the row when nothing stretches to fill it
            const free = flexCount ? 0 : Math.max(0, box.width - lineWidth);
            const n = placed.length;
            const offsets = placed.map((_, k) => {
                switch (layout.justify) {
                    case "center":
                        return free / 2;
                    case "end":
                        return free;
                    case "between":
                        return n > 1 ? (free / (n - 1)) * k : 0;
                    case "around":
                        return (free / n) * (k + 0.5);
                    case "evenly":
                        return (free / (n + 1)) * (k + 1);
                    default:
                        return 0;
                }
            });
            // Stretch: a child framed by one box (a Card) grows to the height of the row.
            if (layout.align === "stretch")
                for (const p of placed) {
                    if (p.size.height >= lineHeight)
                        continue;
                    const first = this.painter.builder.elements[p.mark.elements];
                    if (first && first.type === "rectangle" && first.y === y && Math.abs(first.height - p.size.height) < 1) {
                        first.height = lineHeight;
                        p.size = { ...p.size, height: lineHeight };
                    }
                }
            placed.forEach((p, k) => {
                const dy = layout.align === "center" ? (lineHeight - p.size.height) / 2 : layout.align === "end" ? lineHeight - p.size.height : 0;
                this.shift(p.mark, offsets[k], dy);
            });
            maxWidth = Math.max(maxWidth, Math.min(box.width, lineWidth + (offsets[n - 1] ?? 0)));
            y += lineHeight + (li < lines.length - 1 ? gap : 0);
        });
        return { width: maxWidth, height: y - box.y };
    }
    // ─── Interaction ───
    /** Clicking `el` runs `run`. */
    press(el, run, opts = {}) {
        this.markInteractive(el, "press");
        this.painter.hits.push({ kind: "press", run, drag: opts.drag, ...this.hitBase(el) });
    }
    /** Clicking `el` opens a text editor over it; `set` receives what the user types. */
    editable(el, spec) {
        this.markInteractive(el, "text");
        this.painter.hits.push({
            kind: "text",
            fontSize: spec.fontSize ?? this.theme.size.body,
            fontFamily: FONT.hand,
            ...spec,
            ...this.hitBase(el),
        });
    }
    hitBase(el) {
        return {
            elementId: el.id,
            key: this.key,
            component: this.component,
            ...(this.node?.statementId ? { statementId: this.node.statementId } : {}),
        };
    }
    markInteractive(el, kind) {
        if (el.customData)
            el.customData.openui.interactive = kind;
    }
    /** Adds an Excalidraw hyperlink to an element (its native link badge opens it). */
    link(el, url) {
        if (typeof url === "string" && /^(https?:|mailto:)/i.test(url))
            el.link = url;
    }
    // ─── State ───
    /** Local UI state of this node (open tab, open dropdown). Setting it redraws. */
    state(name, initial) {
        const key = `${this.key}#${name}`;
        const ui = this.painter.ui;
        const value = (ui.has(key) ? ui.get(key) : initial);
        return [
            value,
            (next) => {
                ui.set(key, next);
                this.painter.redraw();
            },
        ];
    }
    /**
     * A form field or `$binding` (react-lang's useStateField). `componentType` is stored with a
     * form field's value; the standard components leave it out, as react-ui does.
     */
    field(name, value, componentType) {
        const view = this.view;
        return resolveStateField(String(name ?? ""), value, view.store, view.evaluationContext, (fieldName) => view.getFieldValue(this.formName, fieldName), (fieldName, next) => view.setFieldValue(this.formName, componentType, fieldName, next));
    }
    /** Persist a component default once streaming has finished (applied after the render). */
    applyDefault(request) {
        this.painter.defaults.push({ formName: this.formName, ...request });
    }
    /** Fire an action the way react-lang's useTriggerAction does. */
    trigger(label, action) {
        this.view.triggerAction(label, this.formName, action);
    }
    /** Draw children inside a form scope. */
    inForm(name, fn) {
        const scope = { name, fields: new Map() };
        this.painter.forms.set(name, scope);
        const d = new Draw(this.painter, this.key, this.node, name);
        return fn(d);
    }
    /** Register a field's rules with its form (validated when a primary button submits). */
    registerField(name, rules, getValue) {
        const parsed = parseStructuredRules(rules);
        if (!parsed.length || this.isStreaming || !this.formName)
            return;
        this.painter.forms.get(this.formName)?.fields.set(name, { rules: parsed, getValue });
    }
    /** The validation error currently shown for a field. */
    fieldError(name) {
        const errors = this.painter.ui.get(`form:${this.formName}:errors`);
        return errors?.[name];
    }
    /** Re-check one field after the user changed it, if it shows an error. */
    revalidate(name, value, rules) {
        const key = `form:${this.formName}:errors`;
        const errors = this.painter.ui.get(key);
        if (!errors?.[name])
            return;
        this.painter.ui.set(key, { ...errors, [name]: validate(value, parseStructuredRules(rules)) });
        this.painter.redraw();
    }
    /** Validate every field of the enclosing form; shows the errors. True when all pass. */
    validateForm() {
        const scope = this.formName ? this.painter.forms.get(this.formName) : undefined;
        if (!scope)
            return true;
        const errors = {};
        let ok = true;
        for (const [name, field] of scope.fields) {
            let value = field.getValue();
            if (value && typeof value === "object" && "value" in value && "componentType" in value)
                value = value.value;
            const error = validate(value, field.rules);
            errors[name] = error;
            if (error)
                ok = false;
        }
        this.painter.ui.set(`form:${scope.name}:errors`, errors);
        this.painter.redraw();
        return ok;
    }
}
export const fileIdOf = (src) => `oui-img-${hash(src).toString(36)}`;
