import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const src = (name: string, file: string) => fileURLToPath(new URL(`../../packages/${name}/src/${file}`, import.meta.url));
const PKGS = ["audio", "core", "schema", "gameplay-base", "content-base", "plugins", "render-api", "render-canvas2d", "client", "senses", "input", "actions", "world-rules", "npc", "combat", "distractions", "missions", "director", "shell"];

export default defineConfig({
  // Relative asset URLs so dist/ works from any sub-path or a plain file server.
  base: "./",
  // Workspace packages resolve to their sources so edits hot-reload without a tsc watch.
  resolve: {
    alias: [
      // Subpaths first: the headless index pulls in Node file reads, the browser only takes the demo and play modules.
      { find: "@llmstealth/headless/demo", replacement: src("headless", "demo.ts") },
      { find: "@llmstealth/headless/play", replacement: src("headless", "play.ts") },
      { find: "@llmstealth/headless/level", replacement: src("headless", "level.ts") },
      { find: "@llmstealth/headless/checkpoint", replacement: src("headless", "checkpoint.ts") },
      ...PKGS.map((name) => ({ find: new RegExp(`^@llmstealth/${name}$`), replacement: src(name, "index.ts") })),
    ],
  },
  server: { host: "127.0.0.1", port: 8830, strictPort: true, fs: { allow: ["../../.."] } },
  preview: { host: "127.0.0.1", port: 8830, strictPort: true },
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
    rollupOptions: { input: { index: fileURLToPath(new URL("./index.html", import.meta.url)), demo: fileURLToPath(new URL("./demo.html", import.meta.url)) } },
  },
});
