import type { Plugin } from "@llmstealth/core";
import binWaste from "./assets/bin.waste.json" with { type: "json" };
import cabinetHide from "./assets/cabinet.hide.json" with { type: "json" };
import chairBasic from "./assets/chair.basic.json" with { type: "json" };
import civilianBasic from "./assets/civilian.basic.json" with { type: "json" };
import coolerWater from "./assets/cooler.water.json" with { type: "json" };
import crateSmall from "./assets/crate.small.json" with { type: "json" };
import deskBasic from "./assets/desk.basic.json" with { type: "json" };
import deskMonitor from "./assets/desk.monitor.json" with { type: "json" };
import doorBasic from "./assets/door.basic.json" with { type: "json" };
import documentBasic from "./assets/document.basic.json" with { type: "json" };
import furnitureBase from "./assets/furniture.base.json" with { type: "json" };
import guardBasic from "./assets/guard.basic.json" with { type: "json" };
import keycardBasic from "./assets/keycard.basic.json" with { type: "json" };
import lampCeiling from "./assets/lamp.ceiling.json" with { type: "json" };
import liftBasic from "./assets/lift.basic.json" with { type: "json" };
import lightSwitch from "./assets/light.switch.json" with { type: "json" };
import noteReadable from "./assets/note.readable.json" with { type: "json" };
import npcBase from "./assets/npc.base.json" with { type: "json" };
import partitionPanel from "./assets/partition.panel.json" with { type: "json" };
import pickupCan from "./assets/pickup.can.json" with { type: "json" };
import pickupCoin from "./assets/pickup.coin.json" with { type: "json" };
import plantPot from "./assets/plant.pot.json" with { type: "json" };
import playerBasic from "./assets/player.basic.json" with { type: "json" };
import playerSpawn from "./assets/player.spawn.json" with { type: "json" };
import printerBasic from "./assets/printer.basic.json" with { type: "json" };
import serverRack from "./assets/server.rack.json" with { type: "json" };
import shelfBasic from "./assets/shelf.basic.json" with { type: "json" };
import sofaBasic from "./assets/sofa.basic.json" with { type: "json" };
import stairsBasic from "./assets/stairs.basic.json" with { type: "json" };
import table from "./assets/table.json" with { type: "json" };
import terminalBasic from "./assets/terminal.basic.json" with { type: "json" };
import terminalLog from "./assets/terminal.log.json" with { type: "json" };

// Core and schema are IO-free, so a content plugin hands over parsed JSON it already holds. Static JSON imports work
// unchanged in Node, tsc and Vite; the list is explicit because a glob needs a bundler (Vite can swap in
// import.meta.glob here later). A test compares this list with the assets/ folder so a new file cannot be forgotten.
export const assetFiles: Readonly<Record<string, unknown>> = {
  "assets/bin.waste.json": binWaste,
  "assets/cabinet.hide.json": cabinetHide,
  "assets/chair.basic.json": chairBasic,
  "assets/civilian.basic.json": civilianBasic,
  "assets/cooler.water.json": coolerWater,
  "assets/crate.small.json": crateSmall,
  "assets/desk.basic.json": deskBasic,
  "assets/desk.monitor.json": deskMonitor,
  "assets/document.basic.json": documentBasic,
  "assets/door.basic.json": doorBasic,
  "assets/furniture.base.json": furnitureBase,
  "assets/guard.basic.json": guardBasic,
  "assets/keycard.basic.json": keycardBasic,
  "assets/lamp.ceiling.json": lampCeiling,
  "assets/lift.basic.json": liftBasic,
  "assets/light.switch.json": lightSwitch,
  "assets/note.readable.json": noteReadable,
  "assets/npc.base.json": npcBase,
  "assets/partition.panel.json": partitionPanel,
  "assets/pickup.can.json": pickupCan,
  "assets/pickup.coin.json": pickupCoin,
  "assets/plant.pot.json": plantPot,
  "assets/player.basic.json": playerBasic,
  "assets/player.spawn.json": playerSpawn,
  "assets/printer.basic.json": printerBasic,
  "assets/server.rack.json": serverRack,
  "assets/shelf.basic.json": shelfBasic,
  "assets/sofa.basic.json": sofaBasic,
  "assets/stairs.basic.json": stairsBasic,
  "assets/table.json": table,
  "assets/terminal.basic.json": terminalBasic,
  "assets/terminal.log.json": terminalLog,
};

export const contentBasePlugin: Plugin = {
  manifest: {
    id: "content.base",
    version: "0.1.0",
    kind: "content",
    requires: { "base.core": "^0.1.0", "base.furniture": "^0.1.0", "base.solid": "^0.1.0", "base.actors": "^0.1.0", "base.objects": "^0.1.0" },
    provides: { assets: ["bin.waste", "cabinet.hide", "chair.basic", "civilian.basic", "cooler.water", "crate.small", "desk.basic", "desk.monitor", "document.basic", "door.basic", "furniture.base", "guard.basic", "keycard.basic", "lamp.ceiling", "lift.basic", "light.switch", "note.readable", "npc.base", "partition.panel", "pickup.can", "pickup.coin", "plant.pot", "player.basic", "player.spawn", "printer.basic", "server.rack", "shelf.basic", "sofa.basic", "stairs.basic", "table", "terminal.basic", "terminal.log"] },
  },
  install: (ctx) => ctx.registerAssets(assetFiles),
};
