/** Content components: text, markdown, callouts, images, code, tags, icons. */
import { drawer, itemsOf } from "../core/draw.js";
import { toneOf } from "../core/theme.js";
const TEXT_SIZES = {
    small: { size: 14 },
    default: { size: 16 },
    large: { size: 20 },
    "small-heavy": { size: 15, heavy: true },
    "large-heavy": { size: 28, heavy: true },
};
export const TextContent = drawer({
    draw: (p, d, box) => {
        const s = TEXT_SIZES[p.size] ?? TEXT_SIZES.default;
        return d.text("t", box.x, box.y, box.width, p.text, { size: s.size, color: d.theme.ink });
    },
});
export const Label = drawer({
    draw: (p, d, box) => d.text("t", box.x, box.y, box.width, p.text, { size: d.theme.size.small }),
    width: (p, d) => d.measure(p.text, { size: d.theme.size.small }).width,
});
/** Inline markdown markers stripped; the words stay. */
const plain = (s) => s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(\*|_)(\S.*?)\1/g, "$2")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
/** Draws markdown as Excalidraw text: headings, lists, quotes, code blocks, tables, rules. */
export function drawMarkdown(d, part, md, box) {
    const lines = String(md ?? "").replace(/\r/g, "").split("\n");
    let y = box.y;
    let n = 0;
    const gap = 8;
    const next = () => `${part}${n++}`;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim())
            continue;
        if (y > box.y)
            y += gap;
        const fence = line.match(/^\s*```/);
        if (fence) {
            const code = [];
            for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++)
                code.push(lines[i]);
            y += codeBox(d, next(), code.join("\n"), "", { x: box.x, y, width: box.width }).height;
            continue;
        }
        const heading = line.match(/^(#{1,6})\s+(.*)$/);
        if (heading) {
            const size = [26, 22, 19, 17, 16, 16][heading[1].length - 1];
            y += d.text(next(), box.x, y, box.width, plain(heading[2]), { size }).height;
            continue;
        }
        if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
            d.line(next(), box.x, y + 6, [[0, 0], [box.width, 0]], { strokeColor: d.theme.faint });
            y += 12;
            continue;
        }
        if (/^\s*\|/.test(line)) {
            const rows = [];
            for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
                if (/^\s*\|?\s*:?-{2,}/.test(lines[i]))
                    continue;
                rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => plain(c.trim())));
            }
            i--;
            y += markdownTable(d, next(), rows, { x: box.x, y, width: box.width });
            continue;
        }
        const quote = line.match(/^\s*>\s?(.*)$/);
        if (quote) {
            const t = d.text(next(), box.x + 14, y, box.width - 14, plain(quote[1]), { color: d.theme.muted });
            d.line(next(), box.x + 3, y, [[0, 0], [0, t.height]], { strokeColor: d.theme.faint, strokeWidth: 2 });
            y += t.height;
            continue;
        }
        const bullet = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (bullet) {
            const indent = Math.min(3, Math.floor(bullet[1].length / 2)) * 18;
            const marker = /\d/.test(bullet[2]) ? bullet[2] : "•";
            const m = d.text(next(), box.x + indent, y, 26, marker, { color: d.theme.muted });
            const task = bullet[3].match(/^\[( |x|X)\]\s+(.*)$/);
            const body = task ? `${task[1] === " " ? "☐" : "☑"} ${task[2]}` : bullet[3];
            const t = d.text(next(), box.x + indent + 22, y, box.width - indent - 22, plain(body), {});
            y += Math.max(m.height, t.height);
            if (y > box.y)
                y -= gap / 2;
            continue;
        }
        // Paragraph: join soft-wrapped lines
        const para = [line.trim()];
        while (i + 1 < lines.length && lines[i + 1].trim() && !/^(\s*([-*+]|\d+[.)])\s|#|>|```|\|)/.test(lines[i + 1]))
            para.push(lines[++i].trim());
        y += d.text(next(), box.x, y, box.width, plain(para.join(" ")), {}).height;
    }
    return { width: box.width, height: y - box.y };
}
function markdownTable(d, part, rows, box) {
    const cols = Math.max(...rows.map((r) => r.length));
    const colWidth = box.width / Math.max(1, cols);
    let y = box.y;
    rows.forEach((row, r) => {
        let h = 0;
        row.forEach((cell, c) => {
            h = Math.max(h, d.text(`${part}.${r}.${c}`, box.x + c * colWidth + 6, y + 6, colWidth - 12, cell, {
                size: d.theme.size.small,
                font: "sans",
                color: r === 0 ? d.theme.ink : d.theme.ink,
            }).height);
        });
        y += h + 12;
        d.line(`${part}.r${r}`, box.x, y, [[0, 0], [box.width, 0]], { strokeColor: r === 0 ? d.theme.rule : d.theme.faint });
    });
    return y - box.y;
}
export const MarkDownRenderer = drawer({
    draw: (p, d, box) => {
        if (p.variant === "card" || p.variant === "sunk") {
            return d.group("md", () => {
                const bg = d.rect("bg", box.x, box.y, box.width, 0, {
                    rounded: true,
                    strokeColor: p.variant === "sunk" ? d.theme.faint : d.theme.ink,
                    backgroundColor: p.variant === "sunk" ? d.theme.sunk : "transparent",
                });
                const inner = drawMarkdown(d, "m", p.textMarkdown, { x: box.x + 16, y: box.y + 16, width: box.width - 32 });
                bg.height = inner.height + 32;
                return { width: box.width, height: bg.height };
            });
        }
        return drawMarkdown(d, "m", p.textMarkdown, box);
    },
});
const CALLOUT_ICON = {
    info: "information-circle",
    success: "check-circle",
    warning: "exclamation-triangle",
    error: "x-circle",
    danger: "x-circle",
    neutral: "information-circle",
};
function callout(d, box, variant, title, description) {
    const tone = toneOf(d.theme, variant);
    return d.group("callout", () => {
        const bg = d.rect("bg", box.x, box.y, box.width, 0, {
            rounded: true,
            strokeColor: tone.stroke,
            backgroundColor: tone.fill,
            fillStyle: "solid",
        });
        d.icon("icon", CALLOUT_ICON[variant ?? "info"] ?? "information-circle", box.x + 14, box.y + 14, 22, tone.stroke);
        const left = box.x + 48;
        const width = box.width - 62;
        const t = d.text("title", left, box.y + 14, width, title, { color: d.theme.ink });
        const desc = d.text("desc", left, box.y + 14 + t.height + (t.height ? 4 : 0), width, description, {
            size: d.theme.size.small,
            color: d.theme.ink,
        });
        bg.height = Math.max(50, t.height + (t.height ? 4 : 0) + desc.height + 28);
        return { width: box.width, height: bg.height };
    });
}
/** Callout: with a `$visible` binding it hides itself after 3 s, like the web library. */
export const Callout = drawer({
    draw: (p, d, box) => {
        const visible = d.field("visible", p.visible);
        if (visible.isReactive) {
            const shown = visible.value === true || visible.value === "true";
            const [timer, setTimer] = d.state("timer", false);
            if (!shown) {
                if (timer)
                    setTimer(false);
                return { width: 0, height: 0 };
            }
            if (!timer && !d.isStreaming) {
                setTimer(true);
                setTimeout(() => {
                    visible.setValue(false);
                }, 3000);
            }
        }
        return callout(d, box, p.variant, p.title, p.description);
    },
});
export const TextCallout = drawer({
    draw: (p, d, box) => callout(d, box, p.variant === "danger" ? "error" : p.variant, p.title, p.description),
});
export const Image = drawer({
    draw: (p, d, box) => {
        const width = Math.min(box.width, 480);
        const height = Math.round(width * 0.6);
        d.group("img", () => d.image("img", box.x, box.y, width, height, p.src, p.alt));
        return { width, height };
    },
});
export const ImageBlock = drawer({
    draw: (p, d, box) => {
        const height = Math.round(Math.min(box.width * 0.56, 360));
        d.group("img", () => d.image("img", box.x, box.y, box.width, height, p.src, p.alt));
        return { width: box.width, height };
    },
});
export const ImageGallery = drawer({
    draw: (p, d, box) => {
        const images = itemsOf(p.images);
        const cols = box.width > 520 ? 3 : 2;
        const gap = 12;
        const w = (box.width - gap * (cols - 1)) / cols;
        const h = Math.round(w * 0.7);
        let rowHeight = 0;
        let y = box.y;
        images.forEach((img, i) => {
            const col = i % cols;
            if (col === 0 && i) {
                y += rowHeight + gap;
                rowHeight = 0;
            }
            const x = box.x + col * (w + gap);
            d.group(`g${i}`, () => {
                d.image(`i${i}`, x, y, w, h, img?.src, img?.alt);
                const cap = d.text(`c${i}`, x, y + h + 6, w, img?.details ?? "", { size: d.theme.size.tiny, color: d.theme.muted });
                rowHeight = Math.max(rowHeight, h + (cap.height ? cap.height + 6 : 0));
            });
        });
        return { width: box.width, height: images.length ? y + rowHeight - box.y : 0 };
    },
});
/** A sunk code panel in Excalidraw's code font. */
export function codeBox(d, part, code, language, box) {
    return d.group(part, () => {
        const bg = d.rect(part, box.x, box.y, box.width, 0, {
            rounded: true,
            strokeColor: d.theme.faint,
            backgroundColor: d.theme.sunk,
            fillStyle: "solid",
        });
        let top = 12;
        if (language) {
            d.text(`${part}.lang`, box.x + 12, box.y + 8, box.width - 24, language, {
                size: d.theme.size.tiny,
                color: d.theme.muted,
                align: "right",
            });
            top = 24;
        }
        const t = d.text(`${part}.code`, box.x + 12, box.y + top, box.width - 24, code, { size: 13, font: "code" });
        bg.height = t.height + top + 12;
        return { width: box.width, height: bg.height };
    });
}
export const CodeBlock = drawer({
    draw: (p, d, box) => codeBox(d, "code", String(p.codeString ?? ""), String(p.language ?? ""), box),
});
export const InlineHeader = drawer({
    draw: (p, d, box) => {
        const h = d.text("h", box.x, box.y, box.width, p.heading, { size: 18 });
        const s = d.text("d", box.x, box.y + h.height + 2, box.width, p.description, { size: d.theme.size.small, color: d.theme.muted });
        return { width: Math.max(h.width, s.width), height: h.height + (s.height ? s.height + 2 : 0) };
    },
});
const TAG_SIZE = { sm: 12, md: 14, lg: 16 };
/** A pill with an optional icon. Returns its size. */
export function pill(d, part, x, y, text, opts) {
    const fontSize = TAG_SIZE[opts.size ?? "md"] ?? 14;
    const tone = toneOf(d.theme, opts.variant);
    const iconSize = opts.icon ? fontSize + 2 : 0;
    const w = d.measure(text, { size: fontSize, oneLine: true }).width + 20 + (iconSize ? iconSize + 4 : 0);
    const h = fontSize + 14;
    d.group(part, () => {
        const r = d.rect(part, x, y, w, h, { rounded: true, strokeColor: tone.stroke, backgroundColor: tone.fill, fillStyle: "solid" });
        if (opts.icon) {
            d.icon(`${part}.i`, opts.icon, x + 9, y + (h - iconSize) / 2, iconSize, tone.stroke);
            d.text(`${part}.t`, x + 13 + iconSize, y + 7, w, text, { size: fontSize, color: d.theme.ink, oneLine: true });
        }
        else
            d.label(`${part}.t`, r, text, { size: fontSize, color: d.theme.ink });
    });
    return { width: w, height: h };
}
const iconName = (icon) => icon && typeof icon === "object" && "props" in icon ? String(icon.props.name ?? "") : undefined;
export const Tag = drawer({
    draw: (p, d, box) => pill(d, "tag", box.x, box.y, String(p.text ?? ""), { size: p.size, variant: p.variant, icon: iconName(p.icon) }),
    width: (p, d) => {
        const fontSize = TAG_SIZE[p.size] ?? 14;
        return d.measure(String(p.text ?? ""), { size: fontSize, oneLine: true }).width + 20 + (p.icon ? fontSize + 6 : 0);
    },
});
export const TagBlock = drawer({
    draw: (p, d, box) => {
        const tags = itemsOf(p.tags).map(String);
        let x = box.x;
        let y = box.y;
        let lineHeight = 0;
        tags.forEach((tag, i) => {
            const w = d.measure(tag, { size: TAG_SIZE[p.size] ?? 14, oneLine: true }).width + 20;
            if (x > box.x && x + w > box.x + box.width) {
                x = box.x;
                y += lineHeight + 8;
            }
            const s = pill(d, `t${i}`, x, y, tag, { size: p.size });
            lineHeight = Math.max(lineHeight, s.height);
            x += s.width + 8;
        });
        return { width: box.width, height: tags.length ? y + lineHeight - box.y : 0 };
    },
});
export const Icon = drawer({
    draw: (p, d, box) => d.icon("icon", p.name, box.x, box.y, 22, d.theme.ink, p.category),
    width: () => 22,
});
