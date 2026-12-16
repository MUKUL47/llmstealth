import { World, assetLookupFor } from "@llmstealth/core";
import { actorsPlugin, basePlugin, furniturePlugin, objectsPlugin, solidPlugin, spawnMap, Health, Lockable, Role, Routine, Solid, Traits } from "@llmstealth/gameplay-base";
import { parseMap, validateMap, withEditorInfo } from "@llmstealth/schema";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { loadContent } from "../src/content-host.ts";

describe("NPC assets", () => {
  const r = loadContent();
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const lookup = (id: string) => r.world.componentType(id);

  it("resolve to solid circle footprints, NPC palette group and art icons", () => {
    for (const id of ["guard.basic", "civilian.basic"]) {
      const a = r.registry.get(id)!;
      expect(a.components.solid).toEqual({ blocks: "move", shape: "circle", radius: 77 });
      expect(a.editor.palette).toMatchObject({ group: "NPCs", icon: id });
      expect(a.editor.placeable).toBe(true);
    }
    expect(r.registry.abstractIds().has("npc.base")).toBe(true);
    expect(r.registry.get("guard.basic")!.components.role).toEqual({ kind: "guard" });
    expect(r.registry.get("civilian.basic")!.components.faction).toEqual({ id: "staff" });
  });

  it("spawn with component data and accept trait overrides", () => {
    const w = new World(1);
    const host = { registerComponent: (t: never) => w.register(t), registerSystem() {} };
    for (const p of [basePlugin, solidPlugin, actorsPlugin]) p.install(host as never);
    const map = { floors: [{ id: 0, entities: [{ asset: "guard.basic", at: { x: 3, y: 3 }, rot: 0, id: "g", overrides: { "traits.courage": 90 } }] }] };
    const s = spawnMap(w, map, r.registry, (id) => w.componentType(id));
    if (!s.ok) throw new Error(s.errors.join("\n"));
    const e = s.index.get("g")!;
    expect(w.get(e, Role)).toEqual({ kind: "guard" });
    expect(w.get(e, Traits)).toMatchObject({ courage: 90, vigilance: 60 });
    expect(w.get(e, Health)!.state).toBe("alive");
    expect(w.get(e, Solid)!.shape).toBe("circle");
    const bad = spawnMap(new World(1), { floors: [{ id: 0, entities: [{ ...map.floors[0]!.entities[0]!, overrides: { "traits.courage": 900 } }] }] }, r.registry, lookup);
    expect(bad.ok).toBe(false);
  });

  it("spawns the whole maps/test-map.json with the door lock and the guard route as overrides", () => {
    const w = new World(1);
    const host = { registerComponent: (t: never) => w.register(t), registerSystem() {} };
    for (const p of [basePlugin, solidPlugin, actorsPlugin, furniturePlugin, objectsPlugin]) p.install(host as never);
    const m = parseMap(JSON.parse(readFileSync(new URL("../../../maps/test-map.json", import.meta.url), "utf8")));
    const s = spawnMap(w, m, r.registry, (id) => w.componentType(id));
    if (!s.ok) throw new Error(s.errors.join("\n"));
    expect(s.entities).toHaveLength(3);
    expect(w.get(s.index.get("door-office")!, Lockable)).toMatchObject({ locked: true, kind: "key" });
    expect(w.get(s.index.get("door-office")!, Solid)).toMatchObject({ blocks: "both", active: true });
    expect(w.get(s.index.get("guard-corridor")!, Routine)).toEqual({ route: "r-corridor" });
    expect(w.get(s.index.get("crate-storage")!, Solid)!.shape).toBe("tiles");
  });

  it("place the test map's door on an edge gap under the real assets' snap and footprint", () => {
    const raw = JSON.parse(readFileSync(new URL("../../../maps/test-map.json", import.meta.url), "utf8"));
    const find = withEditorInfo(assetLookupFor(r.registry.componentMap(), lookup as never, r.registry.abstractIds()), r.registry);
    const ok = validateMap(raw, find);
    expect(ok.ok ? ok.warnings : ok.errors).toEqual([]);
    raw.floors[0].entities[0].at.x = 16;
    const bad = validateMap(raw, find);
    expect(bad.ok ? [] : bad.errors).toEqual(["floors[0].entities[0].at: door.basic sits on h edge 2 at 16,22; leave a gap in the wall run for it"]);
  });

  it("resolve the object assets: door actions, crate group, keycard key pickup, cabinet container", () => {
    expect(r.registry.get("door.basic")!.components.interactable!.actions).toEqual(["open", "close", "lock", "unlock", "peek"]);
    expect(r.registry.get("door.basic")!.editor).toMatchObject({ snap: "edge", palette: { group: "Doors", icon: "door.basic" } });
    expect(r.registry.get("crate.small")!.editor.palette).toMatchObject({ group: "Props", icon: "crate.small" });
    expect(r.registry.get("keycard.basic")!.components.pickup).toEqual({ item: "keycard.basic", kind: "key" });
    expect(r.registry.get("cabinet.hide")!.components.container).toEqual({ capacity: 1 });
  });
});
