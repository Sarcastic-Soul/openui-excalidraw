/**
 * Fonts and text measurement, matched to how Excalidraw sizes text elements:
 * width = widest line from canvas measureText, height = lines x fontSize x lineHeight.
 */
/** The Excalidraw font families this renderer uses (values of Excalidraw's FONT_FAMILY). */
export const FONT = {
    /** Excalifont: the hand-drawn default. */
    hand: 5,
    /** Nunito: a clean sans for dense data. */
    sans: 6,
    /** Comic Shanns: Excalidraw's code font. */
    code: 8,
};
const LINE_HEIGHT = { 5: 1.25, 6: 1.35, 8: 1.25 };
const CSS_FAMILY = {
    5: "Excalifont, Xiaolai, Segoe UI Emoji",
    6: "Nunito, Segoe UI Emoji",
    8: "Comic Shanns, Segoe UI Emoji",
};
export const lineHeightOf = (family) => LINE_HEIGHT[family] ?? 1.25;
export const cssFont = (size, family) => `${size}px ${CSS_FAMILY[family] ?? CSS_FAMILY[5]}`;
/**
 * Width estimate without a canvas (Node, tests, the CLI). Tuned against Excalifont in Chrome;
 * the browser uses the real font through canvas measureText.
 */
export const estimateLineWidth = (line, size, family) => {
    if (family === FONT.code)
        return line.length * size * 0.6;
    let em = 0;
    for (const ch of line) {
        if (ch === " ")
            em += 0.3;
        else if ("il.,:;'|!`".includes(ch))
            em += 0.28;
        else if ("fjrtI()[]{}\"-".includes(ch))
            em += 0.38;
        else if ("mwMW@%".includes(ch))
            em += 0.82;
        else if (ch >= "A" && ch <= "Z")
            em += 0.62;
        else if (ch.charCodeAt(0) > 0x2e7f)
            em += 1;
        else
            em += 0.52;
    }
    return em * size * (family === FONT.sans ? 0.98 : 1);
};
/** Canvas measurement with the real Excalidraw fonts, or the estimate where there is no DOM. */
export function createLineMeasurer() {
    if (typeof document === "undefined")
        return estimateLineWidth;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx)
        return estimateLineWidth;
    const cache = new Map();
    // Widths taken with a fallback font are wrong; forget them once the real fonts arrive.
    document.fonts?.addEventListener?.("loadingdone", () => cache.clear());
    return (line, size, family) => {
        const key = `${family}|${size}|${line}`;
        let width = cache.get(key);
        if (width === undefined) {
            const font = cssFont(size, family);
            ctx.font = font;
            width = ctx.measureText(line).width;
            const ready = !document.fonts || document.fonts.check(font, line || "a");
            if (!ready)
                void document.fonts.load(font, line || "a").catch(() => []);
            else {
                if (cache.size > 5000)
                    cache.clear();
                cache.set(key, width);
            }
        }
        return width;
    };
}
/** Load the fonts before measuring, so the first layout already has the right widths. */
export async function loadFonts() {
    if (typeof document === "undefined" || !document.fonts)
        return;
    await Promise.all(Object.values(FONT).map((family) => document.fonts.load(cssFont(20, family)).catch(() => [])));
}
/** Wraps text to maxWidth (words first, then characters for long words) and measures it. */
export function layoutText(measure, raw, size, family, maxWidth = Infinity) {
    const lines = [];
    for (const paragraph of raw.replace(/\r/g, "").split("\n")) {
        if (measure(paragraph, size, family) <= maxWidth) {
            lines.push(paragraph);
            continue;
        }
        let current = "";
        const before = lines.length;
        for (const word of paragraph.split(/(\s+)/)) {
            if (!word)
                continue;
            if (/^\s+$/.test(word)) {
                // Keep indentation at the start of a paragraph, and spaces between words
                if (current || lines.length === before)
                    current += word;
                continue;
            }
            if (current.trim() && measure(current + word, size, family) > maxWidth) {
                lines.push(current.trimEnd());
                current = "";
            }
            if (measure(current + word, size, family) <= maxWidth) {
                current += word;
                continue;
            }
            // A single word wider than the line (current is empty here). Prose: cut it with an
            // ellipsis, a word is never split across lines. Code: break it by characters, so nothing
            // is hidden.
            if (family !== FONT.code) {
                let cut = word.length - 1;
                while (cut > 1 && measure(word.slice(0, cut) + "…", size, family) > maxWidth)
                    cut--;
                lines.push(word.slice(0, cut) + "…");
                continue;
            }
            let rest = word;
            while (measure(rest, size, family) > maxWidth && rest.length > 1) {
                let cut = rest.length - 1;
                while (cut > 1 && measure(rest.slice(0, cut), size, family) > maxWidth)
                    cut--;
                lines.push(rest.slice(0, cut));
                rest = rest.slice(cut);
            }
            current = rest;
        }
        if (current.trim() || lines.length === before)
            lines.push(current.trimEnd());
    }
    const width = Math.max(0, ...lines.map((l) => measure(l, size, family)));
    const height = lines.length * size * lineHeightOf(family);
    return { text: lines.join("\n"), lines, width: Math.ceil(width), height: Math.ceil(height) };
}
/** Cuts text to one line of maxWidth with an ellipsis. */
export function truncate(measure, raw, size, family, maxWidth) {
    const line = raw.replace(/\s+/g, " ");
    if (measure(line, size, family) <= maxWidth)
        return line;
    let cut = line.length;
    while (cut > 0 && measure(line.slice(0, cut) + "…", size, family) > maxWidth)
        cut--;
    return line.slice(0, cut).trimEnd() + "…";
}
