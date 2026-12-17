import type { Plugin } from "@llmstealth/core";
import binWaste from "./assets/bin.waste.json" with { type: "json" };
import cabinetHide from "./assets/cabinet.hide.json" with { type: "json" };
import canopyDock from "./assets/canopy.dock.json" with { type: "json" };
import chairBasic from "./assets/chair.basic.json" with { type: "json" };
import civilianBasic from "./assets/civilian.basic.json" with { type: "json" };
import consoleOverride from "./assets/console.override.json" with { type: "json" };
import coolerWater from "./assets/cooler.water.json" with { type: "json" };
import crateSmall from "./assets/crate.small.json" with { type: "json" };
import deskBasic from "./assets/desk.basic.json" with { type: "json" };
import deskMonitor from "./assets/desk.monitor.json" with { type: "json" };
import deskSecurity from "./assets/desk.security.json" with { type: "json" };
import dockPlate from "./assets/dock.plate.json" with { type: "json" };
import documentBasic from "./assets/document.basic.json" with { type: "json" };
import doorBasic from "./assets/door.basic.json" with { type: "json" };
import doorVault from "./assets/door.vault.json" with { type: "json" };
import furnitureBase from "./assets/furniture.base.json" with { type: "json" };
import exitStreet from "./assets/exit.street.json" with { type: "json" };
import fuseBox from "./assets/fuse.box.json" with { type: "json" };
import gateChain from "./assets/gate.chain.json" with { type: "json" };
import guardBasic from "./assets/guard.basic.json" with { type: "json" };
import keycardBasic from "./assets/keycard.basic.json" with { type: "json" };
import markingBays from "./assets/marking.bays.json" with { type: "json" };
import lampCeiling from "./assets/lamp.ceiling.json" with { type: "json" };
import liftBasic from "./assets/lift.basic.json" with { type: "json" };
import lightSwitch from "./assets/light.switch.json" with { type: "json" };
import lockerHide from "./assets/locker.hide.json" with { type: "json" };
import lockerRow from "./assets/locker.row.json" with { type: "json" };
import lockerTaped from "./assets/locker.taped.json" with { type: "json" };
import noteReadable from "./assets/note.readable.json" with { type: "json" };
import npcBase from "./assets/npc.base.json" with { type: "json" };
import partitionMesh from "./assets/partition.mesh.json" with { type: "json" };
import partitionPanel from "./assets/partition.panel.json" with { type: "json" };
import pickupCan from "./assets/pickup.can.json" with { type: "json" };
import pickupCoin from "./assets/pickup.coin.json" with { type: "json" };
import plantPot from "./assets/plant.pot.json" with { type: "json" };
import playerBasic from "./assets/player.basic.json" with { type: "json" };
import playerSpawn from "./assets/player.spawn.json" with { type: "json" };
import printerBasic from "./assets/printer.basic.json" with { type: "json" };
import serverRack from "./assets/server.rack.json" with { type: "json" };
import shelfBasic from "./assets/shelf.basic.json" with { type: "json" };
import shelfTall from "./assets/shelf.tall.json" with { type: "json" };
import shutterRoll from "./assets/shutter.roll.json" with { type: "json" };
import sofaBasic from "./assets/sofa.basic.json" with { type: "json" };
import stairsBasic from "./assets/stairs.basic.json" with { type: "json" };
import table from "./assets/table.json" with { type: "json" };
import terminalBasic from "./assets/terminal.basic.json" with { type: "json" };
import terminalLog from "./assets/terminal.log.json" with { type: "json" };
import vanDoors from "./assets/van.doors.json" with { type: "json" };
import vehicleVan from "./assets/vehicle.van.json" with { type: "json" };
import vendingMachine from "./assets/vending.machine.json" with { type: "json" };

