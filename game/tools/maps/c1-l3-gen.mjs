import { writeFileSync } from "node:fs";
import { A, buildMap, wp } from "./lib/build-map.mjs";

// c1-l3 "Records Vault": Harbour Street basement and loading dock, 36 x 26, a T. The basement bar runs west to east
// (record stacks, locker room, desk, Sable's cage, vault corridor, anteroom, vault) over a dock-yard stem (ramp, staff
// stair, yard, van, gate). Writes maps/c1-l3.json; the clock, route sets, circuits and routes are in
// c1-l3.design.json beside this file.
//
// Edge assets wider than one unit (vault door, shutter, gate, cage mesh) list their units in `open`: build-map only
// cuts walls for door.basic.

// One string per row; each band is [zone char, from x, to x] and the rest of the row is solid.
const BANDS = {
  0: [["S", 0, 13], ["P", 14, 25]],
  1: [["S", 0, 13], ["P", 24, 25], ["V", 30, 34]],
  3: [["S", 0, 13], ["P", 24, 25], ["A", 26, 29], ["V", 30, 34]],
  6: [["S", 0, 13], ["A", 26, 29], ["V", 30, 34]],
  7: [["S", 0, 13], ["K", 20, 25], ["A", 26, 29], ["V", 30, 34]],
  8: [["S", 0, 13], ["D", 14, 19], ["K", 20, 25], ["A", 26, 29], ["V", 30, 34]],
  9: [["L", 0, 7], ["M", 8, 13], ["D", 14, 19], ["C", 20, 24]],
  13: [["T", 4, 5], ["R", 16, 17]],
  16: [["T", 4, 5], ["Y", 6, 23]],
  19: [["Y", 6, 23], ["G", 24, 25]],
  22: [["Y", 6, 23]],
};
const W = 36;
const H = 26;
const rows = [];
let bands = BANDS[0];
for (let y = 0; y < H; y++) {
  bands = BANDS[y] ?? bands;
  const r = Array(W).fill("#");
  for (const [c, a, b] of bands) for (let x = a; x <= b; x++) r[x] = c;
  rows.push(r.join(""));
}

const legend = { S: "stacks", L: "lockers", M: "mouth", P: "passage", D: "desk", C: "cage", K: "corridor", A: "anteroom", V: "vault", R: "ramp", T: "staff-stair", Y: "yard", G: "gate" };
// Zone kinds for audio room tone (inbox: stacks, vault, yard).
const zones = {
  "stacks": { name: "Record stacks", kind: "stacks", access: "restricted", light: 0.12, roles: ["guard"], lit: false },
  "lockers": { name: "Locker room", kind: "lounge", access: "restricted", light: 0.12, roles: ["guard"], lit: false },
  "mouth": { name: "Vending corner", kind: "corridor", access: "restricted", light: 0.3, roles: ["guard"] },
  // The checkpoint room (critic round 4 L4-I5): entered only from 03:55, the quiet room before the vault.
  "passage": { name: "North service passage", kind: "corridor", access: "restricted", light: 0.05, roles: ["guard"], safeRoom: true, lit: false },
  "desk": { name: "Security desk", kind: "office", access: "restricted", light: 0.6, roles: ["guard"], lit: true },
  "cage": { name: "Supervisor's cage", kind: "office", access: "restricted", light: 0.55, roles: ["guard"], lit: true },
  "corridor": { name: "Vault corridor", kind: "corridor", access: "restricted", light: 0.2, roles: ["guard"], lit: true },
  "anteroom": { name: "Vault anteroom", kind: "corridor", access: "restricted", light: 0.2, roles: ["guard"], lit: true },
  "vault": { name: "Records vault", kind: "vault", access: "restricted", light: 0.05, roles: ["guard"], lit: false },
  "ramp": { name: "Dock ramp", kind: "corridor", access: "restricted", light: 0.45, roles: ["guard"] },
  "staff-stair": { name: "Staff stair", kind: "stairwell", access: "restricted", light: 0.08, roles: ["guard"], lit: false },
  "yard": { name: "Dock yard", kind: "yard", access: "public", light: 0.25 },
  "gate": { name: "Yard gate", kind: "yard", access: "public", light: 0.3 },
};

