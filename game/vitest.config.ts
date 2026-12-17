import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const pkgs = ["core", "schema", "gameplay-base", "client", "render-api", "render-canvas2d", "content-base", "plugins", "input", "actions", "world-rules", "senses", "npc", "combat", "missions", "bots", "distractions", "audio", "shell", "director", "headless"];

// Tests must run the real sources, never a stale packages/*/dist build.
const alias = Object.fromEntries(
  pkgs.map((p) => [`@llmstealth/${p}`, fileURLToPath(new URL(`./packages/${p}/src/index.ts`, import.meta.url))]),
);

export default defineConfig({
  resolve: { alias },
  test: { include: ["packages/*/test/**/*.test.ts", "apps/web/test/**/*.test.ts"] },
});
