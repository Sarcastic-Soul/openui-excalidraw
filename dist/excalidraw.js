import { fileIdOf } from "./core/draw.js";
import { finalizeElements } from "./core/scene.js";
import { cssFont, loadFonts } from "./core/text.js";
import { toExcalidrawFile } from "./file.js";
import { OpenUIScene } from "./scene.js";
/**
 * CaptureUpdateAction.NEVER: our writes stay out of the undo history. Written as the literal so
 * this module never loads the Excalidraw bundle at runtime (it also runs in Node).
 */
const NEVER = "NEVER";
const STYLE_KEYS = ["strokeColor", "backgroundColor", "fillStyle", "strokeWidth", "strokeStyle", "roughness", "opacity", "fontSize", "fontFamily", "roundness"];
const ownerOf = (el) => el.customData?.openui?.owner;
export function renderOpenUIToExcalidraw(api, options = {}) {
    const images = new Map();
    const scene = new OpenUIScene({
        ...options,
        imageStatus: (src) => images.get(src) ?? (options.loadImages === false ? "failed" : "pending"),
    });
    const owner = scene.id;
    const frameId = `${owner}:frame`;
    let interactive = options.interactive ?? true;
    let written = new Map();
    /** Every id this renderer has put on the canvas (an element may leave `written` and come back). */
    const drawnIds = new Set();
    const owns = (el) => drawnIds.has(el.id) && ownerOf(el) === owner;
    const overrides = new Map();
    let followedAt = 0;
    let disposed = false;
    const cleanups = [];
    // ─── Reading the user's edits back ───
    let frameDelta = { dx: 0, dy: 0 };
    /**
     * Before drawing: if the user moved the frame, the whole UI moves with it; if they resized it,
     * the UI is laid out again at the new width.
     */
    scene.beforeDraw = () => {
        const frame = api.getSceneElementsIncludingDeleted().find((el) => el.id === frameId);
        const mine = written.get(frameId);
        if (!frame || !mine || frame.isDeleted)
            return;
        const dx = frame.x - mine.x;
        const dy = frame.y - mine.y;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
            scene.origin = { x: scene.origin.x + dx, y: scene.origin.y + dy };
            frameDelta = { dx, dy };
        }
        if (Math.abs(frame.width - mine.width) > 2)
            scene.width = Math.max(240, frame.width);
    };
    function readEdits(current) {
        for (const [id, was] of written) {
            if (id === frameId)
                continue;
            const now = current.get(id);
            if (!now)
                continue;
            const edit = overrides.get(id) ?? { dx: 0, dy: 0 };
            if (now.isDeleted && !was.isDeleted)
                edit.deleted = true;
            const moved = { dx: now.x - (was.x + frameDelta.dx), dy: now.y - (was.y + frameDelta.dy) };
            // Excalidraw re-measures text when fonts load; centered text then shifts by half the
            // width change. That shift is not a move by the user.
            if (now.type === "text" && was.type === "text" && !now.containerId) {
                const factor = now.textAlign === "center" ? 0.5 : now.textAlign === "right" ? 1 : 0;
                moved.dx -= (was.width - now.width) * factor;
            }
            if (now.type === "text" && now.containerId)
                moved.dx = moved.dy = 0;
            if (Math.abs(moved.dx) > 0.5 || Math.abs(moved.dy) > 0.5) {
                edit.dx += moved.dx;
                edit.dy += moved.dy;
            }
            for (const key of STYLE_KEYS) {
                const a = now[key];
                const b = was[key];
                if (JSON.stringify(a) !== JSON.stringify(b))
                    (edit.style ??= {})[key] = a;
            }
            if (now.type === "text" && was.type === "text" && now.text !== was.text && !isField(now)) {
                edit.text = { text: now.text, originalText: now.originalText, width: now.width, height: now.height };
            }
            if (edit.deleted || edit.dx || edit.dy || edit.style || edit.text)
                overrides.set(id, edit);
        }
        frameDelta = { dx: 0, dy: 0 };
    }
    const isField = (el) => !!el.customData?.openui?.field;
    // ─── Writing the drawing ───
    function sync(result) {
        if (disposed)
            return;
        const all = api.getSceneElementsIncludingDeleted();
        const current = new Map();
        const foreign = [];
        // Ours are only the ids this renderer wrote. Copies the user makes (copy/paste, Alt-drag)
        // keep our customData but have new ids: they are the user's and are left alone.
        for (const el of all)
            (owns(el) ? current.set(el.id, el) : foreign.push(el));
        readEdits(current);
        const final = finalizeElements(result.elements, current, overrides, Date.now());
        // Copies: Excalidraw mutates its elements in place when the user edits them.
        written = new Map(final.map((el) => [el.id, { ...el }]));
        for (const el of final)
            drawnIds.add(el.id);
        api.updateScene({ elements: [...foreign, ...final], captureUpdate: NEVER });
        loadFiles(result);
        follow(final);
    }
    /**
     * Keeps the drawing in view while it streams: the frame fits the width (never above 100%),
     * and a drawing taller than the screen shows its newest part (the bottom) until it is done.
     */
    let followed = "no";
    function follow(final) {
        if (options.follow === false || !final.length || followed === "done")
            return;
        const streaming = !!scene.view?.isStreaming;
        const now = Date.now();
        if (followed === "streaming" && streaming && now - followedAt < 700)
            return;
        followedAt = now;
        followed = streaming ? "streaming" : "done";
        const frame = final.find((el) => el.id === frameId) ?? final[0];
        const s = api.getAppState();
        const margin = 32;
        const zoom = Math.max(0.3, Math.min(1, (s.width - margin * 2) / frame.width));
        const viewW = s.width / zoom;
        const viewH = s.height / zoom;
        const scrollX = (viewW - frame.width) / 2 - frame.x;
        const fits = frame.height + (margin * 2) / zoom <= viewH;
        const scrollY = fits
            ? (viewH - frame.height) / 2 - frame.y
            : streaming
                ? viewH - (frame.y + frame.height) - margin / zoom
                : -frame.y + 110 / zoom;
        api.updateScene({ appState: { zoom: { value: zoom }, scrollX, scrollY } });
    }
    // ─── Images: fetched into Excalidraw files ───
    function loadFiles(result) {
        if (options.loadImages === false)
            return;
        for (const { src, fileId } of result.files) {
            if (images.has(src))
                continue;
            images.set(src, "pending");
            fetchDataURL(src)
                .then(({ dataURL, mimeType }) => {
                api.addFiles([{ id: fileId, dataURL, mimeType, created: Date.now() }]);
                images.set(src, "loaded");
            })
                .catch(() => images.set(src, "failed"))
                .finally(() => scene.schedule());
        }
    }
    // ─── Field text edited with Excalidraw's own text editor ───
    let lastElements = null;
    /** A pointer is down on the page (the user may be in the middle of a resize). */
    let pointerHeld = false;
    /** The frame was resized: lay the UI out again at the new width once the pointer is up. */
    let resized = false;
    const reflowIfResized = () => {
        if (!resized || pointerHeld || disposed)
            return;
        resized = false;
        scene.schedule();
    };
    cleanups.push(api.onChange((elements) => {
        if (elements === lastElements || disposed)
            return;
        lastElements = elements;
        const frame = elements.find((el) => el.id === frameId);
        const mine = written.get(frameId);
        if (frame && mine && Math.abs(frame.width - mine.width) > 2 && Math.abs(frame.width - scene.width) > 2) {
            resized = true;
            reflowIfResized();
        }
        for (const el of elements) {
            if (el.type !== "text" || !owns(el) || !isField(el))
                continue;
            const was = written.get(el.id);
            if (!was || was.type !== "text" || was.text === el.text)
                continue;
            const hit = scene.result?.hits.find((h) => h.elementId === el.id);
            if (hit?.kind === "text") {
                written.set(el.id, { ...el });
                hit.set(el.originalText ?? el.text);
            }
        }
    }));
    // ─── Clicks on drawn controls ───
    /** The element around the canvas that was clicked: where text boxes go. */
    let host = options.container ?? null;
    let editor = null;
    function scenePoint(e) {
        const s = api.getAppState();
        return { x: (e.clientX - s.offsetLeft) / s.zoom.value - s.scrollX, y: (e.clientY - s.offsetTop) / s.zoom.value - s.scrollY };
    }
    /** Whether a pointer event is on this renderer's canvas (not another Excalidraw on the page). */
    function onOurCanvas(e) {
        const target = e.target;
        if (!(target instanceof HTMLCanvasElement))
            return null;
        const root = target.closest(".excalidraw");
        if (!root)
            return null;
        if (options.container)
            return options.container.contains(target) ? options.container : null;
        const s = api.getAppState();
        const inside = e.clientX >= s.offsetLeft && e.clientX <= s.offsetLeft + s.width && e.clientY >= s.offsetTop && e.clientY <= s.offsetTop + s.height;
        return inside ? root : null;
    }
    function hitUnder(e) {
        if (!interactive || disposed)
            return null;
        const around = onOurCanvas(e);
        if (!around)
            return null;
        if (api.getAppState().activeTool.type !== "selection")
            return null;
        host = around;
        const p = scenePoint(e);
        const elements = api.getSceneElements();
        // Something of the user's on top of a drawn control (a sticky note, a pasted copy) takes the
        // click. Outlines (an unfilled box drawn around a part, arrows, lines) do not.
        for (let i = elements.length - 1; i >= 0; i--) {
            const el = elements[i];
            if (p.x < el.x || p.y < el.y || p.x > el.x + el.width || p.y > el.y + el.height)
                continue;
            if (owns(el))
                break;
            const solid = el.type === "text" || el.type === "image" || ((el.type === "rectangle" || el.type === "ellipse" || el.type === "diamond") && el.backgroundColor !== "transparent");
            if (solid)
                return null;
        }
        return scene.hitAt(p.x, p.y, elements);
    }
    function onPointerDown(e) {
        if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey)
            return;
        const found = hitUnder(e);
        if (!found)
            return;
        // Ours: Excalidraw does not select or drag it.
        e.stopPropagation();
        e.preventDefault();
        editor?.close(true);
        const { hit, el } = found;
        if (hit.kind === "text") {
            editor = openEditor(hit, el);
            return;
        }
        hit.run({ fx: found.fx, fy: found.fy });
        if (hit.drag) {
            const move = (ev) => {
                const p = scenePoint(ev);
                const cur = api.getSceneElements().find((x) => x.id === el.id) ?? el;
                const run = scene.result?.hits.find((h) => h.elementId === el.id);
                if (run?.kind === "press")
                    run.run({ fx: (p.x - cur.x) / (cur.width || 1), fy: (p.y - cur.y) / (cur.height || 1) });
            };
            const up = () => {
                window.removeEventListener("pointermove", move, true);
                window.removeEventListener("pointerup", up, true);
            };
            window.addEventListener("pointermove", move, true);
            window.addEventListener("pointerup", up, true);
        }
    }
    let hovering = false;
    function onPointerMove(e) {
        if (e.buttons)
            return;
        const over = !!hitUnder(e);
        if (over)
            requestAnimationFrame(() => api.setCursor("pointer"));
        else if (hovering)
            api.resetCursor();
        hovering = over;
    }
    function openEditor(hit, el) {
        const input = document.createElement(hit.multiline ? "textarea" : "input");
        if (input instanceof HTMLInputElement)
            input.type = hit.inputType ?? "text";
        input.value = hit.value;
        input.placeholder = hit.placeholder ?? "";
        input.className = "openui-excalidraw-editor";
        input.setAttribute("data-openui-field", hit.statementId ?? hit.key);
        // Sits exactly over the drawn field; follows the canvas when it scrolls or zooms.
        const place = () => {
            const s = api.getAppState();
            const zoom = s.zoom.value;
            Object.assign(input.style, {
                left: `${(el.x + s.scrollX) * zoom + s.offsetLeft}px`,
                top: `${(el.y + s.scrollY) * zoom + s.offsetTop}px`,
                width: `${el.width * zoom}px`,
                height: `${el.height * zoom}px`,
                font: cssFont(hit.fontSize * zoom, hit.fontFamily),
                padding: `${8 * zoom}px ${11 * zoom}px`,
                border: `${2 * zoom}px solid #1971c2`,
                borderRadius: `${8 * zoom}px`,
            });
        };
        Object.assign(input.style, {
            position: "fixed",
            boxSizing: "border-box",
            background: "#ffffff",
            color: "#1e1e1e",
            outline: "none",
            zIndex: "10",
            resize: "none",
        });
        place();
        const unsubscribe = api.onScrollChange(place);
        const original = hit.value;
        let closed = false;
        const close = (commit) => {
            if (closed)
                return;
            closed = true;
            if (!commit && input.value !== original)
                hit.set(original);
            unsubscribe();
            input.remove();
            if (editor?.close === close)
                editor = null;
        };
        input.addEventListener("input", () => hit.set(input.value));
        input.addEventListener("keydown", (event) => {
            const ev = event;
            ev.stopPropagation();
            if (ev.key === "Escape")
                close(false);
            if (ev.key === "Enter" && !hit.multiline)
                close(true);
        });
        input.addEventListener("blur", () => close(true));
        (host ?? document.body).appendChild(input);
        input.focus();
        return { close };
    }
    // Capture phase on the document: runs before Excalidraw's own handlers, and works even when
    // the renderer is created before the canvas is mounted.
    if (typeof document !== "undefined") {
        const down = () => (pointerHeld = true);
        const up = () => {
            pointerHeld = false;
            // Excalidraw's own pointerup handler runs first; then the final frame width is in.
            setTimeout(reflowIfResized, 0);
        };
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("pointermove", onPointerMove, true);
        document.addEventListener("pointerdown", down, true);
        document.addEventListener("pointerup", up, true);
        cleanups.push(() => {
            document.removeEventListener("pointerdown", onPointerDown, true);
            document.removeEventListener("pointermove", onPointerMove, true);
            document.removeEventListener("pointerdown", down, true);
            document.removeEventListener("pointerup", up, true);
        });
    }
    scene.onDraw = sync;
    // Re-measure once the Excalidraw fonts are in (and whenever another font face arrives).
    loadFonts().then(() => !disposed && scene.result && scene.schedule());
    if (typeof document !== "undefined" && document.fonts?.addEventListener) {
        const remeasure = () => !disposed && scene.result && scene.schedule();
        document.fonts.addEventListener("loadingdone", remeasure);
        cleanups.push(() => document.fonts.removeEventListener("loadingdone", remeasure));
    }
    return {
        update: (text, isStreaming) => {
            if (!disposed)
                scene.update(text, isStreaming);
        },
        applyPatch: (patch, isStreaming = false) => {
            if (!disposed)
                scene.applyPatch(patch, isStreaming);
        },
        get text() {
            return scene.text;
        },
        setInteractive(on) {
            interactive = on;
            if (!on)
                editor?.close(true);
        },
        get interactive() {
            return interactive;
        },
        scene,
        getElements: () => api.getSceneElements().filter(owns),
        toExcalidrawFile(onlyOpenUI = false) {
            const elements = api.getSceneElements().filter((el) => !onlyOpenUI || owns(el));
            const used = new Set(elements.map((el) => el.fileId).filter(Boolean));
            const files = Object.fromEntries(Object.entries(api.getFiles()).filter(([id]) => used.has(id)));
            return toExcalidrawFile(elements, files, { viewBackgroundColor: api.getAppState().viewBackgroundColor });
        },
        dispose({ removeElements = false } = {}) {
            if (disposed)
                return;
            disposed = true;
            editor?.close(true);
            for (const fn of cleanups)
                fn();
            scene.dispose();
            if (removeElements)
                api.updateScene({
                    elements: api.getSceneElementsIncludingDeleted().filter((el) => !owns(el)),
                    captureUpdate: NEVER,
                });
        },
    };
}
async function fetchDataURL(src) {
    const res = await fetch(src);
    if (!res.ok)
        throw new Error(`image ${res.status}`);
    const blob = await res.blob();
    if (!blob.type.startsWith("image/"))
        throw new Error("not an image");
    const dataURL = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
    return { dataURL: dataURL, mimeType: blob.type };
}
export { fileIdOf };
