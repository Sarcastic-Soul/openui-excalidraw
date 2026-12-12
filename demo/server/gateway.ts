/**
 * Live mode: a tiny server route that streams an OpenUI Gateway answer to the browser.
 * The API key stays in this Node process; the browser only sees OpenUI Lang text.
 *
 * Key lookup: THESYS_API_KEY in the environment, else in the file named by OPENUI_ENV_FILE
 * (default: .env in the project root). Only that one variable is read from the file.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";

const GATEWAY = "https://api.thesys.dev/v1/chat/completions";
const MODEL = process.env.OPENUI_MODEL ?? "google/gemini-4-hydrogen-free";

function apiKey(root: string): string | null {
  if (process.env.THESYS_API_KEY) return process.env.THESYS_API_KEY;
  const file = resolve(root, process.env.OPENUI_ENV_FILE ?? ".env");
  if (!existsSync(file)) return null;
  const line = readFileSync(file, "utf8")
    .split("\n")
    .find((l) => l.trim().startsWith("THESYS_API_KEY="));
  return line ? line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "") || null : null;
}

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

/** POST /api/generate { prompt, messages? } -> text/plain stream of OpenUI Lang. */
export function gatewayMiddleware(root: string, systemPrompt: () => Promise<string>) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url === "/api/status") {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ live: !!apiKey(root), model: MODEL }));
      return;
    }
    if (req.url !== "/api/generate" || req.method !== "POST") return next();
    const key = apiKey(root);
    if (!key) {
      res.statusCode = 503;
      res.end(JSON.stringify({ error: { type: "no_key", message: "THESYS_API_KEY is not set for the demo server." } }));
      return;
    }
    try {
      const { prompt, messages = [] } = (await body(req)) as { prompt?: string; messages?: { role: string; content: string }[] };
      const upstream = await fetch(GATEWAY, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: MODEL,
          stream: true,
          messages: [{ role: "system", content: await systemPrompt() }, ...messages, { role: "user", content: String(prompt ?? "") }],
        }),
      });
      if (!upstream.ok || !upstream.body) {
        res.statusCode = upstream.status || 502;
        res.setHeader("content-type", "application/json");
        res.end(await upstream.text());
        return;
      }
      res.setHeader("content-type", "text/plain; charset=utf-8");
      res.setHeader("cache-control", "no-cache");
      let full = "";
      let buffer = "";
      const decoder = new TextDecoder();
      for await (const chunk of upstream.body as unknown as AsyncIterable<Uint8Array>) {
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (!data || data === "[DONE]") continue;
          const event = JSON.parse(data);
          if (event.error) {
            // Shown to the user as is (the message says which limit and where to fix it).
            res.write(`\n\n// Gateway error (${event.error.type ?? event.error.code}): ${event.error.message}\n`);
            continue;
          }
          const delta = event.choices?.[0]?.delta?.content;
          if (delta) {
            full += delta;
            res.write(delta);
          }
        }
      }
      res.end();
      // Keep every live answer so it can be replayed without another model call.
      const dir = resolve(root, "demo/recorded");
      mkdirSync(dir, { recursive: true });
      writeFileSync(resolve(dir, `live-${Date.now()}.oui`), `// prompt: ${String(prompt ?? "").replace(/\n/g, " ")}\n${full}`);
    } catch (error) {
      if (!res.headersSent) res.statusCode = 502;
      res.end(`\n// Demo server error: ${error instanceof Error ? error.message : String(error)}\n`);
    }
  };
}
