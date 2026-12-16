import type { Plugin } from "@llmstealth/core";
import furnitureBase from "./assets/furniture.base.json" with { type: "json" };
import table from "./assets/table.json" with { type: "json" };

// Core and schema are IO-free, so a content plugin hands over parsed JSON it already holds. Static JSON imports work
// unchanged in Node, tsc and Vite; the list is explicit because a glob needs a bundler (Vite can swap in
// import.meta.glob here later). A test compares this list with the assets/ folder so a new file cannot be forgotten.
export const assetFiles: Readonly<Record<string, unknown>> = {
  "assets/furniture.base.json": furnitureBase,
  "assets/table.json": table,
};

export const contentBasePlugin: Plugin = {
  manifest: {
    id: "content.base",
    version: "0.1.0",
    kind: "content",
    requires: { "base.core": "^0.1.0", "base.furniture": "^0.1.0" },
    provides: { assets: ["furniture.base", "table"] },
  },
  install: (ctx) => ctx.registerAssets(assetFiles),
};
