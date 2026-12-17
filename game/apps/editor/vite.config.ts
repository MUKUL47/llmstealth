import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const src = (name: string) => fileURLToPath(new URL(`../../packages/${name}/src/index.ts`, import.meta.url));
const PKGS = ["core", "schema", "content-base", "render-api", "render-canvas2d"];

export default defineConfig({
  base: "./",
  // Workspace packages resolve to their sources, as in apps/web, so the editor never runs a stale dist build.
  resolve: { alias: PKGS.map((name) => ({ find: new RegExp(`^@llmstealth/${name}$`), replacement: src(name) })) },
  server: { host: "127.0.0.1", port: 8831, strictPort: true, fs: { allow: ["../../.."] } },
  preview: { host: "127.0.0.1", port: 8831, strictPort: true },
  build: { target: "es2022", assetsInlineLimit: 0 },
});
