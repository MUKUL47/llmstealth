import { describe, expect, it } from "vitest";
import { PluginManager, World, type Plugin } from "@llmstealth/core";
import { actorsPlugin, basePlugin, furniturePlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { contentBasePlugin } from "@llmstealth/content-base";
import { formatCatalog } from "../src/catalog.ts";
import { loadContent } from "../src/content-host.ts";

describe("content.base pack", () => {
  it("loads through the plugin manager in dependency order", () => {
    const r = loadContent();
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(r.installed).toEqual(["base.core", "base.actors", "base.furniture", "base.objects", "base.solid", "content.base"]);
    expect(r.registry.ids()).toEqual(["bin.waste", "cabinet.hide", "canopy.dock", "chair.basic", "civilian.basic", "console.override", "cooler.water", "crate.small", "desk.basic", "desk.monitor", "desk.security", "dock.plate", "document.basic", "door.basic", "door.vault", "exit.street", "furniture.base", "fuse.box", "gate.chain", "guard.basic", "keycard.basic", "lamp.ceiling", "lift.basic", "light.switch", "locker.hide", "locker.row", "locker.taped", "marking.bays", "note.readable", "npc.base", "partition.mesh", "partition.panel", "pickup.can", "pickup.coin", "plant.pot", "player.basic", "player.spawn", "printer.basic", "server.rack", "shelf.basic", "shelf.tall", "shutter.roll", "sofa.basic", "stairs.basic", "table", "terminal.basic", "terminal.log", "van.doors", "vehicle.van", "vending.machine"]);
    expect(r.registry.abstractIds().has("furniture.base")).toBe(true);
    const t = r.registry.get("table")!;
    expect(t.chain).toEqual(["furniture.base"]);
    expect(t.editor).toMatchObject({ palette: { group: "Furniture", icon: "table.basic" }, footprint: { w: 2, h: 1 }, rotatable: true, placeable: true });
    expect(t.components).toEqual({ furniture: { height: 0.8 }, solid: { blocks: "move", shape: "tiles", w: 2, h: 1 } });
  });

  it("gives the same registry hash whatever the install list order", () => {
    const a = loadContent([contentBasePlugin, objectsPlugin, actorsPlugin, solidPlugin, furniturePlugin, basePlugin]);
    const b = loadContent([basePlugin, furniturePlugin, solidPlugin, actorsPlugin, objectsPlugin, contentBasePlugin]);
    if (!a.ok || !b.ok) throw new Error("load failed");
    expect(a.registry.hash()).toBe(b.registry.hash());
  });

  it("fails clearly when the plugin providing a component is missing", () => {
    const r = loadContent([basePlugin, { ...contentBasePlugin, manifest: { ...contentBasePlugin.manifest, requires: { "base.core": "^0.1.0" } } }]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const errors = r.errors.filter((e) => /assets\/(furniture\.base|table)\.json/.test(e));
    expect(errors).toHaveLength(3);
    expect(r.errors.some((e) => e.includes('no installed plugin registers component "role"'))).toBe(true);
    expect(errors[0]).toContain('content.base/assets/furniture.base.json: components.furniture: no installed plugin registers component "furniture"');
    expect(errors[1]).toContain("content.base/assets/table.json: components.furniture");
    expect(errors[2]).toContain("content.base/assets/table.json: components.solid");
  });

  it("reports a missing required plugin before installing anything", () => {
    const r = loadContent([contentBasePlugin]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.join("\n")).toContain("content.base requires base.core ^0.1.0, but base.core is not installed");
  });

  it("names file and field when an asset file is invalid", () => {
    const bad: Plugin = {
      manifest: { id: "content.bad", version: "0.1.0", kind: "content", requires: { "base.furniture": "^0.1.0" }, provides: { assets: ["bad"] } },
      install: (ctx) => ctx.registerAssets({ "assets/bad.json": { schemaVersion: 1, id: "bad", components: { furniture: { height: "tall" } } } }),
    };
    const r = loadContent([basePlugin, furniturePlugin, solidPlugin, bad]);
    expect(r).toEqual({ ok: false, errors: ['content.bad/assets/bad.json: components.furniture.height: must be a finite number, got "tall"'] });
  });

  it("does not register furniture in the minimal base set", () => {
    const w = new World(1);
    const r = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem() {} }).install([basePlugin]);
    expect(r.ok).toBe(true);
    expect(w.componentType("furniture")).toBeUndefined();
  });
});

