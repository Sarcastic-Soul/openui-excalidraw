/**
 * Demo: a prompt panel next to an Excalidraw canvas. Replay mode streams a saved .oui program
 * (no model call); live mode streams an answer from OpenUI Gateway through the demo server.
 *
 * URL params (for recordings and tests): ?program=support-desk&autoplay=1&speed=1
 */
import { Excalidraw } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ActionEvent } from "@openuidev/lang-core";
import { StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { renderOpenUIToExcalidraw, type OpenUIExcalidrawRenderer } from "../src";
import { live, replay } from "./stream";
import "./styles.css";
import { createDeskTools } from "./tools";

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[];
    __oui?: { renderer: OpenUIExcalidrawRenderer | null; api: ExcalidrawImperativeAPI | null; events: ActionEvent[]; done: boolean };
  }
}
window.EXCALIDRAW_ASSET_PATH = "/excalidraw-assets/";

const saved = import.meta.glob("./programs/*.oui", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const recorded = import.meta.glob("./recorded/*.oui", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const programs = Object.fromEntries(
  Object.entries({ ...saved, ...recorded }).map(([path, text]) => [path.split("/").pop()!.replace(/\.oui$/, ""), text]),
);
const nameOf = (path: string) => path.split("/").pop()!.replace(/\.oui$/, "");
/** Saved edit-mode replies, applied on top of the program of the same name. */
const patches = Object.fromEntries(
  Object.entries(import.meta.glob("./patches/*.oui", { query: "?raw", import: "default", eager: true }) as Record<string, string>).map(([path, text]) => [nameOf(path), text]),
);
const PROGRAM_LABELS: Record<string, string> = {
  "support-desk": "Support desk (query, filters, mutation)",
  "signup-form": "Signup form (every field, validation)",
  "trip-planner": "Trip planner (content, steps, pie)",
  counter: "Counter (state in 6 lines)",
  "live-crm": "CRM (a recorded live answer)",
  gallery: "Gallery (charts, data, choices)",
  showcase: "Showcase (cards, carousel, images)",
  "broken-answer": "An answer with mistakes",
};

const params = new URLSearchParams(location.search);

function Demo() {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<OpenUIExcalidrawRenderer | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [mode, setMode] = useState<"replay" | "live">(params.get("mode") === "live" ? "live" : "replay");
  const [program, setProgram] = useState(params.get("program") ?? "support-desk");
  const [prompt, setPrompt] = useState("A small CRM view: three KPI cards, a deals table and a stage filter");
  const [speed, setSpeed] = useState(Number(params.get("speed") ?? 1));
  const [streaming, setStreaming] = useState(false);
  const [interactive, setInteractive] = useState(true);
  const [source, setSource] = useState("");
  const [events, setEvents] = useState<ActionEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [liveReady, setLiveReady] = useState<boolean | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [drawn, setDrawn] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((s) => setLiveReady(!!s.live))
      .catch(() => setLiveReady(false));
  }, []);

  const run = useCallback(
    async (stream: (signal: AbortSignal) => AsyncGenerator<string>) => {
      if (!api) return;
      abortRef.current?.abort();
      const abort = new AbortController();
      abortRef.current = abort;
      rendererRef.current?.dispose({ removeElements: true });
      setEvents([]);
      setError(null);
      setIssues([]);
      setDrawn(null);
      const renderer = renderOpenUIToExcalidraw(api, {
        container: canvasRef.current,
        interactive,
        toolProvider: createDeskTools(),
        onAction: (event) => setEvents((list) => [event, ...list].slice(0, 8)),
        onError: (errors) => setIssues(errors.map((e) => `${e.code}${e.component ? ` ${e.component}` : ""}${e.statementId ? ` in ${e.statementId}` : ""}`)),
      });
      rendererRef.current = renderer;
      window.__oui = { renderer, api, events: [], done: false };
      setStreaming(true);
      let text = "";
      try {
        for await (text of stream(abort.signal)) {
          if (abort.signal.aborted) return;
          renderer.update(text, true);
          setSource(text);
        }
        renderer.update(text, false);
      } catch (e) {
        if (!abort.signal.aborted) {
          setError(e instanceof Error ? e.message : String(e));
          renderer.update(text, false);
        }
      } finally {
        if (abortRef.current === abort) {
          setStreaming(false);
          if (window.__oui) window.__oui.done = true;
        }
      }
    },
    [api, interactive],
  );

  const play = useCallback(() => {
    const text = programs[program] ?? "";
    setDrawn(program);
    void run((signal) => replay(text, speed, signal)).then(() => setDrawn(program));
  }, [program, speed, run]);

  /** Stream a saved edit-mode reply into the drawn answer (renderer.applyPatch). */
  const applyEdit = useCallback(async () => {
    const renderer = rendererRef.current;
    const patch = drawn ? patches[drawn] : undefined;
    if (!renderer || !patch) return;
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;
    setStreaming(true);
    if (window.__oui) window.__oui.done = false;
    let text = "";
    for await (text of replay(patch, speed, abort.signal)) {
      if (abort.signal.aborted) return;
      renderer.applyPatch(text, true);
      setSource(renderer.text ?? "");
    }
    renderer.applyPatch(text, false);
    setSource(renderer.text ?? "");
    setDrawn(null);
    setStreaming(false);
    if (window.__oui) window.__oui.done = true;
  }, [drawn, speed]);

  const generate = useCallback(() => void run((signal) => live(prompt, signal)), [prompt, run]);

  useEffect(() => {
    if (api && params.get("autoplay")) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  useEffect(() => {
    rendererRef.current?.setInteractive(interactive);
  }, [interactive]);

  useEffect(() => {
    if (window.__oui) window.__oui.events = events;
  }, [events]);

  const download = () => {
    const json = rendererRef.current?.toExcalidrawFile();
    if (!json) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    a.download = `${mode === "replay" ? program : "openui-live"}.excalidraw`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="shell">
      <aside className="panel">
        <header>
          <h1>OpenUI for Excalidraw</h1>
          <p>OpenUI Lang streams onto the canvas as real Excalidraw shapes. Click the drawn controls, or switch to edit mode and move, restyle and export them.</p>
        </header>

        <div className="segmented" role="tablist" aria-label="Source">
          <button role="tab" aria-selected={mode === "replay"} onClick={() => setMode("replay")}>
            Replay
          </button>
          <button role="tab" aria-selected={mode === "live"} onClick={() => setMode("live")}>
            Live
          </button>
        </div>

        {mode === "replay" ? (
          <section>
            <label htmlFor="program">Saved program</label>
            <select id="program" value={program} onChange={(e) => setProgram(e.target.value)}>
              {Object.keys(programs).map((name) => (
                <option key={name} value={name}>
                  {PROGRAM_LABELS[name] ?? name}
                </option>
              ))}
            </select>
            <label htmlFor="speed">Stream speed: {speed}x</label>
            <input id="speed" type="range" min={0.25} max={4} step={0.25} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
            <button className="primary" onClick={play} disabled={!api} data-testid="play">
              {streaming ? "Restart" : "Stream it"}
            </button>
            {drawn && patches[drawn] && !streaming && (
              <button onClick={applyEdit} data-testid="apply-edit">
                Stream an edit to this answer
              </button>
            )}
          </section>
        ) : (
          <section>
            <label htmlFor="prompt">Prompt</label>
            <textarea id="prompt" rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            <button className="primary" onClick={generate} disabled={!api || !liveReady} data-testid="generate">
              {streaming ? "Restart" : "Draw it"}
            </button>
            {liveReady === false && <p className="note">Live mode needs THESYS_API_KEY on the demo server (see README).</p>}
          </section>
        )}

        <section className="row">
          <label className="toggle">
            <input type="checkbox" checked={interactive} onChange={(e) => setInteractive(e.target.checked)} data-testid="interactive" />
            <span>{interactive ? "Use mode: clicks run the UI" : "Edit mode: plain Excalidraw"}</span>
          </label>
          <button onClick={download} disabled={!source}>
            Export .excalidraw
          </button>
        </section>

        {issues.length > 0 && !streaming && (
          <p className="note" data-testid="issues">
            onError: {issues.join("; ")}
          </p>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <section className="events">
          <h2>Actions sent to the host</h2>
          {events.length === 0 ? (
            <p className="note">Click a drawn button that talks to the assistant.</p>
          ) : (
            <ol data-testid="events">
              {events.map((e, i) => (
                <li key={i}>
                  <code>{e.type}</code> {e.humanFriendlyMessage}
                </li>
              ))}
            </ol>
          )}
        </section>

        <details className="source">
          <summary>OpenUI Lang ({source.length} chars)</summary>
          <pre>{source}</pre>
        </details>
      </aside>
      <main className="canvas" ref={canvasRef}>
        <Excalidraw excalidrawAPI={setApi} initialData={{ appState: { viewBackgroundColor: "#fdfcf9", currentItemFontFamily: 5 } }} />
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
