import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseMap } from "@llmstealth/schema";
import { bootContent, entityView, viewInfoOf } from "../src/index.ts";
import { DEFAULT_CONTENT_PLUGINS } from "../../headless/src/content-host.ts";

// Views the renderer draws structure from: where each harbour-4 entity is drawn and which live state it carries.
const map = parseMap(JSON.parse(readFileSync(new URL("../../../maps/harbour-4.json", import.meta.url), "utf8")));
const ents = map.floors[0]!.entities!;
const icons = new Set(["door.basic", "partition.panel", "desk.basic", "desk.monitor", "table.basic", "keycard.basic", "guard.basic"]);
const b = bootContent(map as never, DEFAULT_CONTENT_PLUGINS);
if (b.failed) throw new Error(b.failed.errors.join("\n"));
const infoAt = (i: number) => viewInfoOf(b.registry!.get(ents[i]!.asset), (id) => icons.has(id));
const view = (i: number) => entityView(b.world, b.entities[i]!, infoAt(i))!;
const idx = (pred: (e: (typeof ents)[number]) => boolean) => ents.findIndex(pred);
const named = (id: string) => idx((e) => e.id === id);

describe("entity views for the renderer (harbour-4)", () => {
  it("puts doors on their grid line, at the middle of the gap, with the edge run", () => {
    // Open or shut is level data the level designers change; the view must follow whatever the map says.
    const active = (id: string) => (ents[named(id)] as { overrides?: Record<string, unknown> }).overrides?.["solid.active"] !== false;
    expect(view(named("door-open-plan-w"))).toMatchObject({ x: 3.5, y: 9, rot: 180, sprite: "door.basic", edge: { axis: "h", x: 3, y: 9, len: 1 }, active: active("door-open-plan-w"), locked: false });
    expect(view(named("door-manager-side"))).toMatchObject({ x: 14, y: 2.5, edge: { axis: "v", x: 14, y: 2, len: 1 }, active: active("door-manager-side") });
    expect(view(named("door-manager"))).toMatchObject({ locked: true, active: true });
  });

  it("puts a partition on its line, over its full length", () => {
    const i = idx((e) => e.asset === "partition.panel" && e.at.x === 4 && e.at.y === 2);
    expect(view(i)).toMatchObject({ x: 5, y: 2, edge: { axis: "h", x: 4, y: 2, len: 2 }, sprite: "partition.panel" });
  });

  it("centres tile props on their footprint, swapping w and h at 90 and 270", () => {
    expect(view(idx((e) => e.asset === "desk.basic" && e.at.x === 4 && e.at.y === 2))).toMatchObject({ x: 5, y: 2.5 });
    const turned = view(idx((e) => e.asset === "desk.monitor" && e.at.x === 11 && e.at.y === 6));
    expect([turned.x, turned.y]).toEqual([11.5, 7]);
    // No solid at all: the editor footprint decides.
    expect(view(named("keycard-manager"))).toMatchObject({ x: 7.5, y: 1.5 });
  });

  it("draws characters where their transform is", () => {
    expect(view(named("guard-post"))).toMatchObject({ x: 13, y: 4, sprite: "guard.basic" });
  });

  it("prefers an icon named like the asset, else the palette icon", () => {
    expect(infoAt(idx((e) => e.asset === "desk.monitor")).sprite).toBe("desk.monitor");
    expect(infoAt(idx((e) => e.asset === "table")).sprite).toBe("table.basic");
    // "table" has no icon of its own name, so its palette icon is used.
    expect(viewInfoOf(b.registry!.get("table"), (id) => id !== "table").sprite).toBe("table.basic");
  });

  it("reads solid.active and lockable.locked live", () => {
    const i = named("door-manager");
    const id = b.entities[i]!;
    const solid = b.world.get(id, b.world.componentType("solid")!) as { active: boolean };
    const lock = b.world.get(id, b.world.componentType("lockable")!) as { locked: boolean };
    lock.locked = false;
    solid.active = false;
    expect(view(i)).toMatchObject({ active: false, locked: false });
    lock.locked = true;
    solid.active = true;
    expect(view(i)).toMatchObject({ active: true, locked: true });
  });

  it("carries a light in tiles and 0..1, read live so a switch shows on the next frame", () => {
    const i = named("lamp-1");
    expect(view(i).light).toEqual({ radius: 794 / 256, color: "light.office", intensity: 1, flicker: "steady", on: true });
    expect([view(i).x, view(i).y]).toEqual([ents[i]!.at.x + 0.5, ents[i]!.at.y + 0.5]);
    const m = named("lamp-5");
    expect(view(m).light).toMatchObject({ on: false });
    (b.world.get(b.entities[m]!, b.world.componentType("light")!) as { on: boolean }).on = true;
    expect(view(m).light).toMatchObject({ on: true });
  });
});
