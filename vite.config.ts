import { cpSync, createReadStream, existsSync } from "node:fs";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { gatewayMiddleware } from "./demo/server/gateway.ts";

const root = import.meta.dirname;
/** Dev server port: PORT in the environment, default 5303. */
const port = Number(process.env.PORT ?? 5303);

/** Live mode route, with the system prompt built from this package's library. */
function liveMode(): Plugin {
  return {
    name: "openui-live-mode",
    configureServer(server) {
      const prompt = async () => {
        const mod = await server.ssrLoadModule(resolve(root, "src/library/standard.ts"));
        return mod.openuiExcalidrawLibrary.prompt(mod.standardPromptOptions) as string;
      };
      server.middlewares.use(gatewayMiddleware(root, prompt));
    },
  };
}

/** Serves Excalidraw's fonts locally (window.EXCALIDRAW_ASSET_PATH = "/excalidraw-assets/"). */
function excalidrawAssets(): Plugin {
  const dir = resolve(root, "node_modules/@excalidraw/excalidraw/dist/prod");
  return {
    name: "excalidraw-assets",
    configureServer(server) {
      server.middlewares.use("/excalidraw-assets", (req, res, next) => {
        const file = resolve(dir, `.${decodeURIComponent((req.url ?? "").split("?")[0])}`);
        if (!file.startsWith(dir) || !existsSync(file)) return next();
        res.setHeader("content-type", file.endsWith(".woff2") ? "font/woff2" : "application/octet-stream");
        createReadStream(file).pipe(res);
      });
    },
    writeBundle(options) {
      cpSync(resolve(dir, "fonts"), resolve(options.dir!, "excalidraw-assets/fonts"), { recursive: true });
    },
  };
}

export default defineConfig({
  root: "demo",
  plugins: [react(), liveMode(), excalidrawAssets()],
  // 127.0.0.1, not localhost: localhost can resolve to two addresses and Playwright then waits on the wrong one.
  server: { host: "127.0.0.1", port, strictPort: true, watch: { ignored: ["**/demo/recorded/**"] } },
  preview: { host: "127.0.0.1", port, strictPort: true },
  define: { "process.env.IS_PREACT": JSON.stringify("false") },
  build: { outDir: "../dist-demo", emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});
