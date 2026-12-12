/**
 * Icons as native Excalidraw lines.
 *
 * The model writes lucide-style kebab-case names (that is what the standard library's prompt
 * asks for). They are mapped to Heroicons outline icons, whose SVG paths are stroked center
 * lines: each subpath is flattened to points and becomes one Excalidraw line element.
 */
import { HEROICONS } from "./heroicons.js";
/** Lucide names (and other common words) that differ from the Heroicons name. */
const ALIASES = {
    "circle-check": "check-circle",
    "check-circle-2": "check-circle",
    "circle-check-big": "check-circle",
    "circle-x": "x-circle",
    x: "x-mark",
    close: "x-mark",
    "circle-alert": "exclamation-circle",
    "alert-circle": "exclamation-circle",
    "triangle-alert": "exclamation-triangle",
    "alert-triangle": "exclamation-triangle",
    warning: "exclamation-triangle",
    info: "information-circle",
    "circle-help": "question-mark-circle",
    "help-circle": "question-mark-circle",
    help: "question-mark-circle",
    search: "magnifying-glass",
    settings: "cog-6-tooth",
    "settings-2": "adjustments-horizontal",
    "sliders-horizontal": "adjustments-horizontal",
    mail: "envelope",
    email: "envelope",
    "mail-open": "envelope-open",
    "message-circle": "chat-bubble-oval-left",
    "message-square": "chat-bubble-left",
    "messages-square": "chat-bubble-left-right",
    "trending-up": "arrow-trending-up",
    "trending-down": "arrow-trending-down",
    "bar-chart": "chart-bar",
    "bar-chart-2": "chart-bar",
    "bar-chart-3": "chart-bar",
    "chart-column": "chart-bar",
    "chart-no-axes-column": "chart-bar",
    "line-chart": "presentation-chart-line",
    "chart-line": "presentation-chart-line",
    activity: "presentation-chart-line",
    "pie-chart": "chart-pie",
    "dollar-sign": "currency-dollar",
    dollar: "currency-dollar",
    "euro-sign": "currency-euro",
    euro: "currency-euro",
    "pound-sterling": "currency-pound",
    "indian-rupee": "currency-rupee",
    "japanese-yen": "currency-yen",
    edit: "pencil-square",
    "edit-2": "pencil",
    "edit-3": "pencil",
    pen: "pencil",
    "square-pen": "pencil-square",
    "trash-2": "trash",
    delete: "trash",
    "external-link": "arrow-top-right-on-square",
    "log-out": "arrow-right-start-on-rectangle",
    "log-in": "arrow-left-end-on-rectangle",
    download: "arrow-down-tray",
    upload: "arrow-up-tray",
    "refresh-cw": "arrow-path",
    "refresh-ccw": "arrow-path",
    "rotate-cw": "arrow-path",
    "rotate-ccw": "arrow-uturn-left",
    undo: "arrow-uturn-left",
    redo: "arrow-uturn-right",
    menu: "bars-3",
    "more-horizontal": "ellipsis-horizontal",
    ellipsis: "ellipsis-horizontal",
    "more-vertical": "ellipsis-vertical",
    "ellipsis-vertical": "ellipsis-vertical",
    filter: "funnel",
    "list-filter": "funnel",
    list: "list-bullet",
    "list-ordered": "numbered-list",
    "layout-grid": "squares-2x2",
    grid: "squares-2x2",
    "layout-dashboard": "rectangle-group",
    layers: "square-3-stack-3d",
    copy: "document-duplicate",
    clipboard: "clipboard",
    file: "document",
    "file-text": "document-text",
    files: "document-duplicate",
    image: "photo",
    images: "photo",
    camera: "camera",
    video: "video-camera",
    mic: "microphone",
    phone: "phone",
    smartphone: "device-phone-mobile",
    tablet: "device-tablet",
    monitor: "computer-desktop",
    laptop: "computer-desktop",
    cpu: "cpu-chip",
    database: "circle-stack",
    server: "server",
    cloud: "cloud",
    wifi: "wifi",
    globe: "globe-alt",
    earth: "globe-americas",
    "map-pin": "map-pin",
    "map-pinned": "map-pin",
    location: "map-pin",
    navigation: "paper-airplane",
    send: "paper-airplane",
    home: "home",
    house: "home",
    building: "building-office",
    "building-2": "building-office-2",
    store: "building-storefront",
    "shopping-cart": "shopping-cart",
    cart: "shopping-cart",
    "shopping-bag": "shopping-bag",
    package: "cube",
    box: "cube",
    truck: "truck",
    car: "truck",
    plane: "paper-airplane",
    user: "user",
    "user-round": "user-circle",
    "circle-user": "user-circle",
    "user-circle": "user-circle",
    users: "users",
    "users-round": "user-group",
    "user-plus": "user-plus",
    "user-minus": "user-minus",
    lock: "lock-closed",
    unlock: "lock-open",
    "lock-open": "lock-open",
    key: "key",
    shield: "shield-check",
    "shield-check": "shield-check",
    "shield-alert": "shield-exclamation",
    eye: "eye",
    "eye-off": "eye-slash",
    bell: "bell",
    "bell-ring": "bell-alert",
    "bell-off": "bell-slash",
    calendar: "calendar",
    "calendar-days": "calendar-days",
    "calendar-range": "calendar-date-range",
    clock: "clock",
    timer: "clock",
    hourglass: "clock",
    star: "star",
    heart: "heart",
    "thumbs-up": "hand-thumb-up",
    "thumbs-down": "hand-thumb-down",
    flag: "flag",
    bookmark: "bookmark",
    tag: "tag",
    tags: "tag",
    ticket: "ticket",
    gift: "gift",
    trophy: "trophy",
    award: "trophy",
    medal: "trophy",
    zap: "bolt",
    bolt: "bolt",
    flame: "fire",
    fire: "fire",
    sun: "sun",
    moon: "moon",
    "cloud-rain": "cloud",
    "cloud-sun": "sun",
    umbrella: "cloud",
    thermometer: "beaker",
    droplet: "beaker",
    sparkles: "sparkles",
    sparkle: "sparkles",
    wand: "sparkles",
    "wand-sparkles": "sparkles",
    rocket: "rocket-launch",
    lightbulb: "light-bulb",
    "light-bulb": "light-bulb",
    brain: "light-bulb",
    book: "book-open",
    "book-open": "book-open",
    "graduation-cap": "academic-cap",
    school: "academic-cap",
    briefcase: "briefcase",
    wallet: "wallet",
    "credit-card": "credit-card",
    banknote: "banknotes",
    receipt: "receipt-percent",
    percent: "percent-badge",
    calculator: "calculator",
    scale: "scale",
    wrench: "wrench",
    hammer: "wrench-screwdriver",
    tool: "wrench-screwdriver",
    code: "code-bracket",
    "code-2": "code-bracket",
    terminal: "command-line",
    "square-terminal": "command-line",
    bug: "bug-ant",
    "git-branch": "share",
    share: "share",
    "share-2": "share",
    link: "link",
    "link-2": "link",
    paperclip: "paper-clip",
    printer: "printer",
    play: "play",
    pause: "pause",
    "circle-play": "play-circle",
    square: "stop",
    music: "musical-note",
    "volume-2": "speaker-wave",
    "volume-x": "speaker-x-mark",
    film: "film",
    tv: "tv",
    newspaper: "newspaper",
    rss: "rss",
    megaphone: "megaphone",
    inbox: "inbox",
    archive: "archive-box",
    folder: "folder",
    "folder-open": "folder-open",
    plus: "plus",
    "circle-plus": "plus-circle",
    "plus-circle": "plus-circle",
    minus: "minus",
    "circle-minus": "minus-circle",
    check: "check",
    "check-check": "check-badge",
    "badge-check": "check-badge",
    "arrow-right": "arrow-right",
    "arrow-left": "arrow-left",
    "arrow-up": "arrow-up",
    "arrow-down": "arrow-down",
    "arrow-up-right": "arrow-up-right",
    "arrow-down-right": "arrow-down-right",
    "chevron-right": "chevron-right",
    "chevron-left": "chevron-left",
    "chevron-down": "chevron-down",
    "chevron-up": "chevron-up",
    "chevrons-up-down": "chevron-up-down",
    maximize: "arrows-pointing-out",
    minimize: "arrows-pointing-in",
    "arrow-left-right": "arrows-right-left",
    "arrow-up-down": "arrows-up-down",
    power: "power",
    "log-out-2": "arrow-right-start-on-rectangle",
    smile: "face-smile",
    frown: "face-frown",
    "hand-heart": "heart",
    "heart-pulse": "heart",
    stethoscope: "heart",
    pill: "beaker",
    "flask-conical": "beaker",
    dna: "beaker",
    leaf: "sparkles",
    "tree-pine": "sparkles",
    dumbbell: "trophy",
    utensils: "cake",
    coffee: "cake",
    pizza: "cake",
    cake: "cake",
    bed: "home",
    hotel: "building-office",
    map: "map",
    compass: "globe-alt",
    target: "viewfinder-circle",
    crosshair: "viewfinder-circle",
    puzzle: "puzzle-piece",
    palette: "swatch",
    brush: "paint-brush",
    pipette: "eye-dropper",
    scissors: "scissors",
    qrcode: "qr-code",
    "qr-code": "qr-code",
    hash: "hashtag",
    "at-sign": "at-symbol",
    languages: "language",
    table: "table-cells",
    "table-2": "table-cells",
    columns: "view-columns",
    "columns-3": "view-columns",
    "panels-top-left": "window",
    "app-window": "window",
    "life-buoy": "lifebuoy",
    battery: "battery-50",
    "battery-full": "battery-100",
    signal: "signal",
    radio: "radio",
    fingerprint: "finger-print",
    "id-card": "identification",
    "contact-round": "identification",
    infinity: "arrow-path-rounded-square",
    "circle-dot": "stop-circle",
    circle: "stop-circle",
    "circle-slash": "no-symbol",
    ban: "no-symbol",
    "hand-coins": "banknotes",
    coins: "banknotes",
    "piggy-bank": "banknotes",
    landmark: "building-library",
    "chart-pie": "chart-pie",
    gauge: "presentation-chart-bar",
    "chart-area": "presentation-chart-line",
    "chart-spline": "presentation-chart-line",
    "chart-bar": "chart-bar",
    "chart-scatter": "presentation-chart-bar",
};
/** Topical fallbacks for the Icon `category` prop. */
const CATEGORY = {
    finance: "banknotes",
    money: "banknotes",
    weather: "sun",
    travel: "map",
    health: "heart",
    food: "cake",
    sports: "trophy",
    education: "academic-cap",
    communication: "chat-bubble-left",
    media: "photo",
    tech: "cpu-chip",
    technology: "cpu-chip",
    business: "briefcase",
    shopping: "shopping-cart",
    social: "users",
    status: "check-circle",
    navigation: "map-pin",
    data: "chart-bar",
};
/** The Heroicons name for a lucide-style name, or null. */
export function resolveIcon(name, category) {
    const raw = String(name ?? "")
        .trim()
        .toLowerCase()
        .replace(/[_\s]+/g, "-")
        .replace(/-icon$/, "");
    if (HEROICONS[raw])
        return raw;
    if (ALIASES[raw])
        return ALIASES[raw];
    const unnumbered = raw.replace(/-\d+$/, "");
    if (HEROICONS[unnumbered])
        return unnumbered;
    if (ALIASES[unnumbered])
        return ALIASES[unnumbered];
    // "circle-x" -> "x-circle" style flips
    const parts = raw.split("-");
    if (parts.length === 2 && HEROICONS[`${parts[1]}-${parts[0]}`])
        return `${parts[1]}-${parts[0]}`;
    // "circle-dollar-sign", "square-check": the frame shape is decoration
    const bare = raw.replace(/^(circle|square)-|-(circle|square)$/g, "");
    if (bare !== raw) {
        const inner = HEROICONS[bare] ? bare : ALIASES[bare];
        if (inner)
            return inner;
    }
    const cat = String(category ?? "").toLowerCase();
    if (CATEGORY[cat])
        return CATEGORY[cat];
    for (const part of parts)
        if (ALIASES[part] || HEROICONS[part])
            return ALIASES[part] ?? part;
    return null;
}
/** Flattens an SVG path (24x24 space) into polylines; each closed or open subpath is one list. */
export function flattenPath(d, steps = 10) {
    const tokens = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) ?? [];
    const out = [];
    let i = 0;
    let cmd = "";
    let cur = [0, 0];
    let start = [0, 0];
    let lastCtrl = null;
    let poly = [];
    const num = () => parseFloat(tokens[i++]);
    const isNum = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]);
    const flush = () => {
        if (poly.length > 1)
            out.push(poly);
        poly = [];
    };
    const lineTo = (p) => {
        if (!poly.length)
            poly.push(cur);
        poly.push(p);
        cur = p;
    };
    const cubic = (c1, c2, p) => {
        const p0 = cur;
        for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const u = 1 - t;
            lineTo([
                u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p[0],
                u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p[1],
            ]);
        }
        lastCtrl = c2;
    };
    const quad = (c, p) => {
        const p0 = cur;
        for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const u = 1 - t;
            lineTo([
                u * u * p0[0] + 2 * u * t * c[0] + t * t * p[0],
                u * u * p0[1] + 2 * u * t * c[1] + t * t * p[1],
            ]);
        }
        lastCtrl = c;
    };
    const arc = (rx, ry, rot, large, sweep, p) => {
        // Endpoint to center parameterization (SVG spec, appendix B.2.4)
        const [x1, y1] = cur;
        const [x2, y2] = p;
        if (!rx || !ry)
            return lineTo(p);
        const phi = (rot * Math.PI) / 180;
        const cos = Math.cos(phi);
        const sin = Math.sin(phi);
        const dx = (x1 - x2) / 2;
        const dy = (y1 - y2) / 2;
        const x1p = cos * dx + sin * dy;
        const y1p = -sin * dx + cos * dy;
        rx = Math.abs(rx);
        ry = Math.abs(ry);
        const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
        if (lambda > 1) {
            rx *= Math.sqrt(lambda);
            ry *= Math.sqrt(lambda);
        }
        const sign = large === sweep ? -1 : 1;
        const num2 = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
        const coef = sign * Math.sqrt(Math.max(0, num2 / (rx * rx * y1p * y1p + ry * ry * x1p * x1p)));
        const cxp = (coef * rx * y1p) / ry;
        const cyp = (-coef * ry * x1p) / rx;
        const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
        const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
        const angle = (ux, uy, vx, vy) => {
            const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
            return a;
        };
        const t1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
        let dt = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
        if (!sweep && dt > 0)
            dt -= 2 * Math.PI;
        if (sweep && dt < 0)
            dt += 2 * Math.PI;
        const n = Math.max(4, Math.ceil((Math.abs(dt) / (Math.PI / 2)) * steps));
        for (let s = 1; s <= n; s++) {
            const t = t1 + (dt * s) / n;
            lineTo([
                cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin,
                cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos,
            ]);
        }
        cur = p;
    };
    while (i < tokens.length) {
        if (!isNum())
            cmd = tokens[i++];
        const rel = cmd === cmd.toLowerCase();
        const at = (x, y) => (rel ? [cur[0] + x, cur[1] + y] : [x, y]);
        switch (cmd.toUpperCase()) {
            case "M": {
                flush();
                cur = at(num(), num());
                start = cur;
                // Further pairs after M are implicit L
                cmd = rel ? "l" : "L";
                lastCtrl = null;
                break;
            }
            case "L":
                lineTo(at(num(), num()));
                lastCtrl = null;
                break;
            case "H": {
                const x = num();
                lineTo([rel ? cur[0] + x : x, cur[1]]);
                lastCtrl = null;
                break;
            }
            case "V": {
                const y = num();
                lineTo([cur[0], rel ? cur[1] + y : y]);
                lastCtrl = null;
                break;
            }
            case "C": {
                const c1 = at(num(), num());
                const c2 = at(num(), num());
                cubic(c1, c2, at(num(), num()));
                break;
            }
            case "S": {
                const reflected = lastCtrl ? [2 * cur[0] - lastCtrl[0], 2 * cur[1] - lastCtrl[1]] : cur;
                const c2 = at(num(), num());
                cubic(reflected, c2, at(num(), num()));
                break;
            }
            case "Q": {
                const c = at(num(), num());
                quad(c, at(num(), num()));
                break;
            }
            case "T": {
                const reflected = lastCtrl ? [2 * cur[0] - lastCtrl[0], 2 * cur[1] - lastCtrl[1]] : cur;
                quad(reflected, at(num(), num()));
                break;
            }
            case "A": {
                const rx = num();
                const ry = num();
                const rot = num();
                const large = num();
                const sweep = num();
                arc(rx, ry, rot, large, sweep, at(num(), num()));
                lastCtrl = null;
                break;
            }
            case "Z":
                if (poly.length)
                    lineTo(start);
                flush();
                cur = start;
                lastCtrl = null;
                break;
            default:
                i++;
        }
    }
    flush();
    return out;
}
const cache = new Map();
/** Polylines of a Heroicon in a 24x24 box. */
export function iconPolylines(name) {
    let lines = cache.get(name);
    if (!lines) {
        lines = (HEROICONS[name] ?? []).flatMap((d) => flattenPath(d));
        cache.set(name, lines);
    }
    return lines;
}