describe("asset catalog", () => {
  it("prints every asset sorted with id, label, category, palette group, components and extends chain", () => {
    const r = loadContent();
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(formatCatalog(r.registry)).toBe(
      [
        "id                label                 category   palette    components                                     extends",
        "bin.waste         Waste bin             prop       Props      furniture,solid                                furniture.base",
        "cabinet.hide      Hiding cabinet        prop       Props      container,furniture,interactable,solid         furniture.base",
        "canopy.dock       Dock canopy           prop       Structure  -                                              -",
        "chair.basic       Chair                 prop       Furniture  furniture,solid                                furniture.base",
        "civilian.basic    Civilian              character  NPCs       faction,health,role,routine,solid,traits       npc.base",
        "console.override  Override console      device     Devices    furniture,interactable,light,solid             furniture.base",
        "cooler.water      Water cooler          prop       Props      furniture,solid                                furniture.base",
        "crate.small       Small crate           prop       Props      furniture,solid                                furniture.base",
        "desk.basic        Desk                  prop       Furniture  furniture,solid                                furniture.base",
        "desk.monitor      Desk with monitor     prop       Furniture  furniture,light,solid                          desk.basic > furniture.base",
        "desk.security     Security desk         prop       Furniture  furniture,solid                                furniture.base",
        "dock.plate        Loading dock plate    prop       Structure  -                                              -",
        "document.basic    Document              item       Items      interactable,pickup,visible                    -",
        "door.basic        Door                  structure  Doors      interactable,lockable,solid                    -",
        "door.vault        Vault door            structure  Doors      interactable,lockable,solid                    -",
        "exit.street       Street exit           structure  Structure  interactable                                   -",
        "furniture.base    Furniture (abstract)  prop       Furniture  furniture                                      -",
        "fuse.box          Breaker               device     Lights     interactable                                   -",
        "gate.chain        Chain-link gate       structure  Doors      interactable,lockable,solid                    -",
        "guard.basic       Guard                 character  NPCs       faction,health,rank,role,routine,solid,traits  npc.base",
        "keycard.basic     Keycard               item       Items      interactable,pickup,visible                    -",
        "lamp.ceiling      Ceiling lamp          device     Lights     light                                          -",
        "lift.basic        Lift (closed doors)   structure  Structure  solid                                          -",
        "light.switch      Light switch          device     Lights     interactable,switch                            -",
        "locker.hide       Hiding locker         prop       Props      container,furniture,interactable,solid         furniture.base",
        "locker.row        Staff locker          prop       Furniture  furniture,solid                                furniture.base",
        "locker.taped      Taped locker          prop       Props      furniture,interactable,solid                   furniture.base",
        "marking.bays      Painted parking bays  prop       Structure  -                                              -",
        "note.readable     Readable note         item       Items      interactable                                   -",
        "npc.base          NPC (abstract)        character  NPCs       health,routine,solid,traits                    -",
        "partition.mesh    Wire mesh partition   prop       Furniture  furniture,solid                                furniture.base",
        "partition.panel   Partition panel       prop       Furniture  furniture,solid                                furniture.base",
        "pickup.can        Drink can             item       Items      interactable,pickup,visible                    -",
        "pickup.coin       Coin                  item       Items      interactable,pickup,visible                    -",
        "plant.pot         Potted plant          prop       Props      furniture,solid                                furniture.base",
        "player.basic      Player                character  Player     inventory,role,solid,visible                   -",
        "player.spawn      Player start          structure  Player     -                                              -",
        "printer.basic     Printer               prop       Props      furniture,solid                                furniture.base",
        "server.rack       Server rack           device     Devices    furniture,light,solid                          furniture.base",
        "shelf.basic       Shelf                 prop       Furniture  furniture,solid                                furniture.base",
        "shelf.tall        Records stack         prop       Furniture  furniture,solid                                furniture.base",
        "shutter.roll      Roll shutter          structure  Doors      interactable,lockable,solid                    -",
        "sofa.basic        Sofa                  prop       Furniture  furniture,solid                                furniture.base",
        "stairs.basic      Stairs                structure  Structure  interactable                                   -",
        "table             Table                 prop       Furniture  furniture,solid                                furniture.base",
        "terminal.basic    Terminal              device     Devices    furniture,interactable,light,solid             furniture.base",
        "terminal.log      Terminal with log     device     Devices    furniture,interactable,light,solid             terminal.basic > furniture.base",
        "van.doors         Van rear doors        structure  Structure  interactable                                   -",
        "vehicle.van       Van                   prop       Props      container,furniture,interactable,solid         furniture.base",
        "vending.machine   Vending machine       prop       Furniture  furniture,light,solid                          furniture.base",
      ].join("\n"),
    );
  });
});
