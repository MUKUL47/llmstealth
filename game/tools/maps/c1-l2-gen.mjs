import { writeFileSync } from "node:fs";
import { A, buildMap, wp } from "./lib/build-map.mjs";

// c1-l2 "Dead Hours": Harbour Street server floor. A corridor ring around an L-shaped server hall; Pike loops the
// ring, Marrow walks the hall's main aisle. The fuse box off the landing darkens the server wing.
// Writes maps/c1-l2.json; routes, lures, circuits and the mission wiring are in c1-l2.design.json beside this file.
const rows = [
  "LLLLLLccccccccccccccccccccZZZZ",
  "LLLLLLccccccccccccccccccccZZZZ",
  "LLLLLLccSSSSSSSSSSOOOOOOccZZZZ",
  "LLLLLLccSSSSSSSSSSOOOOOOccZZZZ",
  "LLLLLLccSSSSSSSSSSOOOOOOccZZZZ",
  "LLLLLLccSSSSSSSSSSOOOOOOccZZZZ",
  "LLLLLLccSSSSSSSSSSSSSSSSccTTTT",
  "EEEEEEccSSSSSSSSSSSSSSSSccTTTT",
  "EEEEEEccSSSSSSSSSSSSSSSSccTTTT",
  "EEEEEEccSSSSSSSSSSSSSSSSccTTTT",
  "##EEEEccSSSSSSSSSSSSSSSSccTTTT",
  "AAAAAAccUUUUUUUPPPPPPPPPccTTTT",
  "AAAAAAccUUUUUUUPPPPPPPPPccRRRR",
  "AAAAAAccUUUUUUUPPPPPPPPPccRRRR",
  "AAAAAAccUUUUUUUPPPPPPPPPccRRRR",
  "AAAAAAccUUUUUUUPPPPPPPPPccRRRR",
  "AAAAAAccccccccccccccccccccRRRR",
  "AAAAAAccccccccccccccccccccRRRR",
];
const legend = { L: "lockers", E: "electrical", A: "landing", c: "corridor", S: "server", O: "ops", U: "ups", P: "tape", Z: "service-stair", T: "tech", R: "restroom" };
const zones = {
  "landing": { name: "Landing", kind: "stairwell", access: "public", light: 0.75 },
  "lockers": { name: "Locker room", kind: "lounge", access: "public", light: 0.6 },
  "electrical": { name: "Electrical", kind: "storage", access: "public", light: 0.3 },
  "corridor": { name: "Ring corridor", kind: "corridor", access: "public", light: 0.6 },
  "server": { name: "Server hall", kind: "server", access: "restricted", light: 0.5, roles: ["guard", "operator"], lit: true },
  "ops": { name: "Ops room", kind: "office", access: "restricted", light: 0.5, roles: ["guard", "operator"], lit: true },
  "ups": { name: "UPS room", kind: "storage", access: "public", light: 0.3 },
  "tape": { name: "Tape library", kind: "storage", access: "public", light: 0.35, lit: true },
  "service-stair": { name: "Service stairs", kind: "stairwell", access: "public", light: 0.6 },
  "tech": { name: "Tech office", kind: "office", access: "public", light: 0.6 },
  "restroom": { name: "Restroom", kind: "restroom", access: "public", light: 0.7 },
};

const lamp = (id, x, y, radius, color, intensity, more = {}) =>
  A("lamp.ceiling", x, y, 0, id, { "light.radius": radius, "light.color": color, "light.intensity": intensity, ...more });
const open = { "solid.active": false };
const rack = (x, y) => A("server.rack", x, y, 0);

