import { drawer, itemsOf } from "../core/draw.js";
const isNode = (v) => !!v && typeof v === "object" && v.type === "element";
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
/** Compact number labels: 1200 -> 1.2k. */
export function formatNumber(n) {
    const abs = Math.abs(n);
    const fmt = (v, s) => `${Math.round(v * 10) / 10}${s}`;
    if (abs >= 1e9)
        return fmt(n / 1e9, "B");
    if (abs >= 1e6)
        return fmt(n / 1e6, "M");
    if (abs >= 1e4)
        return fmt(n / 1e3, "k");
    return String(Math.round(n * 100) / 100);
}
/** Round axis bounds and a step that gives about `count` ticks. */
export function niceScale(min, max, count = 4) {
    if (min === max) {
        max = min === 0 ? 1 : min + Math.abs(min);
        min = Math.min(0, min);
    }
    const raw = (max - min) / count;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
    return { min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step, step };
}
function seriesOf(d, series) {
    return itemsOf(series)
        .filter(isNode)
        .map((s, i) => ({
        name: String(s.props.category ?? s.props.name ?? `Series ${i + 1}`),
        values: itemsOf(s.props.values).map(num),
        tone: d.theme.series[i % d.theme.series.length],
    }));
}
/** A row of colored swatches with names. */
function legend(d, part, entries, box) {
    let x = box.x;
    let y = box.y;
    const size = d.theme.size.tiny;
    entries.forEach((e, i) => {
        const w = d.measure(e.label, { size, oneLine: true }).width + 22;
        if (x > box.x && x + w > box.x + box.width) {
            x = box.x;
            y += 20;
        }
        d.rect(`${part}${i}`, x, y + 2, 12, 12, { strokeColor: e.tone.stroke, backgroundColor: e.tone.fill, fillStyle: "solid", roughness: 0 });
        d.text(`${part}${i}.t`, x + 17, y, w, e.label, { size, color: d.theme.muted, oneLine: true });
        x += w + 10;
    });
    return entries.length ? y + 18 - box.y : 0;
}
/** Axes, grid lines and tick labels for a vertical value axis. Returns the plot area. */
function valueAxes(d, box, height, lo, hi, xLabel, yLabel) {
    const scale = niceScale(lo, hi);
    const size = d.theme.size.tiny;
    const ticks = [];
    for (let v = scale.min; v <= scale.max + scale.step / 2; v += scale.step)
        ticks.push(Math.round(v * 1e6) / 1e6);
    const labelWidth = Math.max(...ticks.map((t) => d.measure(formatNumber(t), { size }).width));
    // The y-axis title sits above the axis, read left to right.
    const yTitle = yLabel ? 20 : 0;
    const left = box.x + labelWidth + 8;
    const bottom = 24 + (xLabel ? 20 : 0);
    const plot = {
        left,
        top: box.y + 6 + yTitle,
        width: box.x + box.width - left,
        height: height - bottom - 6 - yTitle,
        y: (v) => plot.top + plot.height - ((v - scale.min) / (scale.max - scale.min)) * plot.height,
    };
    ticks.forEach((t, i) => {
        const ty = plot.y(t);
        d.text(`yt${i}`, box.x, ty - 8, labelWidth, formatNumber(t), { size, color: d.theme.muted, align: "right" });
        if (t !== scale.min)
            d.line(`grid${i}`, left, ty, [[0, 0], [plot.width, 0]], { strokeColor: d.theme.faint, strokeStyle: "dashed", roughness: 0 });
    });
    d.line("axis", left, plot.top, [[0, 0], [0, plot.height], [plot.width, plot.height]], { strokeColor: d.theme.rule });
    if (xLabel)
        d.text("xl", left, box.y + height - 18, plot.width, xLabel, { size, color: d.theme.muted, align: "center" });
    if (yLabel)
        d.text("yl", box.x, box.y, box.width, yLabel, { size, color: d.theme.muted, oneLine: true });
    return plot;
}
/** Category labels under the plot, thinned out when they would overlap. */
function categoryLabels(d, labels, plot, slot) {
    const size = d.theme.size.tiny;
    const widest = Math.max(1, ...labels.map((l) => d.measure(l, { size, oneLine: true }).width));
    const every = Math.max(1, Math.ceil((widest + 6) / Math.max(1, slot)));
    labels.forEach((label, i) => {
        if (i % every)
            return;
        d.text(`xt${i}`, plot.left + slot * i - (slot * every - slot) / 2, plot.top + plot.height + 6, slot * every, label, {
            size,
            color: d.theme.muted,
            align: "center",
            oneLine: true,
        });
    });
}
function chartFrame(d, box, series, body) {
    return d.group("chart", () => {
        const top = series.length > 1 ? legend(d, "lg", series.map((s) => ({ label: s.name, tone: s.tone })), box) + 8 : 0;
        const h = body({ x: box.x, y: box.y + top, width: box.width });
        return { width: box.width, height: top + h };
    });
}
function barChart(d, p, box, horizontal) {
    const labels = itemsOf(p.labels).map(String);
    const series = seriesOf(d, p.series);
    const stacked = p.variant === "stacked";
    const n = Math.max(labels.length, ...series.map((s) => s.values.length), 0);
    return chartFrame(d, box, series, (b) => {
        const height = num(p.height) || (horizontal ? Math.max(160, n * (stacked ? 30 : 18 * series.length + 12) + 40) : 240);
        if (!n || !series.length)
            return 0;
        const totals = Array.from({ length: n }, (_, i) => series.reduce((sum, s) => sum + Math.max(0, s.values[i] ?? 0), 0));
        const all = series.flatMap((s) => s.values);
        const hi = stacked ? Math.max(...totals) : Math.max(0, ...all);
        const lo = Math.min(0, ...all);
        if (!horizontal) {
            const plot = valueAxes(d, b, height, lo, hi, p.xLabel, p.yLabel);
            const slot = plot.width / n;
            const showValues = n * (stacked ? 1 : series.length) <= 12;
            for (let i = 0; i < n; i++) {
                let base = 0;
                series.forEach((s, k) => {
                    const v = s.values[i] ?? 0;
                    const barW = stacked ? slot * 0.6 : (slot * 0.72) / series.length;
                    const x = plot.left + slot * i + (stacked ? slot * 0.2 : slot * 0.14 + barW * k);
                    const y0 = plot.y(stacked ? base : 0);
                    const y1 = plot.y(stacked ? base + v : v);
                    d.rect(`b${i}.${k}`, x, Math.min(y0, y1), Math.max(2, barW - 2), Math.max(1, Math.abs(y1 - y0)), {
                        strokeColor: s.tone.stroke,
                        backgroundColor: s.tone.fill,
                        fillStyle: d.theme.sketch.fill,
                    });
                    if (showValues && !stacked)
                        d.text(`v${i}.${k}`, x - 10, Math.min(y0, y1) - 16, barW + 18, formatNumber(v), { size: 11, color: d.theme.muted, align: "center" });
                    base += v;
                });
            }
            categoryLabels(d, labels, plot, slot);
            return height;
        }
        // Horizontal: categories down the side, values across
        const size = d.theme.size.tiny;
        const labelWidth = Math.min(b.width * 0.3, Math.max(...labels.map((l) => d.measure(l, { size, oneLine: true }).width), 20));
        const left = b.x + labelWidth + 10;
        const plotW = b.x + b.width - left - 40;
        const scale = niceScale(lo, hi);
        const xOf = (v) => left + ((v - scale.min) / (scale.max - scale.min)) * plotW;
        const bottom = 20 + (p.xLabel ? 18 : 0);
        const slot = (height - bottom) / n;
        for (let i = 0; i < n; i++) {
            d.text(`yl${i}`, b.x, b.y + slot * i + slot / 2 - 8, labelWidth, labels[i] ?? "", { size, color: d.theme.muted, align: "right", oneLine: true });
            let base = 0;
            series.forEach((s, k) => {
                const v = s.values[i] ?? 0;
                const barH = stacked ? slot * 0.6 : (slot * 0.7) / series.length;
                const y = b.y + slot * i + (stacked ? slot * 0.2 : slot * 0.15 + barH * k);
                const x0 = xOf(stacked ? base : 0);
                const x1 = xOf(stacked ? base + v : v);
                d.rect(`b${i}.${k}`, Math.min(x0, x1), y, Math.max(1, Math.abs(x1 - x0)), Math.max(2, barH - 2), {
                    strokeColor: s.tone.stroke,
                    backgroundColor: s.tone.fill,
                    fillStyle: d.theme.sketch.fill,
                });
                if (!stacked)
                    d.text(`v${i}.${k}`, Math.max(x0, x1) + 4, y + barH / 2 - 8, 40, formatNumber(v), { size: 11, color: d.theme.muted });
                base += v;
            });
        }
        d.line("axis", left, b.y, [[0, 0], [0, height - bottom], [plotW, height - bottom]], { strokeColor: d.theme.rule });
        for (let v = scale.min, t = 0; v <= scale.max + scale.step / 2; v += scale.step, t++)
            d.text(`xt${t}`, xOf(v) - 30, b.y + height - bottom + 4, 60, formatNumber(Math.round(v * 1e6) / 1e6), { size, color: d.theme.muted, align: "center" });
        if (p.xLabel)
            d.text("xlab", left, b.y + height - 16, plotW, p.xLabel, { size, color: d.theme.muted, align: "center" });
        return height;
    });
}
export const BarChart = drawer({ draw: (p, d, box) => barChart(d, p, box, false) });
export const HorizontalBarChart = drawer({ draw: (p, d, box) => barChart(d, p, box, true) });
function lineChart(d, p, box, area) {
    const labels = itemsOf(p.labels).map(String);
    const series = seriesOf(d, p.series);
    const n = Math.max(labels.length, ...series.map((s) => s.values.length), 0);
    return chartFrame(d, box, series, (b) => {
        const height = num(p.height) || 240;
        if (!n || !series.length)
            return 0;
        const all = series.flatMap((s) => s.values);
        const plot = valueAxes(d, b, height, Math.min(0, ...all), Math.max(...all), p.xLabel, p.yLabel);
        const slot = plot.width / n;
        const xOf = (i) => plot.left + slot * i + slot / 2;
        series.forEach((s, k) => {
            let pts = s.values.map((v, i) => [xOf(i), plot.y(v)]);
            if (p.variant === "step")
                pts = pts.flatMap((pt, i) => (i ? [[pt[0], pts[i - 1][1]], pt] : [pt]));
            if (pts.length < 2)
                pts = pts.length ? [pts[0], [pts[0][0] + 1, pts[0][1]]] : [];
            if (!pts.length)
                return;
            const [ox, oy] = pts[0];
            const rel = pts.map(([x, y]) => [x - ox, y - oy]);
            if (area) {
                const baseY = plot.y(Math.max(0, Math.min(...all)));
                const poly = [...rel, [rel[rel.length - 1][0], baseY - oy], [0, baseY - oy], [0, 0]];
                d.line(`area${k}`, ox, oy, poly, { strokeColor: "transparent", backgroundColor: s.tone.fill, fillStyle: d.theme.sketch.fill, opacity: 70 });
            }
            d.line(`line${k}`, ox, oy, rel, { strokeColor: s.tone.stroke, strokeWidth: 2, rounded: p.variant === "natural" });
            if (s.values.length <= 24)
                s.values.forEach((v, i) => d.ellipse(`dot${k}.${i}`, xOf(i) - 3.5, plot.y(v) - 3.5, 7, 7, {
                    strokeColor: s.tone.stroke,
                    backgroundColor: s.tone.stroke,
                    fillStyle: "solid",
                    roughness: 0,
                }));
        });
        categoryLabels(d, labels, plot, slot);
        return height;
    });
}
export const LineChart = drawer({ draw: (p, d, box) => lineChart(d, p, box, false) });
export const AreaChart = drawer({ draw: (p, d, box) => lineChart(d, p, box, true) });
export const RadarChart = drawer({
    draw: (p, d, box) => {
        const labels = itemsOf(p.labels).map(String);
        const series = seriesOf(d, p.series);
        return chartFrame(d, box, series, (b) => {
            const n = labels.length;
            if (n < 3)
                return 0;
            const size = Math.min(b.width, 320);
            const r = size / 2 - 40;
            const cx = b.x + b.width / 2;
            const cy = b.y + size / 2;
            const max = niceScale(0, Math.max(1, ...series.flatMap((s) => s.values))).max;
            const at = (i, f) => [
                Math.cos(-Math.PI / 2 + (2 * Math.PI * i) / n) * r * f,
                Math.sin(-Math.PI / 2 + (2 * Math.PI * i) / n) * r * f,
            ];
            for (const ring of [1 / 3, 2 / 3, 1]) {
                const pts = Array.from({ length: n + 1 }, (_, i) => at(i % n, ring));
                d.line(`ring${ring.toFixed(2)}`, cx, cy, pts, { strokeColor: d.theme.faint, roughness: 0 });
            }
            labels.forEach((label, i) => {
                const [x, y] = at(i, 1);
                d.line(`spoke${i}`, cx, cy, [[0, 0], [x, y]], { strokeColor: d.theme.faint, roughness: 0 });
                const [lx, ly] = at(i, 1.18);
                d.text(`lab${i}`, cx + lx - 50, cy + ly - 8, 100, label, { size: d.theme.size.tiny, color: d.theme.muted, align: "center", oneLine: true });
            });
            series.forEach((s, k) => {
                const pts = Array.from({ length: n + 1 }, (_, i) => at(i % n, Math.max(0, s.values[i % n] ?? 0) / max));
                d.line(`s${k}`, cx, cy, pts, {
                    strokeColor: s.tone.stroke,
                    backgroundColor: s.tone.fill,
                    fillStyle: d.theme.sketch.fill,
                    strokeWidth: 2,
                    opacity: 80,
                });
            });
            return size;
        });
    },
});
/** Points along an arc around (0, 0), angles in radians from 12 o'clock, clockwise. */
function arc(r, from, to) {
    const steps = Math.max(2, Math.ceil((Math.abs(to - from) / (Math.PI * 2)) * 48));
    return Array.from({ length: steps + 1 }, (_, i) => {
        const a = from + ((to - from) * i) / steps - Math.PI / 2;
        return [Math.cos(a) * r, Math.sin(a) * r];
    });
}
function slicesOf(p) {
    const labels = itemsOf(p.labels).map(String);
    // Also accept Slice(category, value) children, the library's data component
    const sliceNodes = itemsOf(p.values).filter(isNode);
    if (sliceNodes.length)
        return sliceNodes.map((s) => ({ label: String(s.props.category ?? ""), value: Math.max(0, num(s.props.value)) }));
    return itemsOf(p.values).map((v, i) => ({ label: labels[i] ?? `#${i + 1}`, value: Math.max(0, num(v)) }));
}
function sideLegend(d, entries, x, y, width, total) {
    entries.forEach((e, i) => {
        d.rect(`lg${i}`, x, y + i * 24 + 3, 12, 12, { strokeColor: e.tone.stroke, backgroundColor: e.tone.fill, fillStyle: "solid", roughness: 0 });
        const pct = total ? ` ${Math.round((e.value / total) * 100)}%` : "";
        d.text(`lg${i}.t`, x + 18, y + i * 24, width - 18, `${e.label}${pct}`, { size: d.theme.size.small, oneLine: true });
    });
    return entries.length * 24;
}
export const PieChart = drawer({
    draw: (p, d, box) => d.group("chart", () => {
        const slices = slicesOf(p);
        const total = slices.reduce((s, x) => s + x.value, 0);
        if (!slices.length)
            return { width: 0, height: 0 };
        const semi = p.appearance === "semiCircular";
        const size = Math.min(240, box.width * 0.5);
        const r = size / 2;
        const cx = box.x + r + 4;
        const cy = box.y + r + 4;
        const span = semi ? Math.PI : Math.PI * 2;
        const start = semi ? -Math.PI / 2 : 0;
        const inner = p.variant === "donut" ? r * 0.55 : 0;
        let a = start;
        const toned = slices.map((s, i) => ({ ...s, tone: d.theme.series[i % d.theme.series.length] }));
        toned.forEach((s, i) => {
            const sweep = total ? (s.value / total) * span : span / slices.length;
            if (sweep <= 0)
                return;
            const outer = arc(r, a, a + sweep);
            const pts = inner ? [...outer, ...arc(inner, a + sweep, a), outer[0]] : [[0, 0], ...outer, [0, 0]];
            d.line(`slice${i}`, cx, cy, pts, { strokeColor: s.tone.stroke, backgroundColor: s.tone.fill, fillStyle: d.theme.sketch.fill });
            a += sweep;
        });
        const legendH = sideLegend(d, toned, cx + r + 24, box.y + 8, box.width - size - 36, total);
        return { width: box.width, height: Math.max(semi ? r + 12 : size + 8, legendH + 8) };
    }),
});
export const RadialChart = drawer({
    draw: (p, d, box) => d.group("chart", () => {
        const slices = slicesOf(p);
        if (!slices.length)
            return { width: 0, height: 0 };
        const max = Math.max(1, ...slices.map((s) => s.value));
        const size = Math.min(240, box.width * 0.5);
        const cx = box.x + size / 2 + 4;
        const cy = box.y + size / 2 + 4;
        const ringGap = Math.min(18, (size / 2 - 20) / slices.length);
        const toned = slices.map((s, i) => ({ ...s, tone: d.theme.series[i % d.theme.series.length] }));
        toned.forEach((s, i) => {
            const r = size / 2 - i * ringGap - 6;
            d.line(`track${i}`, cx, cy, arc(r, 0, Math.PI * 2), { strokeColor: d.theme.faint, roughness: 0 });
            if (s.value > 0)
                d.line(`ring${i}`, cx, cy, arc(r, 0, (s.value / max) * Math.PI * 1.999), {
                    strokeColor: s.tone.stroke,
                    strokeWidth: 4,
                    roughness: 0,
                });
        });
        const legendH = sideLegend(d, toned, cx + size / 2 + 24, box.y + 8, box.width - size - 36, 0);
        return { width: box.width, height: Math.max(size + 8, legendH + 8) };
    }),
});
export const SingleStackedBarChart = drawer({
    draw: (p, d, box) => d.group("chart", () => {
        const slices = slicesOf(p);
        const total = slices.reduce((s, x) => s + x.value, 0);
        if (!slices.length)
            return { width: 0, height: 0 };
        let x = box.x;
        const toned = slices.map((s, i) => ({ ...s, tone: d.theme.series[i % d.theme.series.length] }));
        toned.forEach((s, i) => {
            const w = total ? (s.value / total) * box.width : box.width / slices.length;
            if (w > 0)
                d.rect(`seg${i}`, x, box.y, w, 28, { strokeColor: s.tone.stroke, backgroundColor: s.tone.fill, fillStyle: d.theme.sketch.fill });
            x += w;
        });
        const lh = legend(d, "lg", toned.map((s) => ({ label: `${s.label} ${total ? Math.round((s.value / total) * 100) : 0}%`, tone: s.tone })), { x: box.x, y: box.y + 38, width: box.width });
        return { width: box.width, height: 38 + lh };
    }),
});
export const ScatterChart = drawer({
    draw: (p, d, box) => {
        const sets = itemsOf(p.datasets)
            .filter(isNode)
            .map((s, i) => ({
            name: String(s.props.name ?? `Series ${i + 1}`),
            tone: d.theme.series[i % d.theme.series.length],
            points: itemsOf(s.props.points)
                .filter(isNode)
                .map((pt) => ({ x: num(pt.props.x), y: num(pt.props.y), z: pt.props.z == null ? null : num(pt.props.z) })),
            values: [],
        }));
        return chartFrame(d, box, sets, (b) => {
            const pts = sets.flatMap((s) => s.points);
            if (!pts.length)
                return 0;
            const height = 260;
            const plot = valueAxes(d, b, height, Math.min(0, ...pts.map((q) => q.y)), Math.max(...pts.map((q) => q.y)), p.xLabel, p.yLabel);
            const xs = niceScale(Math.min(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.x)));
            const xOf = (v) => plot.left + ((v - xs.min) / (xs.max - xs.min)) * plot.width;
            for (let v = xs.min, t = 0; v <= xs.max + xs.step / 2; v += xs.step, t++)
                d.text(`sx${t}`, xOf(v) - 30, plot.top + plot.height + 6, 60, formatNumber(Math.round(v * 1e6) / 1e6), {
                    size: d.theme.size.tiny,
                    color: d.theme.muted,
                    align: "center",
                });
            const zs = pts.map((q) => q.z ?? 0);
            const zMax = Math.max(1, ...zs);
            sets.forEach((s, k) => s.points.forEach((q, i) => {
                const r = q.z == null ? 5 : 4 + (q.z / zMax) * 10;
                d.ellipse(`pt${k}.${i}`, xOf(q.x) - r, plot.y(q.y) - r, r * 2, r * 2, {
                    strokeColor: s.tone.stroke,
                    backgroundColor: s.tone.fill,
                    fillStyle: "solid",
                });
            }));
            return height;
        });
    },
});
/** Data components (Series, Slice, Point, ScatterSeries) drawn on their own: a short summary. */
const dataSummary = (text) => drawer({ draw: (p, d, box) => d.text("t", box.x, box.y, box.width, text(p), { size: d.theme.size.small, color: d.theme.muted }) });
export const Series = dataSummary((p) => `${p.category ?? ""}: ${itemsOf(p.values).join(", ")}`);
export const Slice = dataSummary((p) => `${p.category ?? ""}: ${p.value ?? ""}`);
export const Point = dataSummary((p) => `(${p.x ?? ""}, ${p.y ?? ""}${p.z != null ? `, ${p.z}` : ""})`);
export const ScatterSeries = dataSummary((p) => `${p.name ?? ""}: ${itemsOf(p.points).length} points`);
