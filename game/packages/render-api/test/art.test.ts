import { describe, expect, it } from "vitest";
import { LAYER_IDS, artPackFrom, resolveDrawOrder, spriteLayer } from "../src/index.ts";
import { loadArtFiles, loadArtPack } from "../../../test-utils/art-pack.ts";

describe("draw order", () => {
  it("resolves the art pack's tokens.draw.order", () => {
    const pack = loadArtPack();
    expect(pack.order).toEqual(pack.tokens.draw.order);
    expect(pack.order[0]).toBe("bg");
    expect(pack.order.at(-1)).toBe("hud");
    // The approved order: light sits over floors and props, under walls; characters over cones; room labels are painted
    // on the floor, under walls and everything standing in the room (art pack, 2026-12-17).
    const at = (id: string) => pack.order.indexOf(id as never);
    expect(at("props.under")).toBeLessThan(at("light.multiply"));
    expect(at("light.screen")).toBeLessThan(at("blocks"));
    expect(at("cones")).toBeLessThan(at("characters"));
    expect(at("labels")).toBeLessThan(at("blocks"));
    expect(at("labels")).toBeLessThan(at("characters"));
  });

  it("accepts any permutation of the known layers", () => {
    const rev = [...LAYER_IDS].reverse();
    expect(resolveDrawOrder(rev)).toEqual({ ok: true, order: rev });
  });

  it("rejects unknown, duplicate and missing layers", () => {
    const res = resolveDrawOrder(["bg", "bg", "sparkles"]);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.errors).toContain('draw.order: layer "bg" listed twice');
    expect(res.errors).toContain('draw.order: unknown layer "sparkles"');
    expect(res.errors).toContain('draw.order: layer "hud" missing');
  });
});

describe("sprite layers from the manifest", () => {
  const pack = loadArtPack();
  const layerOf = (id: string) => spriteLayer(pack.entries.get(id), pack.tokens.draw.overLightTag);

  it("places every icon by category and tag only", () => {
    expect(layerOf("guard.basic")).toBe("characters");
    expect(layerOf("player.basic")).toBe("characters");
    expect(layerOf("door.locked")).toBe("doors");
    expect(layerOf("table.basic")).toBe("props.under");
    expect(layerOf("keycard.basic")).toBe("props.over");
    expect(layerOf("cabinet.hide")).toBe("props.over");
    expect(spriteLayer(undefined, "interactive")).toBe("props.under");
  });
});

describe("art pack loading", () => {
  it("loads the real pack: every manifest icon has a file and a drawer", () => {
    const pack = loadArtPack();
    expect([2, 3, 4]).toContain(pack.tokens.version);
    expect(pack.tokens.scale.tilePx).toBe(64);
    expect(pack.icons.size).toBe(pack.manifest.icons.length);
    expect(typeof pack.drawer?.drawIcon).toBe("function");
  });

  it("reports a missing icon file, a stray icon and a bad draw order together", () => {
    const f = loadArtFiles();
    const tokens = structuredClone(f.tokens) as { draw: { order: string[] } };
    tokens.draw.order = tokens.draw.order.filter((l) => l !== "edges");
    const icons = f.icons.filter((i) => (i as { id: string }).id !== "table.basic");
    icons.push({ id: "stray.icon", prims: [] });
    const res = artPackFrom({ ...f, tokens, icons });
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.errors).toEqual(
      expect.arrayContaining(['draw.order: layer "edges" missing', 'manifest: icon "table.basic" has no icon file', 'icon "stray.icon" is not in the manifest']),
    );
  });

  it("refuses tokens older than v2", () => {
    const f = loadArtFiles();
    const res = artPackFrom({ ...f, tokens: { ...(f.tokens as object), version: 1 } });
    expect(res).toEqual({ ok: false, errors: ["tokens: version 1, renderer v2 reads 2 to 4"] });
  });
});
