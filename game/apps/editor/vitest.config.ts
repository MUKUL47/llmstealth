import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const PKGS = ["core", "schema", "content-base", "render-api", "render-canvas2d"];
const alias = Object.fromEntries(PKGS.map((p) => [`@llmstealth/${p}`, fileURLToPath(new URL(`../../packages/${p}/src/index.ts`, import.meta.url))]));

export default defineConfig({
  resolve: { alias },
  test: { root: fileURLToPath(new URL(".", import.meta.url)), include: ["test/**/*.test.ts"] },
});
