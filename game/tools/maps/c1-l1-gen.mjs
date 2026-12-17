import { writeFileSync } from "node:fs";
import { A, buildMap, wp } from "./lib/build-map.mjs";

// c1-l1 "Open Plan": Harbour Street office, floor 4, after hours. No guards: a readable tutorial floor. One late
// cleaner walks a slow loop so the first level shows a vision cone; with no guard on the floor a report goes nowhere.
// Writes maps/c1-l1.json; the design sidecar (routes, purposes, mission wiring) is c1-l1.design.json beside this file.
// Chairs never stop the player dead (UX U34): they stay as set dressing and cover nobody.
const chair = (x, y, rot) => A("chair.basic", x, y, rot, undefined, { "solid.active": false });
const rows = [
  "OOOOOOOOOOOOOOGGGGGGKKKKKKKK",
  "OOOOOOOOOOOOOOGGGGGGKKKKKKKK",
  "OOOOOOOOOOOOOOGGGGGGKKKKKKKK",
  "OOOOOOOOOOOOOOGGGGGGKKKKKKKK",
  "OOOOOOOOOOOOOOOOOOOOKKKKK###",
  "OOOOOOOOOOOOOOOOOOOOKKKKK###",
  "LLLLLLOOOOOOOOOOOOOO##FFFFFF",
  "LLLLLLOOOOOOOOOOOOOO##FFFFFF",
  "LLLLLLCCCCCCCCCCCCCCCCFFFFFF",
  "LLLLLLCCCCCCCCCCCCCCCCFFFFFF",
  "LLLLLLMMMMMMMRRRRRSSSSFFFFFF",
  "LLLLLLMMMMMMMRRRRRSSSSFFFFFF",
  "LLLLLLMMMMMMMRRRRRSSSSFFFFFF",
  "WWWWWWMMMMMMMRRRRRRRRRRRRRRR",
  "WWWWWWMMMMMMMRRRRRRRRRRRRRRR",
  "WWWWWWMMMMMMMRRRRRRRRRRRRRRR",
  "WWWWWWMMMMMMMRRRRRRRRRRRRRRR",
  "WWWWWWMMMMMMMRRRRRRRRRRRRRRR",
];
const legend = { O: "open-plan", G: "manager", K: "kitchen", L: "lobby", C: "corridor", M: "meeting", R: "records", S: "supply", F: "fire-stair", W: "washroom" };
const zones = {
  "lobby": { name: "Lift lobby", kind: "lobby", access: "public", light: 0.8 },
  "open-plan": { name: "Open plan", kind: "office", access: "public", light: 0.6 },
  "manager": { name: "Manager", kind: "office", access: "public", light: 0.15, lit: false },
  "kitchen": { name: "Kitchen", kind: "lounge", access: "public", light: 0.7 },
  "corridor": { name: "Corridor", kind: "corridor", access: "public", light: 0.6 },
  "meeting": { name: "Meeting room", kind: "office", access: "public", light: 0.15, lit: false },
  "records": { name: "Records", kind: "storage", access: "restricted", light: 0.15, roles: ["guard"], lit: false },
  "supply": { name: "Supply closet", kind: "storage", access: "public", light: 0.3 },
  "fire-stair": { name: "Fire stair", kind: "stairwell", access: "public", light: 0.7 },
  "washroom": { name: "Washroom", kind: "restroom", access: "public", light: 0.7 },
};

const lamp = (id, x, y, radius, color, intensity, more = {}) =>
  A("lamp.ceiling", x, y, 0, id, { "light.radius": radius, "light.color": color, "light.intensity": intensity, ...more });
const locked = { "lockable.locked": true, "lockable.key": "key.records", "lockable.hint": "Records: R. Penhale's card" };
const open = { "solid.active": false };

