import type { Plugin } from "@llmstealth/core";
import { basePlugin, furniturePlugin } from "@llmstealth/gameplay-base";
import { describe, expect, it } from "vitest";
import { bootContent } from "../src/index.ts";

// Inline instead of content.base: this package does not depend on it.
const contentBasePlugin: Plugin = {
  manifest: { id: "content.base", version: "0.1.0", kind: "content", requires: { "base.core": "^0.1.0", "base.furniture": "^0.1.0" }, provides: { assets: ["furniture.base", "table"] } },
  install: (ctx) =>
    ctx.registerAssets({
      "a/furniture.base.json": { schemaVersion: 1, id: "furniture.base", components: { furniture: { height: 1 } }, editor: { placeable: false } },
      "a/table.json": { schemaVersion: 1, id: "table", extends: "furniture.base", components: { furniture: { height: 0.8 } }, editor: { palette: { group: "Furniture" } } },
    }),
};

const map = { seed: 1, floors: [{ id: 0, entities: [{ asset: "table", at: { x: 2, y: 3 }, rot: 0, id: "t" }] }] };

describe("bootContent", () => {
  it("installs, loads assets and spawns", () => {
    const b = bootContent(map, [basePlugin, furniturePlugin, contentBasePlugin]);
    expect(b.failed).toBeUndefined();
    expect(b.entities).toHaveLength(1);
    expect(b.registry?.get("table")?.chain).toEqual(["furniture.base"]);
  });

  it("reports the spawn stage when the profile lacks the asset", () => {
    const b = bootContent(map, [basePlugin]);
    expect(b.failed?.stage).toBe("spawn");
    expect(b.entities).toEqual([]);
  });

  it("reports the install stage on a missing requirement", () => {
    const b = bootContent(map, [basePlugin, contentBasePlugin]);
    expect(b.failed?.stage).toBe("install");
  });
});
