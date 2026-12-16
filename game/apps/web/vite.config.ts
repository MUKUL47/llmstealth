import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const pkg = (name: string) => fileURLToPath(new URL(`../../packages/${name}/src/index.ts`, import.meta.url));

export default defineConfig({
  // Relative asset URLs so dist/ works from any sub-path or a plain file server.
  base: "./",
  // Workspace packages resolve to their sources so edits hot-reload without a tsc watch.
  resolve: {
    alias: {
      "@llmstealth/core": pkg("core"),
      "@llmstealth/schema": pkg("schema"),
      "@llmstealth/gameplay-base": pkg("gameplay-base"),
      "@llmstealth/content-base": pkg("content-base"),
      "@llmstealth/plugins": pkg("plugins"),
      "@llmstealth/render-api": pkg("render-api"),
      "@llmstealth/render-canvas2d": pkg("render-canvas2d"),
      "@llmstealth/client": pkg("client"),
      "@llmstealth/senses": pkg("senses"),
    },
  },
  server: { host: "127.0.0.1", port: 8830, strictPort: true, fs: { allow: ["../../.."] } },
  preview: { host: "127.0.0.1", port: 8830, strictPort: true },
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
    rollupOptions: { input: { index: fileURLToPath(new URL("./index.html", import.meta.url)), demo: fileURLToPath(new URL("./demo.html", import.meta.url)) } },
  },
});