const lamp = (id, x, y, radius, color, intensity, more = {}) =>
  A("lamp.ceiling", x, y, 0, id, { "light.radius": radius, "light.color": color, "light.intensity": intensity, ...more });
const shelf = (x, y) => A("shelf.tall", x, y, 90);
const chair = (x, y, rot) => A("chair.basic", x, y, rot, undefined, { "solid.active": false });

const entities = [
  A("player.spawn", 7, 20, 180, "player-start"),
  // The van comes first: bots and hosts that take "the first exit" head for it (the gate opens only at 04:10).
  // The doors are their own entity: a hide spot always wins the use prompt over an exit.
  A("van.doors", 7, 19, 180, "exit-van"),
  // Faces the gate: it drives off along its facing when the clock removes it.
  A("vehicle.van", 8, 18, 0, "van"),
  // Beyond the chained gate; the clock step `van` opens the chain and enables it.
  A("exit.street", 25, 20, 0, "exit-gate", { "interactable.enabled": false }),
  A("gate.chain", 24, 19, 90, "gate-yard", { "lockable.locked": true }),
  // guards and the driver
  A("guard.basic", 21, 10, 90, "guard-sable", { "routine.route": "r-sable", "traits.vigilance": 75, "traits.discipline": 90 }),
  A("guard.basic", 12, 11, 90, "guard-teague", { "routine.route": "r-teague-early", "traits.vigilance": 50, "traits.discipline": 30 }),
  A("guard.basic", 16, 10, 90, "guard-lowell", { "routine.route": "r-lowell-desk", "traits.vigilance": 70, "traits.discipline": 55, "traits.courage": 25 }),
  A("civilian.basic", 7, 23, 0, "civ-driver", { "routine.route": "r-driver", "traits.curiosity": 40 }),
  // doors
  // Teague's night passage: locked until he takes the late rounds (clock step shift), so the early wait is in the stacks.
  A("door.basic", 14, 0, 90, "door-passage", { "lockable.locked": true, "lockable.hint": "Locked until the shift change" }),
  // Open until a missed roll call or a found body locks it (clock steps stair, stair-body): the quiet way out closes.
  A("door.basic", 5, 13, 0, "door-stair", { "solid.active": false }),
  // Left open: a door the player opens reads as tampering to Lowell in his chair two tiles off.
  A("door.basic", 26, 4, 90, "door-ante-w", { "solid.active": false }),
  // The time lock: no key opens it; the clock (04:00) or the desk console does.
  A("door.vault", 30, 4, 90, "door-vault", { "lockable.hint": "Time lock: opens 04:00" }),
  // Open: guards never route through a shut door.
  A("door.basic", 22, 9, 0, "door-cage", { "solid.active": false }),
  // Up until the clock drops it (a missed roll call).
  A("shutter.roll", 16, 13, 0, "door-ramp-shutter", { "solid.w": 2, "solid.active": false }),
  A("dock.plate", 16, 15, 0),
  // stacks: two shelf columns make three north-south aisles; row 4 is the lit cross-aisle, row 8 the dark south walk.
  // Each column is two shelf.tall side by side, rows 1-3 and 5-7; row 0 along the north wall stays a walk.
  ...[1, 5].flatMap((y) => [shelf(3, y), shelf(4, y), shelf(8, y), shelf(9, y)]),
  A("cabinet.hide", 6, 0, 0, "cabinet-nook"),
  A("fuse.box", 12, 0, 0, "breaker-stacks"),
  A("note.readable", 11, 0, 0, "note-breaker"),
  // vending corner, the stacks' south-east mouth
  A("vending.machine", 11, 12, 0, "vending-1"),
  A("vending.machine", 12, 12, 0, "vending-2"),
  A("note.readable", 13, 12, 0, "note-vending"),
  // locker room: two lockers take a person or a body; Haskett's (14) is taped shut
  A("locker.row", 0, 9, 0),
  A("locker.hide", 0, 10, 0, "locker-11"),
  A("locker.taped", 0, 11, 0, "haskett-locker"),
  A("locker.hide", 0, 12, 0, "locker-12"),
  A("locker.row", 7, 9, 0),
  A("crate.small", 7, 12, 0),
  // north service passage: the cabinet two tiles before the anteroom door, for waiting out four o'clock
  A("cabinet.hide", 24, 3, 0, "cabinet-passage"),
  // The anteroom crawl space beside the vault door: the hiding place for the minute round four o'clock.
  A("cabinet.hide", 29, 3, 0, "cabinet-ante"),
  // security desk: Lowell's post, the override console, the blocked service lift
  A("desk.security", 14, 9, 0),
  // Beside his post, not under it: no clip seats a guard, so a chair on his tile read as him standing on it (3D critic).
  chair(17, 10, 90),
  A("console.override", 18, 9, 0, "console-vault"),
  A("lift.basic", 18, 11, 0, "lift-service"),
  // Sable's cage: his desk, the clipboard and the memo
  A("desk.basic", 23, 11, 0),
  A("note.readable", 23, 10, 0, "roll-call"),
  A("document.basic", 24, 12, 0, "memo", { "pickup.item": "memo" }),
  // anteroom and vault
  chair(28, 8, 180),
  A("note.readable", 29, 6, 0, "time-lock"),
  // Tall records stacks in the vault (art A4-17), inside the old low shelves' footprint so no walk changes.
  A("shelf.tall", 31, 1, 0), A("shelf.tall", 31, 8, 0),
  A("document.basic", 34, 2, 0, "ledger", { "pickup.item": "ledger" }),
  // yard: crates screen the stair-to-van walk; a can on them, a coin by the van
  A("pickup.coin", 9, 21, 0, "coin-van"),
  // Sable's cage: mesh partitions (block movement, not sight)
  A("partition.mesh", 20, 9, 90), A("partition.mesh", 20, 11, 90), A("partition.mesh", 20, 9, 0), A("partition.mesh", 23, 9, 0),
  A("crate.small", 10, 16, 0), A("crate.small", 10, 17, 0), A("crate.small", 11, 17, 0),
  A("pickup.can", 11, 16, 0, "can-crates"),
  A("crate.small", 20, 24, 0), A("crate.small", 21, 24, 0),
  // Yard dressing, mood only (no collision): the canopy along the dock wall and painted bays (art A4-11).
  A("canopy.dock", 12, 16, 0), A("canopy.dock", 18, 16, 0),
  A("marking.bays", 13, 20, 0),
  // lights. The cross-aisle, corridor and anteroom lamps are circuit-stacks (the breaker); the vault lamps are
  // circuit-vault, off until the lock opens.
  lamp("lamp-cross-w", 1, 4, 300, "light.storage", 75, { "light.group": "stacks" }),
  lamp("lamp-cross-m", 6, 4, 300, "light.storage", 75, { "light.group": "stacks" }),
  lamp("lamp-cross-e", 11, 4, 300, "light.storage", 75, { "light.group": "stacks" }),
  lamp("lamp-vending", 12, 11, 512, "light.server", 45),
  lamp("lamp-desk", 16, 10, 820, "light.office", 85),
  lamp("lamp-cage", 22, 11, 640, "light.office", 75),
  lamp("lamp-corridor", 22, 7, 720, "light.corridor", 80),
  lamp("lamp-ante", 27, 5, 760, "light.corridor", 85),
  lamp("lamp-vault-1", 32, 3, 820, "light.vault", 80, { "light.on": false }),
  lamp("lamp-vault-2", 32, 6, 820, "light.vault", 80, { "light.on": false }),
  lamp("lamp-ramp", 16, 14, 640, "light.stairwell", 80),
  lamp("lamp-canopy", 14, 17, 880, "light.stairwell", 75),
  // Over the van's rear doors: the driver's smoke spot is lit, so his look decides the van walk.
  lamp("lamp-van", 6, 21, 768, "light.stairwell", 75),
  lamp("lamp-gate", 22, 22, 960, "exit", 85),
];

