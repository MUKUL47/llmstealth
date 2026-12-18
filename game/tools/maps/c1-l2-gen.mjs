import { writeFileSync } from "node:fs";
import { A, buildMap, wp } from "./lib/build-map.mjs";

// c1-l2 "Dead Hours": Harbour Street server floor. A corridor ring around an L-shaped server hall; Pike loops the
// ring, Marrow walks the hall's main aisle. The fuse box off the landing darkens the server wing.
// Writes maps/c1-l2.json; routes, lures, circuits and the mission wiring are in c1-l2.design.json beside this file.
// Chairs never stop the player dead (UX U34): they stay as set dressing and cover nobody.
const chair = (x, y, rot) => A("chair.basic", x, y, rot, undefined, { "solid.active": false });
const rows = [
  "LLLLLLccccccccccccccccccccZZZZ",
  "LLLLLLccccccccccccccccccccZZZZ",
  "LLLLLLccSSSSSSSSSSOOOOOOccZZZZ",
  "LLLLLLccSSSSSSSSSSOOOOOOccZZZZ",
  "LLLLLLccSSSSSSSSSSOOOOOOccZZZZ",
  "LLLLLLccSSSSSSSSSSSOOOOOccZZZZ",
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
  // The service stairs come first: bots and hosts that take "the first exit" head for the only one that opens.
  A("stairs.basic", 27, 2, 0, "exit-service"),
  // Night lock: the landing locks once the log is taken (sidecar onObjective), so the way out is the service stairs.
  A("stairs.basic", 0, 14, 0, "exit-main"),
  // guards
  A("guard.basic", 17, 7, 180, "guard-marrow", { "routine.route": "r-marrow", "traits.vigilance": 70, "traits.discipline": 85 }),
  A("guard.basic", 16, 16, 180, "guard-pike", { "routine.route": "r-pike", "traits.vigilance": 65, "traits.discipline": 35 }),
  // doors
  A("door.basic", 6, 3, 90, "door-lockers"),
  A("door.basic", 6, 8, 90, "door-electrical"),
  A("door.basic", 3, 11, 0, "door-landing-electrical"),
  A("door.basic", 8, 8, 90, "door-server-w"),
  // Also night-locked (critic round 3 soak): with it open the sprint left by the east ring before Pike's run to the
  // service door landed (reckless 60%). The way out is the tape library and the south or east ring.
  A("door.basic", 24, 8, 90, "door-server-e", { "lockable.locked": true, "lockable.hint": "Server hall (night lock)" }),
  // Night lock (critic round 3 L3-1): the ops room's north door is locked, so the ops room is a dead-end vantage and
  // hide, not a tube to the exit. Its hall door stands open for Marrow's printer run.
  A("door.basic", 21, 2, 0, "door-ops", { "lockable.locked": true, "lockable.hint": "Ops room (night lock)" }),
  A("door.basic", 21, 6, 0, "door-ops-server", open),
  A("door.basic", 19, 11, 0, "door-tape-server"),
  A("door.basic", 8, 13, 90, "door-ups", open),
  A("door.basic", 15, 13, 90, "door-ups-tape", open),
  A("door.basic", 24, 13, 90, "door-tape-e"),
  A("door.basic", 26, 0, 90, "door-service"),
  A("door.basic", 26, 8, 90, "door-tech"),
  A("door.basic", 26, 14, 90, "door-restroom"),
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
  // Hiding is rare (LI-10): four cabinets, one per decision point (electrical, ops, tape library, tech office).
  A("shelf.basic", 0, 0, 0),
  A("shelf.basic", 3, 0, 0),
  A("sofa.basic", 1, 3, 0),
  A("table", 2, 5, 0),
  A("note.readable", 5, 0, 0, "note-rota"),
  // Lures (L18): change from the locker bowl, for pulling Pike off the west door or Marrow down the aisle.
  A("pickup.coin", 4, 5, 0, "coin-lockers-1"),
  A("pickup.coin", 4, 4, 0, "coin-lockers-2"),
  // server hall: rack rows are the tall cover; the log sits at the end of row A, in sight of the ops glass
  ...[10, 11, 12, 13, 14, 15, 16].map((x) => rack(x, 3)),
  ...[10, 11, 12, 13, 14, 15].map((x) => rack(x, 5)),
  // Row C misses the rack at x 13: a one-tile keyhole on the aisle from the tape-library glass (LI-11).
  ...[10, 11, 12].map((x) => rack(x, 9)),
  ...[16, 17, 18, 19, 20, 21].map((x) => rack(x, 9)),
  A("crate.small", 8, 2, 0),
  // Cover island (L17): a short cold-aisle pod splits the main aisle's long sightline.
  rack(13, 7), rack(14, 7),
  A("crate.small", 23, 10, 0),
  A("document.basic", 17, 3, 0, "access-log", { "pickup.item": "access-log" }),
  A("light.switch", 20, 10, 0, "switch-server", { "switch.group": "server" }),
  // ops: glass overlook onto the hall
  A("desk.monitor", 19, 3, 0), chair(20, 4, 270), A("bin.waste", 19, 4, 0),
  A("printer.basic", 23, 2, 0, "printer-ops"),
  A("terminal.basic", 20, 5, 0),
  // The cabinet, the bin and the terminal close the ops side of the diagonal glass, so no tile path runs through it.
  A("cabinet.hide", 18, 3, 0, "cabinet-ops"),
  A("note.readable", 22, 4, 0, "note-ops"),
  A("light.switch", 22, 3, 0, "switch-ops", { "switch.group": "ops" }),
  // UPS room: battery cabinets either side of one walkway
  ...[10, 11, 12].flatMap((x) => [rack(x, 12), rack(x, 14)]),
  // The quiet opening (LI-13): the UPS door stands open with a can on its threshold.
  A("pickup.can", 8, 12, 0, "can-ups"),
  // Opportunity (note-breaker): breaker B3 feeds the UPS room and the server wing; it resets itself after 30 s and the
  // crew check the electrical box first (sidecar fuseBoxes).
  A("note.readable", 14, 11, 0, "breaker-ups"),
  A("note.readable", 13, 11, 0, "note-breaker"),
  // tape library
  A("shelf.basic", 17, 12, 0), A("shelf.basic", 17, 14, 0), A("shelf.basic", 21, 12, 0), A("shelf.basic", 21, 14, 0),
  A("cabinet.hide", 23, 11, 0, "cabinet-tape"),
  // service stairs
  A("plant.pot", 29, 5, 0),
  // tech office
  A("desk.monitor", 27, 10, 0), chair(27, 9, 90),
  A("printer.basic", 29, 7, 0, "printer-tech"),
  A("cabinet.hide", 29, 11, 0, "cabinet-tech"),
  // A can for the east side: thrown into the tape library it turns Pike before the east hall door.
  A("pickup.can", 26, 10, 0, "can-tech"),
  // restroom
  A("partition.panel", 28, 12, 90), A("partition.panel", 28, 15, 90),
  A("bin.waste", 26, 12, 0),
  // lights: server and ops lamps are the "server-wing" circuit, the UPS lamp "ups" (design sidecar)
  lamp("lamp-landing", 3, 14, 870, "light.stairwell", 85),
  lamp("lamp-lockers", 3, 3, 820, "light.lounge", 80, { "light.group": "lockers" }),
  lamp("lamp-electrical", 3, 8, 560, "light.storage", 60, { "light.group": "electrical", "light.flicker": "buzz" }),
  lamp("lamp-corr-nw", 7, 2, 666, "light.corridor", 75),
  lamp("lamp-corr-n", 16, 0, 666, "light.corridor", 75),
  lamp("lamp-corr-ne", 24, 3, 666, "light.corridor", 75),
  lamp("lamp-corr-e", 24, 12, 666, "light.corridor", 55, { "light.flicker": "dying" }),
  lamp("lamp-corr-s", 16, 17, 666, "light.corridor", 75),
  // Aisle lamps (L4): the aisles read bright so the fuse cut is a real trade; rack ends, the top row and the bottom row
  // stay dark as the cover lanes.
  lamp("lamp-server-1", 10, 4, 1100, "light.server", 95, { "light.group": "server" }),
  lamp("lamp-server-2", 15, 4, 1100, "light.server", 95, { "light.group": "server" }),
  lamp("lamp-server-3", 10, 7, 1100, "light.server", 95, { "light.group": "server" }),
  lamp("lamp-server-4", 15, 7, 1100, "light.server", 95, { "light.group": "server" }),
  lamp("lamp-server-5", 20, 7, 1100, "light.server", 95, { "light.group": "server" }),
  // The west-door junction is the shortest way in, so it is lit (L1).
  lamp("lamp-corr-w", 7, 8, 760, "light.corridor", 85),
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

// Pike loops the ring (about 31 s). Marrow loops the hall twice: the first lap as before, the second with a printer run
// (LI-7): he stands 6 s at the ops printer, back to the hall, the one long readable window of his rhythm.
const marrowLap = [wp(9, 7), wp(9, 4), wp(17, 4, 60, 0), wp(17, 7), wp(21, 7, 80, 180)];
const routes = [
  { id: "r-pike", mode: "loop", waypoints: [wp(7, 1), wp(24, 1), wp(24, 9, 30, 0), wp(24, 16), wp(7, 16), wp(7, 9, 50, 270)] },
  { id: "r-marrow", mode: "loop", waypoints: [...marrowLap, wp(9, 7), wp(9, 4), wp(17, 4, 60, 0), wp(17, 7), wp(21, 7), wp(22, 2, 120, 0), wp(21, 7, 40, 180)] },
];

const r = buildMap({
  name: "Harbour Street, server floor (Dead Hours)",
  label: "Server floor",
  seed: 102,
  rows,
  legend,
  zones,
  // v18,4 h18,5 v19,5 h19,6 are replaced by the diagonal ops glass.
  open: ["v6,16", "v6,17", "v18,4", "h18,5", "v19,5", "h19,6"],
  // Ops glass, plus two vantages (L22): the ring beside the west door sees the main aisle's west end; the tape library
  // panels each side of its door see one column up through the rack rows.
  glass: ["v18,2", "v18,3", "h20,6", "h22,6", "h23,6", "v8,6", "v8,7", "h15,11", "h22,11"],
  // The ops room's south-west corner is cut on a diagonal: a vantage over the main aisle from inside the glass (Q7).
  segments: [{ id: "ops-glass-diag", a: [288, 64], b: [320, 96], blocks: "move" }],
  // Rounded outer ring corners (Q7); centred on the inner corner, one corridor width out.
  arcs: [
    { id: "ring-nw", center: [128, 32], radius: 32, from: 180, to: 270, pieces: 6 },
    { id: "ring-se", center: [384, 256], radius: 32, from: 0, to: 90, pieces: 6 },
  ],
  entities,
  routes,
});
writeFileSync(new URL("../../maps/c1-l2.json", import.meta.url), r.json);
console.log("c1-l2", r.counts);
