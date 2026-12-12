import { drawer, itemsOf } from "../core/draw.js";
const isNode = (v) => !!v && typeof v === "object" && v.type === "element";
export const Stack = drawer({
    draw: (p, d, box) => d.stack(p.children, box, {
        direction: p.direction,
        gap: d.theme.gap[p.gap ?? "m"] ?? d.theme.gap.m,
        align: p.align,
        justify: p.justify,
        wrap: p.wrap,
    }),
});
/** A rounded, sketched panel around a column of children. */
export function panel(d, part, box, variant, inner, pad = 16) {
    const clear = variant === "clear";
    const padding = clear ? 0 : pad;
    const bg = clear
        ? null
        : d.rect(part, box.x, box.y, box.width, 0, {
            rounded: true,
            strokeColor: variant === "sunk" ? d.theme.faint : d.theme.ink,
            backgroundColor: variant === "sunk" ? d.theme.sunk : "transparent",
            fillStyle: "solid",
        });
    const size = inner({ x: box.x + padding, y: box.y + padding, width: box.width - padding * 2 });
    const height = size.height + padding * 2;
    if (bg)
        bg.height = height;
    return { width: box.width, height };
}
export const Card = drawer({
    draw: (p, d, box) => d.group("card", () => panel(d, "bg", box, p.variant, (inner) => d.stack(p.children, inner, {
        direction: p.direction,
        gap: d.theme.gap[p.gap ?? "m"] ?? d.theme.gap.m,
        align: p.align,
        justify: p.justify,
        wrap: p.wrap,
    }))),
});
export const CardHeader = drawer({
    draw: (p, d, box) => {
        const title = d.text("title", box.x, box.y, box.width, p.title, { size: d.theme.size.h3 });
        const gap = title.height && p.subtitle ? 4 : 0;
        const sub = d.text("subtitle", box.x, box.y + title.height + gap, box.width, p.subtitle, {
            size: d.theme.size.small,
            color: d.theme.muted,
        });
        return { width: Math.max(title.width, sub.width), height: title.height + gap + sub.height };
    },
});
export const Separator = drawer({
    draw: (p, d, box) => {
        if (p.orientation === "vertical") {
            d.line("v", box.x + 4, box.y, [[0, 0], [0, 28]], { strokeColor: d.theme.faint });
            return { width: 8, height: 28 };
        }
        d.line("h", box.x, box.y + 4, [[0, 0], [box.width, 0]], { strokeColor: d.theme.faint });
        return { width: box.width, height: 8 };
    },
    width: (p) => (p.orientation === "vertical" ? 8 : undefined),
});
/** Tabs: a row of tab labels; clicking one shows its content. */
export const Tabs = drawer({
    draw: (p, d, box) => {
        const items = itemsOf(p.items).filter(isNode);
        if (!items.length)
            return { width: 0, height: 0 };
        const values = items.map((t, i) => String(t.props.value ?? i));
        const [active, setActive] = d.state("tab", values[0]);
        const current = values.includes(active) ? active : values[0];
        let x = box.x;
        const size = d.theme.size.small;
        items.forEach((tab, i) => {
            const label = String(tab.props.trigger ?? tab.props.value ?? `Tab ${i + 1}`);
            const w = Math.min(d.measure(label, { size }).width + 28, box.width);
            const on = values[i] === current;
            const r = d.rect(`tab${i}`, x, box.y, w, 36, {
                rounded: true,
                strokeColor: on ? d.theme.ink : d.theme.faint,
                backgroundColor: on ? d.theme.accent.fill : "transparent",
                fillStyle: "solid",
            });
            d.label(`tab${i}.t`, r, label, { size, color: on ? d.theme.ink : d.theme.muted });
            d.press(r, () => setActive(values[i]));
            x += w + 6;
        });
        d.line("rule", box.x, box.y + 42, [[0, 0], [box.width, 0]], { strokeColor: d.theme.faint });
        const tab = items[values.indexOf(current)];
        const content = d.stack(tab.props.content, { x: box.x, y: box.y + 54, width: box.width }, {}, `tab:${current}:`);
        return { width: box.width, height: 54 + content.height };
    },
});
/** TabItem outside Tabs: just its content. */
export const TabItem = drawer({
    draw: (p, d, box) => d.stack(p.content, box),
});
export const Accordion = drawer({
    draw: (p, d, box) => {
        const items = itemsOf(p.items).filter(isNode);
        const values = items.map((t, i) => String(t.props.value ?? i));
        const [open, setOpen] = d.state("open", values.slice(0, 1));
        let y = box.y;
        items.forEach((item, i) => {
            const isOpen = open.includes(values[i]);
            const head = d.rect(`h${i}`, box.x, y, box.width, 40, { strokeColor: d.theme.faint, rounded: true });
            d.text(`h${i}.t`, box.x + 36, y + 10, box.width - 48, String(item.props.trigger ?? ""), { oneLine: true });
            d.icon(`h${i}.i`, isOpen ? "chevron-down" : "chevron-right", box.x + 10, y + 10, 20, d.theme.muted);
            d.press(head, () => setOpen(isOpen ? open.filter((v) => v !== values[i]) : [...open, values[i]]));
            y += 40;
            if (isOpen) {
                const content = d.stack(item.props.content, { x: box.x + 16, y: y + 12, width: box.width - 32 }, {}, `acc${i}:`);
                y += content.height + 20;
            }
            y += 8;
        });
        return { width: box.width, height: Math.max(0, y - box.y - 8) };
    },
});
export const AccordionItem = TabItem;
export const Steps = drawer({
    draw: (p, d, box) => {
        const items = itemsOf(p.items).filter(isNode);
        let y = box.y;
        const centers = [];
        items.forEach((item, i) => {
            const dot = d.ellipse(`n${i}`, box.x, y, 28, 28, {
                backgroundColor: d.theme.accent.fill,
                fillStyle: "solid",
                strokeColor: d.theme.accent.stroke,
            });
            d.label(`n${i}.t`, dot, String(i + 1), { size: d.theme.size.small });
            centers.push(y);
            const title = d.text(`t${i}`, box.x + 42, y + 2, box.width - 42, item.props.title, {});
            const details = d.text(`d${i}`, box.x + 42, y + 6 + title.height, box.width - 42, item.props.details, {
                size: d.theme.size.small,
                color: d.theme.muted,
            });
            y += Math.max(28, title.height + 6 + details.height) + 18;
        });
        for (let i = 1; i < centers.length; i++)
            d.line(`c${i}`, box.x + 14, centers[i - 1] + 32, [[0, 0], [0, centers[i] - centers[i - 1] - 36]], {
                strokeColor: d.theme.faint,
                strokeStyle: "dashed",
            });
        return { width: box.width, height: Math.max(0, y - box.y - 18) };
    },
});
export const StepsItem = drawer({
    draw: (p, d, box) => {
        const t = d.text("t", box.x, box.y, box.width, p.title, {});
        const s = d.text("d", box.x, box.y + t.height + 4, box.width, p.details, { size: d.theme.size.small, color: d.theme.muted });
        return { width: box.width, height: t.height + 4 + s.height };
    },
});
/** Shows a page of items with previous / next arrows. `drawItem` defaults to drawing a child. */
export function paged(d, box, items, itemWidth = 260, gap = 16, drawItem = (item, b) => d.child(item, b)) {
    const arrows = 36;
    const inner = box.width - arrows * 2;
    const perPage = Math.max(1, Math.floor((inner + gap) / (itemWidth + gap)));
    const pages = Math.max(1, Math.ceil(items.length / perPage));
    const [page, setPage] = d.state("page", 0);
    const current = Math.min(page, pages - 1);
    const visible = items.slice(current * perPage, current * perPage + perPage);
    const width = (inner - gap * (perPage - 1)) / perPage;
    let height = 0;
    visible.forEach((item, i) => {
        height = Math.max(height, drawItem(item, { x: box.x + arrows + i * (width + gap), y: box.y, width }).height);
    });
    const mid = box.y + Math.max(0, height / 2 - 14);
    const arrow = (part, x, icon, enabled, to) => {
        const r = d.ellipse(part, x, mid, 28, 28, { strokeColor: enabled ? d.theme.ink : d.theme.faint });
        d.icon(`${part}.i`, icon, x + 6, mid + 6, 16, enabled ? d.theme.ink : d.theme.faint);
        if (enabled)
            d.press(r, () => setPage(to));
    };
    if (pages > 1) {
        arrow("prev", box.x, "chevron-left", current > 0, current - 1);
        arrow("next", box.x + box.width - 28, "chevron-right", current < pages - 1, current + 1);
        for (let i = 0; i < pages; i++)
            d.ellipse(`dot${i}`, box.x + box.width / 2 - pages * 7 + i * 14, box.y + height + 10, 7, 7, {
                strokeColor: i === current ? d.theme.ink : d.theme.faint,
                backgroundColor: i === current ? d.theme.ink : "transparent",
                fillStyle: "solid",
                roughness: 0,
            });
    }
    return { width: box.width, height: height + (pages > 1 ? 24 : 0) };
}
/**
 * Carousel, as in react-ui: a row of same-height slide cards about 280 px wide, as many as fit;
 * react-ui scrolls the row, here the arrows page through it.
 */