// Sable's loop: cage (radio and paperwork), desk, cage, anteroom check.
const routes = [
  { id: "r-sable", mode: "loop", waypoints: [wp(22, 10, 150, 90), wp(22, 8), wp(17, 9, 100, 90), wp(22, 8), wp(28, 5, 60, 0), wp(22, 8)] },
  // Early: a slow stacks loop and a full facility minute (400 ticks) at vending machine 2, the note's window.
  { id: "r-teague-early", mode: "loop", waypoints: [wp(12, 11, 400, 90), wp(12, 8), wp(12, 4), wp(1, 4), wp(1, 8), wp(7, 8)] },
  // Late: he sweeps the aisles with no machine stop, and looks down the dark passage from its archway.
  { id: "r-teague-late", mode: "loop", waypoints: [wp(6, 1, 60, 270), wp(6, 4), wp(1, 4), wp(1, 1, 30, 270), wp(1, 0), wp(13, 0, 40, 0), wp(12, 4), wp(6, 4)] },
  // At the ramp end of the desk: a runner for the dock passes within a tile of him (soak: reckless 17.5% -> 10%).
  // His chair: 12 s down the lit ramp, 8 s toward the vending corner. The ramp top is 3 tiles off, so the ramp is a
  // timed dash on his turn, not a one-tile catch (critic round 4 L4-5).
  { id: "r-lowell-desk", mode: "loop", waypoints: [wp(16, 10, 240, 90), wp(16, 10, 160, 180)], leash: 3 },
  // The alert post (an early-opened vault found at roll call, or a missed roll call): the anteroom, door and vault.
  { id: "r-lowell-alert", mode: "loop", waypoints: [wp(28, 6, 500, 180), wp(28, 6, 300, 0)], leash: 3 },
  // Alert: Teague keeps the stacks breaker, at the passage door.
  { id: "r-teague-breaker", mode: "loop", waypoints: [wp(12, 1, 400, 180), wp(12, 1, 300, 90)], leash: 3 },
  // His chair by the vault faces the corridor, then the vault door; never the passage door's corner, so the crawl
  // space by the vault is reachable from the passage while he sits.
  { id: "r-lowell-ante", mode: "loop", waypoints: [wp(28, 7, 400, 180), wp(28, 7, 400, 0)], leash: 3 },
  // One cigarette at the back of his van: he watches the rear doors and the stair mouth, then turns to the gate. Until
  // he is in the cab (04:05) the walk from the stair to the van is timed on him.
  { id: "r-driver", mode: "loop", waypoints: [wp(7, 23, 300, 0), wp(7, 23, 500, 270)] },
  // Alert: he watches the doors until the cab.
  { id: "r-driver-alert", mode: "loop", waypoints: [wp(7, 23, 2000, 270), wp(7, 23, 200, 0)] },
  { id: "r-driver-cab", mode: "loop", waypoints: [wp(12, 19, 2000, 180), wp(12, 19, 2000, 90)] },
];

