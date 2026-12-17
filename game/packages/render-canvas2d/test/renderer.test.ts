import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMap } from "@llmstealth/schema";
import { RESERVED_LAYERS, cameraTransform, type ArtPack, type Camera, type EntityView, type Frame, type IconDrawer, type LayerId, type Viewport } from "@llmstealth/render-api";
import { GeometryCache, buildFloorGeometry, drawFrame, layerHasDrawer, type Canvas2DOverlay } from "../src/index.ts";
import { loadArtPack } from "../../../test-utils/art-pack.ts";
import { GAME_ROOT, readJson } from "../../../test-utils/fixtures.ts";
import { fakeCtx } from "../../../test-utils/fake-ctx.ts";

const map = parseMap(readJson(join(GAME_ROOT, "maps", "test-map.json")));
const floor = map.floors[0]!;
const real = loadArtPack();
const vp: Viewport = { w: 1280, h: 720, dpr: 2 };
const camera: Camera = { x: 20.3, y: 12.7, zoom: real.tokens.scale.tilePx };

// The test map's own entities (door, crate, guard) plus one of each remaining sprite class.
const ents: EntityView[] = [
  ...(floor.entities ?? []).map((e, i) => ({ id: i + 1, x: e.at.x + 0.5, y: e.at.y + 0.5, floor: floor.id, rot: e.rot, sprite: `${e.asset}` })),
  { id: 10, x: 8, y: 6, floor: floor.id, rot: 0, sprite: "table.basic" },
  { id: 11, x: 14, y: 18, floor: floor.id, rot: 90, sprite: "keycard.basic" },
  { id: 12, x: 12, y: 25, floor: floor.id, rot: 0, sprite: "player.basic" },
  { id: 13, x: 5, y: 5, floor: floor.id, rot: 0, sprite: "no.such.icon" },
  { id: 14, x: 6, y: 6, floor: floor.id + 1, rot: 0, sprite: "table.basic" },
];
const frame = (overlays: Canvas2DOverlay[] = []): Frame => ({ view: { tick: 3, map, entities: ents }, camera, alpha: 0.5, time: 1.25, overlays });

function spyPack(): { pack: ArtPack; drawn: string[] } {
  const drawn: string[] = [];
  const drawer: IconDrawer = { drawIcon: (_c, icon) => void drawn.push(icon.id) };
  return { pack: { ...real, drawer }, drawn };
}