// Core and schema are IO-free, so a content plugin hands over parsed JSON it already holds. Static JSON imports work
// unchanged in Node, tsc and Vite; the list is explicit because a glob needs a bundler (Vite can swap in
// import.meta.glob here later). A test compares this list with the assets/ folder so a new file cannot be forgotten.
export const assetFiles: Readonly<Record<string, unknown>> = {
  "assets/bin.waste.json": binWaste,
  "assets/cabinet.hide.json": cabinetHide,
  "assets/canopy.dock.json": canopyDock,
  "assets/chair.basic.json": chairBasic,
  "assets/civilian.basic.json": civilianBasic,
  "assets/console.override.json": consoleOverride,
  "assets/cooler.water.json": coolerWater,
  "assets/crate.small.json": crateSmall,
  "assets/desk.basic.json": deskBasic,
  "assets/desk.monitor.json": deskMonitor,
  "assets/desk.security.json": deskSecurity,
  "assets/dock.plate.json": dockPlate,
  "assets/document.basic.json": documentBasic,
  "assets/door.basic.json": doorBasic,
  "assets/door.vault.json": doorVault,
  "assets/furniture.base.json": furnitureBase,
  "assets/exit.street.json": exitStreet,
  "assets/fuse.box.json": fuseBox,
  "assets/gate.chain.json": gateChain,
  "assets/guard.basic.json": guardBasic,
  "assets/keycard.basic.json": keycardBasic,
  "assets/lamp.ceiling.json": lampCeiling,
  "assets/marking.bays.json": markingBays,
  "assets/lift.basic.json": liftBasic,
  "assets/light.switch.json": lightSwitch,
  "assets/locker.hide.json": lockerHide,
  "assets/locker.row.json": lockerRow,
  "assets/locker.taped.json": lockerTaped,
  "assets/note.readable.json": noteReadable,
  "assets/npc.base.json": npcBase,
  "assets/partition.mesh.json": partitionMesh,
  "assets/partition.panel.json": partitionPanel,
  "assets/pickup.can.json": pickupCan,
  "assets/pickup.coin.json": pickupCoin,
  "assets/plant.pot.json": plantPot,
  "assets/player.basic.json": playerBasic,
  "assets/player.spawn.json": playerSpawn,
  "assets/printer.basic.json": printerBasic,
  "assets/server.rack.json": serverRack,
  "assets/shelf.basic.json": shelfBasic,
  "assets/shelf.tall.json": shelfTall,
  "assets/shutter.roll.json": shutterRoll,
  "assets/sofa.basic.json": sofaBasic,
  "assets/stairs.basic.json": stairsBasic,
  "assets/table.json": table,
  "assets/terminal.basic.json": terminalBasic,
  "assets/terminal.log.json": terminalLog,
  "assets/van.doors.json": vanDoors,
  "assets/vehicle.van.json": vehicleVan,
  "assets/vending.machine.json": vendingMachine,
};

export const contentBasePlugin: Plugin = {
  manifest: {
    id: "content.base",
    version: "0.1.0",
    kind: "content",
    requires: { "base.core": "^0.1.0", "base.furniture": "^0.1.0", "base.solid": "^0.1.0", "base.actors": "^0.1.0", "base.objects": "^0.1.0" },
    provides: { assets: ["bin.waste", "cabinet.hide", "canopy.dock", "chair.basic", "civilian.basic", "console.override", "cooler.water", "crate.small", "desk.basic", "desk.monitor", "desk.security", "dock.plate", "document.basic", "door.basic", "door.vault", "exit.street", "furniture.base", "fuse.box", "gate.chain", "guard.basic", "keycard.basic", "lamp.ceiling", "lift.basic", "light.switch", "locker.hide", "locker.row", "locker.taped", "marking.bays", "note.readable", "npc.base", "partition.mesh", "partition.panel", "pickup.can", "pickup.coin", "plant.pot", "player.basic", "player.spawn", "printer.basic", "server.rack", "shelf.basic", "shelf.tall", "shutter.roll", "sofa.basic", "stairs.basic", "table", "terminal.basic", "terminal.log", "van.doors", "vehicle.van", "vending.machine"] },
  },
  install: (ctx) => ctx.registerAssets(assetFiles),
};