export const Carousel = drawer({
    draw: (p, d, box) => {
        const frames = [];
        let row = 0;
        // Each slide is a list of children: no flattening here
        const slides = (Array.isArray(p.children) ? p.children : []).filter((s) => itemsOf(s).length > 0);
        const size = paged(d, box, slides, 260, 16, (slide, b) => {
            const pad = 12;
            const frame = d.rect(`slide${frames.length}`, b.x, b.y, b.width, 0, {
                rounded: true,
                strokeColor: p.variant === "sunk" ? d.theme.faint : d.theme.ink,
                backgroundColor: p.variant === "sunk" ? d.theme.sunk : "transparent",
                fillStyle: "solid",
            });
            frames.push(frame);
            const inner = d.stack(slide, { x: b.x + pad, y: b.y + pad, width: b.width - pad * 2 });
            row = Math.max(row, inner.height + pad * 2);
            return { height: inner.height + pad * 2 };
        });
        for (const frame of frames)
            frame.height = row;
        return size;
    },
});
/** Modal: drawn over everything when its $binding is true; the x closes it. */
export const Modal = drawer({
    draw: (p, d, box) => {
        const open = d.field("open", p.open);
        const isOpen = open.value === true || open.value === "true";
        if (!isOpen)
            return { width: 0, height: 0 };
        d.overlay(() => d.group("modal", () => {
            const width = Math.min(box.width, 520);
            const x = box.x + (box.width - width) / 2;
            const y = box.y;
            const bg = d.rect("bg", x, y, width, 0, {
                rounded: true,
                strokeWidth: 2,
                backgroundColor: d.theme.paper,
                fillStyle: "solid",
            });
            d.text("title", x + 20, y + 18, width - 70, p.title, { size: d.theme.size.h3 });
            const close = d.rect("x", x + width - 44, y + 14, 28, 28, { strokeColor: d.theme.faint, rounded: true });
            d.icon("x.i", "x-mark", x + width - 38, y + 20, 16);
            d.press(close, () => open.setValue(false));
            const body = d.stack(p.children, { x: x + 20, y: y + 60, width: width - 40 });
            bg.height = body.height + 80;
        }));
        return { width: 0, height: 0 };
    },
});