const r = buildMap({
  name: "Harbour Street, basement and dock (Records Vault)",
  label: "Basement and dock",
  seed: 103,
  rows,
  legend,
  zones,
  open: [
    "h8,9", "h9,9", "h10,9", "h11,9", "h12,9", "h13,9", // stacks -> vending corner
    "h1,9", // stacks -> lockers, at the west aisle
    "v14,10", "v14,11", // vending corner -> desk
    "v20,8", // desk -> vault corridor
    "v26,7", "v26,8", // vault corridor -> anteroom
    "v6,16", "v6,17", // staff stair -> yard
    "h16,16", "h17,16", // ramp -> yard
    "v24,19", "v24,20", "v24,21", // the chained gate
    "v30,4", "v30,5", // the vault door
    "h16,13", "h17,13", // the ramp shutter
    "v20,9", "v20,10", "v20,11", "v20,12", "h20,9", "h21,9", "h23,9", "h24,9", // the cage mesh
  ],
  // The keyhole from the stacks onto the desk.
  // The wire-glass grille from the passage onto the anteroom: the dial and Lowell's chair seen from cover.
  glass: ["v14,8", "v26,3"],
  entities,
  routes,
});
writeFileSync(new URL("../../maps/c1-l3.json", import.meta.url), r.json);
console.log("c1-l3", r.counts);