const entities = [
  A("player.spawn", 3, 9, 0, "player-start"),
  A("stairs.basic", 0, 10, 0, "exit-main"),
  A("stairs.basic", 25, 7, 0, "exit-fire"),
  A("civilian.basic", 8, 4, 270, "cleaner", { "routine.route": "r-cleaner", "traits.curiosity": 20 }),
  // doors
  A("door.basic", 3, 6, 0, "door-lobby-office"),
  A("door.basic", 2, 13, 0, "door-washroom"),
  A("door.basic", 14, 2, 90, "door-manager"),
  A("door.basic", 20, 4, 90, "door-kitchen", open),
  A("door.basic", 9, 10, 0, "door-meeting"),
  A("door.basic", 15, 10, 0, "door-records", locked),
  A("door.basic", 19, 10, 0, "door-supply"),
  // Stuck (note-supply-door): a 3 s hold of E forces it without the card, with a scrape the cleaner can hear.
  A("door.basic", 18, 11, 90, "door-supply-records", { ...locked, "lockable.stuck": true }),
  A("door.basic", 25, 13, 0, "door-records-stair", locked),
  A("door.basic", 22, 8, 90, "door-fire"),
  // lobby
  A("sofa.basic", 4, 12, 0),
  A("plant.pot", 5, 6, 0),
  // F23: closed lift doors make the lobby read as a lift lobby; the evac plan hangs beside them.
  A("lift.basic", 0, 7, 0, "lift-lobby"),
  A("note.readable", 2, 7, 0, "note-evac-plan"),
  // The night after: security moved downstairs (story W8); the memo sits by the lift, the empty guard chair beside it.
  A("note.readable", 2, 11, 0, "note-guard-memo"),
  chair(3, 11, 0),
  A("note.readable", 5, 9, 0, "note-reception"),
  // washroom: stalls along the south wall
  A("desk.basic", 4, 13, 0),
  A("partition.panel", 2, 15, 90),
  A("partition.panel", 4, 15, 90),
  A("bin.waste", 0, 13, 0),
  A("document.basic", 5, 17, 0, "chip-3", { "pickup.item": "chip" }),
  // open plan: three desk pods, the printer by the keycard desk
  A("printer.basic", 0, 0, 0, "printer-open"),
  A("desk.monitor", 2, 1, 180), A("desk.basic", 2, 2, 0), A("partition.panel", 2, 2, 0),
  chair(3, 0, 90), chair(2, 3, 270),
  A("keycard.basic", 2, 1, 0, "keycard-records", { "pickup.item": "key.records" }),
  A("desk.basic", 6, 1, 180), A("desk.monitor", 6, 2, 0), A("partition.panel", 6, 2, 0),
  chair(6, 0, 90), chair(7, 3, 270),
  A("desk.monitor", 10, 1, 180), A("desk.basic", 10, 2, 0), A("partition.panel", 10, 2, 0),
  chair(11, 0, 90), chair(10, 3, 270),
  A("desk.monitor", 10, 6, 0), chair(10, 7, 270),
  A("desk.basic", 13, 6, 0), chair(14, 7, 270),
  A("shelf.basic", 0, 4, 90),
  A("plant.pot", 13, 0, 0), A("plant.pot", 19, 7, 0),
  A("bin.waste", 4, 3, 0),
  // manager's glass office
  A("desk.monitor", 16, 1, 0), chair(16, 2, 270),
  A("shelf.basic", 18, 3, 0), A("plant.pot", 19, 0, 0),
  A("light.switch", 15, 1, 0, "switch-manager", { "switch.group": "manager" }),
  A("document.basic", 17, 1, 0, "chip-1", { "pickup.item": "chip" }),
  // kitchen
  A("table", 23, 1, 0), chair(23, 0, 90), chair(24, 2, 270),
  A("cooler.water", 27, 0, 0), A("bin.waste", 21, 0, 0), A("sofa.basic", 26, 3, 0),
  A("shelf.basic", 20, 5, 0),
  A("note.readable", 22, 3, 0, "note-rota"),
  // Lures: a can by the cooler pulls the cleaner off the corridor into the kitchen; a coin in the meeting room covers
  // the records door from the south side.
  A("pickup.can", 26, 1, 0, "can-kitchen"),
  // meeting room
  A("table", 8, 13, 0), A("table", 10, 13, 0),
  chair(8, 12, 90), chair(10, 12, 90), chair(9, 14, 270), chair(11, 14, 270),
  A("shelf.basic", 6, 17, 0), A("plant.pot", 12, 17, 0),
  A("note.readable", 12, 11, 0, "note-meeting"),
  A("light.switch", 10, 11, 0, "switch-meeting", { "switch.group": "meeting" }),
  A("document.basic", 11, 13, 0, "chip-2", { "pickup.item": "chip" }),
  A("pickup.coin", 7, 15, 0, "coin-meeting"),
  // records: archive stacks, the drive on the clerk's desk
  A("shelf.basic", 13, 13, 90), A("shelf.basic", 16, 14, 90), A("shelf.basic", 19, 14, 90), A("shelf.basic", 22, 15, 90),
  A("desk.monitor", 24, 16, 0), chair(24, 17, 270),
  A("cabinet.hide", 27, 17, 0, "cabinet-records"),
  A("document.basic", 24, 16, 0, "data-drive", { "pickup.item": "data-drive" }),
  A("light.switch", 14, 11, 0, "switch-records", { "switch.group": "records" }),
  // supply closet
  A("shelf.basic", 20, 12, 0), A("crate.small", 21, 10, 0),
  A("cabinet.hide", 18, 12, 0, "cabinet-supply"),
  // Opportunity (story): the sign on the sticking supply door.
  A("note.readable", 18, 10, 0, "note-supply-door"),
  // fire stair
  A("plant.pot", 27, 11, 0),
  A("note.readable", 23, 11, 0, "note-fire-door"),
  // lights
  lamp("lamp-lobby", 3, 9, 870, "light.corridor", 85),
  lamp("lamp-washroom", 3, 14, 700, "light.lounge", 80),
  lamp("lamp-open-1", 4, 2, 820, "light.office", 90),
  lamp("lamp-open-2", 9, 2, 820, "light.office", 60, { "light.flicker": "buzz" }),
  lamp("lamp-open-3", 14, 6, 820, "light.office", 90),
  lamp("lamp-manager", 17, 2, 870, "light.office", 100, { "light.group": "manager", "light.on": false }),
  lamp("lamp-kitchen", 23, 2, 900, "light.lounge", 90),
  lamp("lamp-corridor-1", 9, 8, 666, "light.corridor", 75),
  lamp("lamp-corridor-2", 17, 8, 666, "light.corridor", 75),
  lamp("lamp-meeting", 9, 13, 900, "light.office", 100, { "light.group": "meeting", "light.on": false }),
  lamp("lamp-records-1", 15, 12, 820, "light.storage", 90, { "light.group": "records", "light.on": false }),
  lamp("lamp-records-2", 23, 15, 820, "light.storage", 90, { "light.group": "records", "light.on": false }),
  lamp("lamp-supply", 19, 11, 500, "light.storage", 60, { "light.flicker": "dying" }),
  lamp("lamp-stair", 24, 10, 870, "light.stairwell", 85),
  lamp("lamp-exit", 25, 6, 358, "exit", 45),
  // F23: every exit carries the EXIT sign, so the lobby stair by the spawn reads as the second exit, not a lift.
  lamp("lamp-exit-main", 1, 9, 358, "exit", 45),
];

// Long pauses at each stop (mop, bins, corridor) so the cone is easy to read and to time.
const routes = [
  { id: "r-cleaner", mode: "loop", waypoints: [wp(8, 4, 100, 270), wp(17, 6, 100, 0), wp(17, 9), wp(10, 9, 80, 90), wp(8, 7)] },
];

const r = buildMap({
  name: "Harbour Street, floor 4 (Open Plan)",
  label: "Floor 4",
  seed: 101,
  rows,
  legend,
  zones,
  open: ["v6,8", "v6,9", "h8,8", "h9,8", "h16,8", "h17,8"],
  glass: ["v14,0", "v14,1", "v14,3", "h14,4", "h15,4", "h16,4", "h17,4", "h18,4", "h19,4"],
  entities,
  routes,
});
writeFileSync(new URL("../../maps/c1-l1.json", import.meta.url), r.json);
console.log("c1-l1", r.counts);