const entities = [
  A("player.spawn", 3, 13, 0, "player-start"),
  A("stairs.basic", 0, 14, 0, "exit-main"),
  A("stairs.basic", 27, 2, 0, "exit-service"),
  // guards
  A("guard.basic", 17, 7, 180, "guard-marrow", { "routine.route": "r-marrow", "traits.vigilance": 70, "traits.discipline": 85 }),
  A("guard.basic", 12, 16, 180, "guard-pike", { "routine.route": "r-pike", "traits.vigilance": 65, "traits.discipline": 35 }),
  // doors
  A("door.basic", 6, 3, 90, "door-lockers"),
  A("door.basic", 6, 8, 90, "door-electrical"),
  A("door.basic", 3, 11, 0, "door-landing-electrical"),
  A("door.basic", 8, 8, 90, "door-server-w"),
  A("door.basic", 24, 8, 90, "door-server-e", open),
  A("door.basic", 21, 2, 0, "door-ops"),
  A("door.basic", 20, 6, 0, "door-ops-server"),
  A("door.basic", 19, 11, 0, "door-tape-server"),
  A("door.basic", 8, 13, 90, "door-ups"),
  A("door.basic", 15, 13, 90, "door-ups-tape", open),
  A("door.basic", 24, 13, 90, "door-tape-e"),
  A("door.basic", 26, 1, 90, "door-service"),
  A("door.basic", 26, 8, 90, "door-tech"),
  A("door.basic", 26, 16, 90, "door-restroom"),
  // landing
  A("plant.pot", 5, 11, 0),
  A("note.readable", 4, 16, 0, "note-landing"),
  // electrical: the fuse box stands in as a readable until a fuse.box asset exists
  A("note.readable", 0, 8, 0, "fuse-box"),
  A("shelf.basic", 2, 7, 0),
  A("crate.small", 5, 10, 0),
  A("cabinet.hide", 5, 7, 0, "cabinet-electrical"),
  A("light.switch", 4, 8, 0, "switch-electrical", { "switch.group": "electrical" }),
  // lockers
  A("cabinet.hide", 0, 0, 0, "cabinet-locker-1"), A("cabinet.hide", 1, 0, 0, "cabinet-locker-2"),
  A("shelf.basic", 3, 0, 0),
  A("sofa.basic", 1, 3, 0),
  A("table", 2, 5, 0),
  A("light.switch", 5, 4, 0, "switch-lockers", { "switch.group": "lockers" }),
  A("note.readable", 5, 0, 0, "note-rota"),
  // server hall: rack rows are the tall cover; the log sits at the end of row A, in sight of the ops glass
  ...[10, 11, 12, 13, 14, 15, 16].map((x) => rack(x, 3)),
  ...[10, 11, 12, 13, 14, 15].map((x) => rack(x, 5)),
  ...[10, 11, 12, 13].map((x) => rack(x, 9)),
  ...[16, 17, 18, 19, 20, 21].map((x) => rack(x, 9)),
  A("cabinet.hide", 8, 2, 0, "cabinet-server"),
  A("crate.small", 23, 10, 0),
  A("document.basic", 17, 3, 0, "access-log", { "pickup.item": "access-log" }),
  A("light.switch", 20, 10, 0, "switch-server", { "switch.group": "server" }),
  // ops: glass overlook onto the hall
  A("desk.monitor", 19, 3, 0), A("chair.basic", 19, 4, 270),
  A("printer.basic", 23, 2, 0, "printer-ops"),
  A("terminal.basic", 23, 5, 0),
  A("cabinet.hide", 18, 2, 0, "cabinet-ops"),
  A("note.readable", 22, 4, 0, "note-ops"),
  A("light.switch", 22, 3, 0, "switch-ops", { "switch.group": "ops" }),
  // UPS room: battery cabinets either side of one walkway
  ...[10, 11, 12].flatMap((x) => [rack(x, 12), rack(x, 14)]),
  A("cabinet.hide", 8, 11, 0, "cabinet-ups"),
  A("light.switch", 9, 15, 0, "switch-ups", { "switch.group": "ups" }),
  // tape library
  A("shelf.basic", 17, 12, 0), A("shelf.basic", 17, 14, 0), A("shelf.basic", 21, 12, 0), A("shelf.basic", 21, 14, 0),
  A("cabinet.hide", 23, 11, 0, "cabinet-tape"),
  A("light.switch", 16, 15, 0, "switch-tape", { "switch.group": "tape" }),
  // service stairs
  A("plant.pot", 29, 5, 0),
  // tech office
  A("desk.monitor", 27, 10, 0), A("chair.basic", 27, 9, 90),
  A("printer.basic", 29, 7, 0, "printer-tech"),
  A("cabinet.hide", 29, 11, 0, "cabinet-tech"),
  A("light.switch", 27, 7, 0, "switch-tech", { "switch.group": "tech" }),
  // restroom
  A("partition.panel", 28, 12, 90), A("partition.panel", 28, 15, 90),
  A("bin.waste", 26, 12, 0),
  // lights: server and ops lamps are the "server-wing" circuit (design sidecar)
  lamp("lamp-landing", 3, 14, 870, "light.stairwell", 85),
  lamp("lamp-lockers", 3, 3, 820, "light.lounge", 80, { "light.group": "lockers" }),
  lamp("lamp-electrical", 3, 8, 560, "light.storage", 60, { "light.group": "electrical", "light.flicker": "buzz" }),
  lamp("lamp-corr-nw", 7, 2, 666, "light.corridor", 75),
  lamp("lamp-corr-n", 16, 0, 666, "light.corridor", 75),
  lamp("lamp-corr-ne", 24, 3, 666, "light.corridor", 75),
  lamp("lamp-corr-e", 24, 12, 666, "light.corridor", 55, { "light.flicker": "dying" }),
  lamp("lamp-corr-s", 16, 17, 666, "light.corridor", 75),
  lamp("lamp-server-1", 12, 4, 900, "light.server", 80, { "light.group": "server" }),
  lamp("lamp-server-2", 12, 7, 900, "light.server", 80, { "light.group": "server" }),
  lamp("lamp-server-3", 19, 7, 900, "light.server", 80, { "light.group": "server" }),
  lamp("lamp-ops", 21, 4, 820, "light.office", 90, { "light.group": "ops" }),
  // The log's rack is the only one with a status light, so the target reads among ~30 racks. Off the fuse circuit (its
  // own battery), so it still marks the target in the dark.
  lamp("lamp-log-rack", 17, 3, 220, "light.vault", 40),
  lamp("lamp-ups", 11, 13, 560, "light.storage", 50, { "light.group": "ups" }),
  lamp("lamp-tape", 19, 13, 820, "light.storage", 70, { "light.group": "tape" }),
  lamp("lamp-service", 27, 1, 700, "light.stairwell", 80),
  lamp("lamp-exit", 28, 0, 358, "exit", 45),
  lamp("lamp-tech", 28, 9, 820, "light.office", 85, { "light.group": "tech" }),
  lamp("lamp-restroom", 27, 14, 700, "light.lounge", 75),
];

// Pike loops the ring (about 31 s), Marrow ping-pongs the hall's main aisle (about 25 s): mismatched on purpose.
const routes = [
  { id: "r-pike", mode: "loop", waypoints: [wp(7, 1), wp(24, 1), wp(24, 9, 30, 0), wp(24, 16), wp(7, 16), wp(7, 9, 30, 180)] },
  { id: "r-marrow", mode: "loop", waypoints: [wp(9, 7), wp(9, 4), wp(17, 4, 60, 0), wp(17, 7), wp(21, 7, 80, 180)] },
];

const r = buildMap({
  name: "Harbour Street, server floor (Dead Hours)",
  label: "Server floor",
  seed: 102,
  rows,
  legend,
  zones,
  open: ["v6,16", "v6,17"],
  glass: ["v18,2", "v18,3", "v18,4", "v18,5", "h18,6", "h19,6", "h21,6", "h22,6", "h23,6"],
  entities,
  routes,
});
writeFileSync(new URL("../../maps/c1-l2.json", import.meta.url), r.json);
console.log("c1-l2", r.counts);
