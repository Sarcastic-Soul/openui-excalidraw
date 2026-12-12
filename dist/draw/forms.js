import { drawer, itemsOf } from "../core/draw.js";
import { toneOf } from "../core/theme.js";
const isNode = (v) => !!v && typeof v === "object" && v.type === "element";
const nodes = (v) => itemsOf(v).filter(isNode);
const FIELD_HEIGHT = 40;
export const Form = drawer({
    draw: (p, d, box) => d.inForm(String(p.name ?? "form"), (f) => {
        const fields = f.stack(p.fields, box, { gap: 16 });
        const top = box.y + fields.height + (fields.height ? 20 : 0);
        const buttons = f.child(p.buttons, { x: box.x, y: top, width: box.width });
        return { width: box.width, height: top - box.y + buttons.height };
    }),
});
/** The name of the field inside a FormControl, to show its validation error. */
const fieldName = (input) => (isNode(input) ? String(input.props.name ?? "") : "");
export const FormControl = drawer({
    draw: (p, d, box) => {
        const label = d.text("label", box.x, box.y, box.width, p.label, { size: d.theme.size.small });
        let y = box.y + label.height + (label.height ? 6 : 0);
        y += d.child(p.input, { x: box.x, y, width: box.width }).height;
        const error = d.fieldError(fieldName(p.input));
        const note = error ?? p.hint;
        if (note) {
            y += 4;
            y += d.text("note", box.x, y, box.width, note, {
                size: d.theme.size.tiny,
                color: error ? d.theme.tones.danger.stroke : d.theme.muted,
            }).height;
        }
        return { width: box.width, height: y - box.y };
    },
});
/** The box of a text-like field, red when it has a validation error. */
function fieldBox(d, name, x, y, width, height) {
    const error = d.fieldError(name);
    return d.rect("box", x, y, width, height, {
        rounded: true,
        strokeColor: error ? d.theme.tones.danger.stroke : d.theme.ink,
        backgroundColor: d.theme.paper,
        fillStyle: "solid",
    });
}
/** A drawn text box bound to a form field or `$binding`. Exported for custom libraries. */
export function textField(d, p, box, multiline, componentType) {
    const name = String(p.name ?? "");
    const field = d.field(name, p.value, componentType);
    const value = field.value == null ? "" : String(field.value);
    d.registerField(name, p.rules, () => field.value);
    const height = multiline ? Math.max(2, Number(p.rows) || 3) * 22 + 18 : FIELD_HEIGHT;
    return d.group("field", () => {
        const r = fieldBox(d, name, box.x, box.y, box.width, height);
        const shown = value ? (p.type === "password" ? "•".repeat(value.length) : value) : String(p.placeholder ?? "");
        const t = d.text("value", box.x + 12, box.y + (multiline ? 10 : 10), box.width - 24, shown, {
            color: value ? d.theme.ink : d.theme.muted,
            oneLine: !multiline,
        });
        const edit = {
            value,
            placeholder: String(p.placeholder ?? ""),
            multiline,
            inputType: multiline ? undefined : String(p.type ?? "text"),
            set: (v) => {
                field.setValue(v);
                d.revalidate(name, v, p.rules);
            },
        };
        d.editable(r, edit);
        if (t.el) {
            t.el.customData.openui.field = name;
            d.editable(t.el, edit);
        }
        return { width: box.width, height };
    });
}
export const Input = drawer({ draw: (p, d, box) => textField(d, p, box, false) });
export const TextArea = drawer({ draw: (p, d, box) => textField(d, p, box, true) });
export const DatePicker = drawer({
    draw: (p, d, box) => {
        const name = String(p.name ?? "");
        const field = d.field(name, p.value);
        d.registerField(name, p.rules, () => field.value);
        const raw = field.value;
        const value = raw && typeof raw === "object"
            ? [raw.from, raw.to].filter(Boolean).join(" to ")
            : String(raw ?? "");
        const width = Math.min(box.width, 280);
        return d.group("field", () => {
            const r = fieldBox(d, name, box.x, box.y, width, FIELD_HEIGHT);
            d.icon("cal", "calendar", box.x + 10, box.y + 10, 20, d.theme.muted);
            d.text("value", box.x + 38, box.y + 10, width - 48, value || (p.mode === "range" ? "Pick dates" : "Pick a date"), {
                color: value ? d.theme.ink : d.theme.muted,
                oneLine: true,
            });
            d.editable(r, {
                value,
                inputType: p.mode === "range" ? "text" : "date",
                placeholder: p.mode === "range" ? "YYYY-MM-DD to YYYY-MM-DD" : "YYYY-MM-DD",
                set: (v) => {
                    if (p.mode === "range") {
                        const [from, to] = v.split(/\s+to\s+|\s*[–—]\s*/);
                        field.setValue(from ? { from, ...(to ? { to } : {}) } : null);
                    }
                    else
                        field.setValue(v || null);
                    d.revalidate(name, v, p.rules);
                },
            });
            return { width, height: FIELD_HEIGHT };
        });
    },
});
const SELECT_HEIGHT = { small: 32, medium: 40, large: 48 };
/** Select: click to open a drawn option list, click an option to choose it. */
export const Select = drawer({
    draw: (p, d, box) => {
        const name = String(p.name ?? "");
        const field = d.field(name, p.value);
        d.registerField(name, p.rules, () => field.value);
        const items = nodes(p.items);
        const [open, setOpen] = d.state("open", false);
        const height = SELECT_HEIGHT[p.size] ?? 40;
        const width = Math.min(box.width, 320);
        const chosen = items.find((i) => String(i.props.value) === String(field.value ?? ""));
        return d.group("select", () => {
            const r = fieldBox(d, name, box.x, box.y, width, height);
            d.text("value", box.x + 12, box.y + (height - 20) / 2, width - 44, chosen ? chosen.props.label ?? chosen.props.value : p.placeholder ?? "Select…", {
                color: chosen ? d.theme.ink : d.theme.muted,
                oneLine: true,
            });
            d.icon("chev", open ? "chevron-up" : "chevron-down", box.x + width - 30, box.y + (height - 18) / 2, 18, d.theme.muted);
            d.press(r, () => setOpen(!open));
            if (open && items.length)
                d.overlay(() => d.group("menu", () => {
                    const top = box.y + height + 4;
                    const menu = d.rect("menu", box.x, top, width, items.length * 34 + 8, {
                        rounded: true,
                        backgroundColor: d.theme.paper,
                        fillStyle: "solid",
                    });
                    void menu;
                    items.forEach((item, i) => {
                        const selected = item === chosen;
                        const row = d.rect(`o${i}`, box.x + 4, top + 4 + i * 34, width - 8, 32, {
                            strokeColor: "transparent",
                            backgroundColor: selected ? d.theme.accent.fill : "transparent",
                            fillStyle: "solid",
                            roughness: 0,
                        });
                        d.text(`o${i}.t`, box.x + 14, top + 10 + i * 34, width - 28, item.props.label ?? item.props.value, { oneLine: true });
                        d.press(row, () => {
                            field.setValue(String(item.props.value));
                            d.revalidate(name, item.props.value, p.rules);
                            setOpen(false);
                        });
                    });
                }));
            return { width, height };
        });
    },
});
export const SelectItem = drawer({
    draw: (p, d, box) => d.text("t", box.x, box.y, box.width, p.label ?? p.value),
});
/** Slider: click or drag on the track. */
export const Slider = drawer({
    draw: (p, d, box) => {
        const name = String(p.name ?? "");
        const field = d.field(name, p.value);
        d.registerField(name, p.rules, () => field.value);
        const min = Number(p.min ?? 0);
        const max = Number(p.max ?? 100);
        const step = Number(p.step) > 0 ? Number(p.step) : p.variant === "discrete" ? 1 : (max - min) / 100;
        const values = (Array.isArray(field.value) ? field.value : Array.isArray(p.defaultValue) ? p.defaultValue : [min]).map(Number);
        const value = Math.min(max, Math.max(min, values[0] ?? min));
        const label = String(p.label ?? name);
        const head = d.text("label", box.x, box.y, box.width - 80, label, { size: d.theme.size.small });
        const fmt = (n) => (Number.isInteger(step) ? String(Math.round(n)) : String(Math.round(n * 100) / 100));
        d.text("value", box.x + box.width - 80, box.y, 80, fmt(value), { size: d.theme.size.small, align: "right", color: d.theme.accent.stroke });
        const top = box.y + Math.max(20, head.height) + 10;
        const frac = max > min ? (value - min) / (max - min) : 0;
        return d.group("slider", () => {
            const track = d.rect("track", box.x, top + 6, box.width, 8, {
                rounded: true,
                strokeColor: d.theme.faint,
                backgroundColor: d.theme.sunk,
                fillStyle: "solid",
                roughness: 0,
            });
            if (frac > 0)
                d.rect("fill", box.x, top + 6, box.width * frac, 8, {
                    rounded: true,
                    strokeColor: d.theme.accent.stroke,
                    backgroundColor: d.theme.accent.fill,
                    fillStyle: "solid",
                    roughness: 0,
                });
            if (p.variant === "discrete" && (max - min) / step <= 20)
                for (let v = min, i = 0; v <= max + 1e-9; v += step, i++)
                    d.line(`tick${i}`, box.x + ((v - min) / (max - min)) * box.width, top + 18, [[0, 0], [0, 5]], { strokeColor: d.theme.rule, roughness: 0 });
            const knob = d.ellipse("knob", box.x + box.width * frac - 10, top, 20, 20, {
                strokeColor: d.theme.accent.stroke,
                backgroundColor: d.theme.paper,
                fillStyle: "solid",
                strokeWidth: 2,
            });
            const set = ({ fx }) => {
                const raw = min + Math.min(1, Math.max(0, fx)) * (max - min);
                const snapped = Math.round((raw - min) / step) * step + min;
                const next = Math.round(Math.min(max, Math.max(min, snapped)) * 1e6) / 1e6;
                if (next !== value || !Array.isArray(field.value))
                    field.setValue([next]);
            };
            d.press(track, set, { drag: true });
            d.press(knob, ({ fx }) => set({ fx: frac + (fx - 0.5) * (20 / box.width) }), { drag: true });
            return { width: box.width, height: top + 22 - box.y };
        });
    },
});
/** One checkable row: a mark, a label and a description. */
function choiceRow(d, part, x, y, width, shape, on, label, description, toggle) {
    const accent = d.theme.accent;
    const marks = [];
    const markWidth = shape === "switch" ? 38 : 20;
    return d.group(part, () => {
        if (shape === "check") {
            marks.push(d.rect(`${part}.box`, x, y + 1, 20, 20, {
                rounded: true,
                strokeColor: on ? accent.stroke : d.theme.ink,
                backgroundColor: on ? accent.fill : d.theme.paper,
                fillStyle: "solid",
            }));
            if (on)
                d.line(`${part}.tick`, x + 4, y + 11, [[0, 0], [4, 5], [12, -5]], { strokeColor: accent.stroke, strokeWidth: 2 });
        }
        else if (shape === "radio") {
            marks.push(d.ellipse(`${part}.o`, x, y + 1, 20, 20, { strokeColor: on ? accent.stroke : d.theme.ink, backgroundColor: d.theme.paper, fillStyle: "solid" }));
            if (on)
                d.ellipse(`${part}.dot`, x + 5, y + 6, 10, 10, { strokeColor: accent.stroke, backgroundColor: accent.stroke, fillStyle: "solid" });
        }
        else {
            marks.push(d.rect(`${part}.track`, x, y + 1, 38, 20, {
                rounded: true,
                strokeColor: on ? accent.stroke : d.theme.rule,
                backgroundColor: on ? accent.fill : d.theme.sunk,
                fillStyle: "solid",
            }));
            d.ellipse(`${part}.knob`, on ? x + 20 : x + 2, y + 3, 16, 16, {
                strokeColor: on ? accent.stroke : d.theme.rule,
                backgroundColor: d.theme.paper,
                fillStyle: "solid",
            });
        }
        const left = x + markWidth + 10;
        const t = d.text(`${part}.l`, left, y, width - markWidth - 10, label, {});
        const s = d.text(`${part}.d`, left, y + t.height + 2, width - markWidth - 10, description, {
            size: d.theme.size.small,
            color: d.theme.muted,
        });
        for (const el of [...marks, t.el, s.el])
            if (el)
                d.press(el, toggle);
        return Math.max(22, t.height + (s.height ? s.height + 2 : 0));
    });
}
function groupOf(d, items, box, row) {
    let y = box.y;
    items.forEach((item, i) => {
        y += row(item, i, y) + 12;
    });
    return { width: box.width, height: items.length ? y - box.y - 12 : 0 };
}
export const CheckBoxGroup = drawer({
    draw: (p, d, box) => {
        const name = String(p.name ?? "");
        const field = d.field(name, p.value);
        d.registerField(name, p.rules, () => field.value);
        const items = nodes(p.items);
        const aggregate = () => {
            const out = {};
            for (const item of items)
                out[item.props.name] = field.value?.[item.props.name] ?? item.props.defaultChecked ?? false;
            return out;
        };
        const now = aggregate();
        return groupOf(d, items, box, (item, i, y) => choiceRow(d, `c${i}`, box.x, y, box.width, "check", now[item.props.name], item.props.label, item.props.description, () => {
            const next = { ...aggregate(), [item.props.name]: !now[item.props.name] };
            field.setValue(next);
            d.revalidate(name, next, p.rules);
        }));
    },
});
export const CheckBoxItem = drawer({
    draw: (p, d, box) => ({ width: box.width, height: choiceRow(d, "c", box.x, box.y, box.width, "check", !!p.defaultChecked, p.label, p.description, () => { }) }),
});
export const RadioGroup = drawer({
    draw: (p, d, box) => {
        const name = String(p.name ?? "");
        const field = d.field(name, p.value);
        d.registerField(name, p.rules, () => field.value);
        const value = field.value ?? p.defaultValue;
        return groupOf(d, nodes(p.items), box, (item, i, y) => choiceRow(d, `r${i}`, box.x, y, box.width, "radio", String(item.props.value) === String(value), item.props.label, item.props.description, () => {
            field.setValue(String(item.props.value));
            d.revalidate(name, item.props.value, p.rules);
        }));
    },
});
export const RadioItem = drawer({
    draw: (p, d, box) => ({ width: box.width, height: choiceRow(d, "r", box.x, box.y, box.width, "radio", false, p.label, p.description, () => { }) }),
});
export const SwitchGroup = drawer({
    draw: (p, d, box) => {
        const name = String(p.name ?? "");
        const field = d.field(name, p.value);
        const items = nodes(p.items);
        const aggregate = () => {
            const out = {};
            for (const item of items)
                out[item.props.name] = field.value?.[item.props.name] ?? item.props.defaultChecked ?? false;
            return out;
        };
        const now = aggregate();
        const inner = (b) => groupOf(d, items, b, (item, i, y) => choiceRow(d, `s${i}`, b.x, y, b.width, "switch", now[item.props.name], item.props.label, item.props.description, () => field.setValue({ ...aggregate(), [item.props.name]: !now[item.props.name] })));
        if (p.variant === "card" || p.variant === "sunk")
            return d.group("sw", () => {
                const bg = d.rect("bg", box.x, box.y, box.width, 0, {
                    rounded: true,
                    strokeColor: p.variant === "sunk" ? d.theme.faint : d.theme.ink,
                    backgroundColor: p.variant === "sunk" ? d.theme.sunk : "transparent",
                });
                const s = inner({ x: box.x + 14, y: box.y + 14, width: box.width - 28 });
                bg.height = s.height + 28;
                return { width: box.width, height: bg.height };
            });
        return inner(box);
    },
});
export const SwitchItem = drawer({
    draw: (p, d, box) => ({ width: box.width, height: choiceRow(d, "s", box.x, box.y, box.width, "switch", !!p.defaultChecked, p.label, p.description, () => { }) }),
});
/** Selection fields that keep a string (single) or string[] (multiple) in form state. */
function selection(d, p, componentType) {
    const name = String(p.name ?? "");
    const type = p.type === "single" ? "single" : "multiple";
    const stored = d.view.getFieldValue(d.formName, name);
    const def = p.defaultValue;
    const asList = (v) => Array.isArray(v) ? v.filter((x) => typeof x === "string") : typeof v === "string" && v ? [v] : [];
    const selected = stored !== undefined ? asList(stored) : asList(def);
    const current = type === "single" ? selected.slice(0, 1) : selected;
    const storedDefault = type === "single" ? asList(def)[0] : def === undefined ? undefined : asList(def);
    d.applyDefault({ componentType, name, existingValue: stored, defaultValue: storedDefault });
    d.registerField(name, p.rules, () => {
        const v = d.view.getFieldValue(d.formName, name) ?? storedDefault;
        return type === "single" ? (typeof v === "string" && v ? v : undefined) : Array.isArray(v) && v.length ? v : undefined;
    });
    const toggle = (value) => {
        const next = type === "single" ? value : current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
        d.view.setFieldValue(d.formName, componentType, name, next);
        d.revalidate(name, next, p.rules);
    };
    return { current, toggle };
}
export const Chips = drawer({
    draw: (p, d, box) => {
        const { current, toggle } = selection(d, p, "Chips");
        const items = nodes(p.items).filter((i) => i.props.value);
        let x = box.x;
        let y = box.y;
        let lineHeight = 0;
        items.forEach((item, i) => {
            const label = String(item.props.label ?? item.props.value);
            const on = current.includes(String(item.props.value));
            const icon = isNode(item.props.icon) ? String(item.props.icon.props.name ?? "") : "";
            const w = d.measure(label, { size: 14, oneLine: true }).width + 24 + (icon ? 20 : 0);
            if (x > box.x && x + w > box.x + box.width) {
                x = box.x;
                y += lineHeight + 8;
            }
            d.group(`chip${i}`, () => {
                const r = d.rect(`chip${i}`, x, y, w, 32, {
                    rounded: true,
                    strokeColor: on ? d.theme.accent.stroke : d.theme.rule,
                    backgroundColor: on ? d.theme.accent.fill : "transparent",
                    fillStyle: "solid",
                    opacity: item.props.disabled ? 50 : 100,
                });
                if (icon)
                    d.icon(`chip${i}.i`, icon, x + 10, y + 8, 16, d.theme.ink);
                d.text(`chip${i}.t`, x + 12 + (icon ? 20 : 0), y + 7, w, label, { size: 14, oneLine: true });
                if (!item.props.disabled)
                    d.press(r, () => toggle(String(item.props.value)));
            });
            lineHeight = 32;
            x += w + 8;
        });
        return { width: box.width, height: items.length ? y + lineHeight - box.y : 0 };
    },
});
export const ChipItem = drawer({
    draw: (p, d, box) => d.text("t", box.x, box.y, box.width, p.label ?? p.value),
});
export const OptionCards = drawer({
    draw: (p, d, box) => {
        const { current, toggle } = selection(d, p, "OptionCards");
        const items = nodes(p.items);
        const cols = Math.max(1, Math.min(items.length, Math.floor((box.width + 12) / 172)));
        const w = (box.width - 12 * (cols - 1)) / cols;
        let y = box.y;
        let rowHeight = 0;
        items.forEach((item, i) => {
            const col = i % cols;
            if (col === 0 && i) {
                y += rowHeight + 12;
                rowHeight = 0;
            }
            const x = box.x + col * (w + 12);
            const on = current.includes(String(item.props.value));
            d.group(`opt${i}`, () => {
                const r = d.rect(`opt${i}`, x, y, w, 0, {
                    rounded: true,
                    strokeColor: on ? d.theme.accent.stroke : d.theme.rule,
                    strokeWidth: on ? 2 : 1,
                    backgroundColor: on ? d.theme.accent.fill : "transparent",
                    fillStyle: d.theme.sketch.fill,
                    opacity: item.props.disabled ? 50 : 100,
                });
                let top = y + 14;
                if (isNode(item.props.topContent))
                    top += d.child(item.props.topContent, { x: x + 14, y: top, width: Math.min(60, w - 28) }).height + 8;
                const t = d.text(`opt${i}.t`, x + 14, top, w - 28, item.props.title, {});
                const s = d.text(`opt${i}.s`, x + 14, top + t.height + 2, w - 28, item.props.subtitle, { size: d.theme.size.small, color: d.theme.muted });
                r.height = top - y + t.height + (s.height ? s.height + 2 : 0) + 14;
                rowHeight = Math.max(rowHeight, r.height);
                if (!item.props.disabled)
                    d.press(r, () => toggle(String(item.props.value)));
            });
        });
        return { width: box.width, height: items.length ? y + rowHeight - box.y : 0 };
    },
});
export const OptionCard = drawer({
    draw: (p, d, box) => {
        const t = d.text("t", box.x, box.y, box.width, p.title);
        return { width: box.width, height: t.height };
    },
});
const BUTTON_SIZE = {
    "extra-small": { h: 26, f: 12, pad: 10 },
    small: { h: 32, f: 14, pad: 12 },
    medium: { h: 40, f: 16, pad: 16 },
    large: { h: 48, f: 18, pad: 20 },
};
/** Whether a primary button in a form should validate first (react-ui's rule). */
function needsValidation(action) {
    const steps = action?.steps;
    if (!steps)
        return true;
    return steps.some((s) => s.type === "continue_conversation" || s.type === "custom_action" || (s.type === "run" && s.refType === "mutation"));
}
function buttonStyle(d, variant, destructive) {
    const accent = destructive ? toneOf(d.theme, "danger") : d.theme.accent;
    if (variant === "secondary")
        return { strokeColor: destructive ? accent.stroke : d.theme.ink, backgroundColor: "transparent", text: destructive ? accent.stroke : d.theme.ink };
    if (variant === "tertiary")
        return { strokeColor: "transparent", backgroundColor: "transparent", text: accent.stroke };
    return { strokeColor: accent.stroke, backgroundColor: accent.fill, text: d.theme.ink };
}
export const Button = drawer({
    draw: (p, d, box) => {
        const s = BUTTON_SIZE[p.size] ?? BUTTON_SIZE.medium;
        const label = String(p.label ?? "");
        const width = Math.min(box.width, d.measure(label, { size: s.f, oneLine: true }).width + s.pad * 2);
        const variant = String(p.variant ?? "primary");
        const style = buttonStyle(d, variant, p.type === "destructive");
        return d.group("button", () => {
            const r = d.rect("btn", box.x, box.y, width, s.h, {
                rounded: true,
                strokeColor: style.strokeColor,
                backgroundColor: style.backgroundColor,
                fillStyle: "solid",
                strokeWidth: variant === "primary" ? 2 : 1,
                opacity: d.isStreaming ? 60 : 100,
            });
            d.label("label", r, label, { size: s.f, color: style.text });
            const action = p.action;
            const url = action?.steps?.find((step) => step.type === "open_url")?.url;
            if (url)
                d.link(r, url);
            d.press(r, () => {
                if (d.view.isStreaming)
                    return;
                if (d.formName && variant === "primary" && needsValidation(p.action) && !d.validateForm())
                    return;
                d.trigger(label, p.action);
            });
            return { width, height: s.h };
        });
    },
    width: (p, d) => {
        const s = BUTTON_SIZE[p.size] ?? BUTTON_SIZE.medium;
        return d.measure(String(p.label ?? ""), { size: s.f, oneLine: true }).width + s.pad * 2;
    },
});
export const Buttons = drawer({
    draw: (p, d, box) => d.stack(p.buttons, box, { direction: p.direction === "column" ? "column" : "row", gap: 10, wrap: true }),
});
export const IconButton = drawer({
    draw: (p, d, box) => {
        const s = BUTTON_SIZE[p.size] ?? BUTTON_SIZE.medium;
        const variant = String(p.variant ?? "secondary");
        const style = buttonStyle(d, variant, false);
        const icon = isNode(p.icon) ? p.icon.props.name : p.icon;
        return d.group("ibtn", () => {
            const shape = p.shape === "circle" ? d.ellipse : d.rect;
            const r = shape.call(d, "btn", box.x, box.y, s.h, s.h, {
                rounded: true,
                strokeColor: variant === "tertiary" ? "transparent" : style.strokeColor,
                backgroundColor: style.backgroundColor,
                fillStyle: "solid",
            });
            const iconSize = Math.round(s.h * 0.5);
            d.icon("icon", icon, box.x + (s.h - iconSize) / 2, box.y + (s.h - iconSize) / 2, iconSize, style.text);
            d.press(r, () => {
                if (!d.view.isStreaming)
                    d.trigger(String(p.name ?? ""), p.action);
            });
            return { width: s.h, height: s.h };
        });
    },
    width: (p) => (BUTTON_SIZE[p.size] ?? BUTTON_SIZE.medium).h,
});
