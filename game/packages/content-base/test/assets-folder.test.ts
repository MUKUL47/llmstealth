import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { assetFiles, contentBasePlugin } from "../src/index.ts";

describe("content-base", () => {
  it("exports every JSON file in src/assets and nothing else", () => {
    const dir = fileURLToPath(new URL("../src/assets", import.meta.url));
    const onDisk = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => `assets/${f}`).sort();
    expect(Object.keys(assetFiles).sort()).toEqual(onDisk);
  });

  it("declares exactly the asset ids its files define", () => {
    const ids = Object.values(assetFiles).map((f) => (f as { id: string }).id).sort();
    expect([...contentBasePlugin.manifest.provides!.assets!].sort()).toEqual(ids);
  });
});