describe("canvas2d renderer on the test map", () => {
  it("clears the screen in device pixels first, then draws the world through the snapped camera", () => {
    const { ctx, calls } = fakeCtx();
    drawFrame(ctx, real, frame(), vp, new GeometryCache());
    const firstFill = calls.findIndex((c) => c.op === "fillRect");
    expect(calls[firstFill]!.args).toEqual([0, 0, 2560, 1440]);
    expect(calls.slice(0, firstFill).filter((c) => c.op === "=fillStyle").at(-1)!.args[0]).toBe(real.tokens.colors.bg);
    const t = cameraTransform(camera, vp);
    expect(calls.some((c) => c.op === "setTransform" && c.args.join() === [t.scale, 0, 0, t.scale, t.ox, t.oy].join())).toBe(true);
    expect(t.scale).toBe(128);
  });

  it("draws every block, rim, edge run and room label", () => {
    const { ctx, calls } = fakeCtx();
    drawFrame(ctx, real, frame(), vp, new GeometryCache());
    const geo = buildFloorGeometry(map, floor, real.tokens);
    expect(geo.blocks.length).toBeGreaterThan(0);
    expect(geo.rims.length).toBeGreaterThan(0);
    const fills = calls.filter((c) => c.op === "fillRect").map((c) => c.args.join());
    for (const b of geo.blocks) expect(fills).toContain(b.join());
    for (const r of geo.rims) expect(fills).toContain(r.join());
    const { bleed: b, coreInset: k } = real.tokens.structure.edge;
    for (const { rect: [x, y, w, h], blocks } of geo.edgeBands) {
      // Glass (blocks movement only) is drawn by its own pass, not as a wall band.
      if (blocks === "move") continue;
      expect(fills).toContain([x - b, y - b, w + 2 * b, h + 2 * b].join());
      if (blocks === "both") expect(fills).toContain([x + k, y + k, w - 2 * k, h - 2 * k].join());
    }
    const texts = calls.filter((c) => c.op === "fillText").map((c) => c.args[0]);
    for (const r of floor.rooms) expect(texts).toContain(r.label.toUpperCase());
  });

  it("tints each zone by its kind, falling back to the floor colour for a kind with no token", () => {
    const geo = buildFloorGeometry(map, floor, real.tokens);
    expect(geo.areas.map((a) => a.kind)).toEqual(floor.zones!.map((z) => z.kind ?? z.id));
    for (const a of geo.areas) expect(a.tint).toBe(real.tokens.colors[`room.${a.kind}`] ?? real.tokens.colors.floor);
  });

  it("edge bands are the collision size: thickness 0.125 centred on the line, ends +0.0625", () => {
    const geo = buildFloorGeometry(map, floor, real.tokens);
    const e = floor.edges![0]!;
    const band = geo.edgeBands[0]!.rect;
    if (e.axis === "h") expect(band).toEqual([e.x - 0.0625, e.y - 0.0625, e.len + 0.125, 0.125]);
    else expect(band).toEqual([e.x - 0.0625, e.y - 0.0625, 0.125, e.len + 0.125]);
  });

  it("draws sprites by layer: props under, doors, props over, then characters; other floors skipped", () => {
    const { pack, drawn } = spyPack();
    drawFrame(fakeCtx().ctx, pack, frame(), vp, new GeometryCache());
    // Class badges are drawn as small icons right after the item they mark.
    expect(drawn.filter((d) => !d.startsWith("badge."))).toEqual(["crate.small", "table.basic", "door.basic", "keycard.basic", "guard.basic", "player.basic"]);
    expect(drawn[drawn.indexOf("keycard.basic") + 1]).toBe("badge.key");
  });

  it("draws a dashed placeholder for an unknown sprite", () => {
    const { ctx, calls } = fakeCtx();
    drawFrame(ctx, real, frame(), vp, new GeometryCache());
    expect(calls.some((c) => c.op === "strokeRect" && c.args.join() === "4.5,4.5,1,1")).toBe(true);
    expect(calls.some((c) => c.op === "setLineDash" && c.args.join() === "0.2,0.2")).toBe(true);
  });

  it("runs overlays in their layer, world layers in tiles and the hud in CSS px", () => {
    const { ctx, calls } = fakeCtx();
    const seen: Array<{ layer: LayerId; a: number }> = [];
    const mk = (layer: LayerId): Canvas2DOverlay => ({
      id: `t.${layer}`,
      layer,
      draw: ({ ctx: c }) => {
        seen.push({ layer, a: c.getTransform().a });
        c.fillText(`mark:${layer}`, 0, 0);
      },
    });
    drawFrame(ctx, real, frame([mk("hud"), mk("cones"), mk("noise")]), vp, new GeometryCache());
    expect(seen.map((s) => s.layer)).toEqual(["cones", "noise", "hud"]);
    expect(seen.find((s) => s.layer === "cones")!.a).toBe(128);
    expect(seen.find((s) => s.layer === "hud")!.a).toBe(2);
    const at = (t: string) => calls.findIndex((c) => c.op === "fillText" && c.args[0] === t);
    const label = at(floor.rooms[0]!.label.toUpperCase());
    // Room labels land where the pack's order puts them relative to the noise layer, and always under the HUD.
    expect(label < at("mark:noise")).toBe(real.order.indexOf("labels") < real.order.indexOf("noise"));
    expect(label).toBeLessThan(at("mark:hud"));
  });

  it("follows the pack's draw order: reversing it swaps labels and walls", () => {
    const labelFirst = (order: readonly LayerId[]) => {
      const { ctx, calls } = fakeCtx();
      drawFrame(ctx, { ...real, order: [...order] }, frame(), vp, new GeometryCache());
      const label = calls.findIndex((c) => c.op === "fillText");
      const rim = buildFloorGeometry(map, floor, real.tokens).rims[0]!.join();
      return label < calls.findIndex((c) => c.op === "fillRect" && c.args.join() === rim);
    };
    expect(labelFirst([...real.order].reverse())).toBe(!labelFirst(real.order));
  });

  it("balances save/restore and draws the same calls for the same frame", () => {
    const a = fakeCtx();
    const b = fakeCtx();
    const cache = new GeometryCache();
    drawFrame(a.ctx, real, frame(), vp, cache);
    drawFrame(b.ctx, real, frame(), vp, cache);
    const count = (op: string) => a.calls.filter((c) => c.op === op).length;
    expect(count("save")).toBe(count("restore"));
    expect(JSON.stringify(a.calls)).toBe(JSON.stringify(b.calls));
  });

  it("every layer has a drawer, except the ones the art pack reserved ahead of the renderer", () => {
    expect(real.order.filter((l) => !layerHasDrawer(l) && !RESERVED_LAYERS.has(l))).toEqual([]);
  });
});
