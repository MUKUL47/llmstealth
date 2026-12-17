import type { PlayStep } from "./play.js";

export const HARBOUR4_MAP_URL = new URL("../../../maps/harbour-4.json", import.meta.url);

// Keycard, locked manager door, manager lights, hide and unhide, fire-stair exit. Waypoints are tile centres on free
// tiles, axis-aligned so the run never depends on sliding along a wall.
export const HARBOUR4_WALKTHROUGH: readonly PlayStep[] = [
  { go: [1.5, 6.5] },
  { go: [3.5, 6.5] },
  { go: [3.5, 4.5] },
  { go: [8.5, 4.5] },
  { go: [8.5, 1.5] },
  { go: [8.4, 1.5] },
  { use: "keycard-manager" },
  { go: [8.5, 4.5] },
  { go: [10.5, 4.5] },
  { go: [10.5, 10.5] },
  { go: [16.5, 10.5] },
  { go: [16.5, 6.6] },
  { use: "door-manager", verb: "open" },
  { go: [16.5, 4.5] },
  { go: [15.2, 4.5] },
  { go: [15.2, 3.5] },
  { use: "switch-manager" },
  { go: [15.5, 4.5] },
  { go: [19.5, 4.5] },
  { go: [19.5, 1.5] },
  { go: [22.5, 1.5] },
  { use: "cabinet-manager", verb: "hide" },
  { use: "cabinet-manager" },
  { go: [19.5, 1.5] },
  { go: [19.5, 4.5] },
  { go: [16.5, 4.5] },
  { go: [16.5, 10.5] },
  { go: [17.5, 10.5] },
  { go: [17.5, 12.5] },
  { go: [21.5, 12.5] },
  { use: "exit-stair" },
];

// The demo run on the play profile: out of the dark spawn pocket, a crouch along the open plan, keycard, a coin into
// the far corner that sends the desk guard off to pocket it (pod partitions hide the way back), a wait by the east
// door until the corridor guard has walked west, the manager door closed behind, the stub book, a wait in the dark
// office for the corridor guard to leave the hall, fire-stair exit. The first wait wins from 60 to 120+ ticks.
export const HARBOUR4_DEMO_WALKTHROUGH: readonly PlayStep[] = [
  { go: [1.5, 6.5] },
  { go: [3.5, 6.5] },
  { go: [3.5, 4.5], mode: "crouch" },
  { go: [8.5, 4.5], mode: "crouch" },
  { go: [8.5, 1.5], mode: "crouch" },
  { go: [8.4, 1.5], mode: "crouch" },
  { use: "keycard-manager" },
  { throw: [12.5, 0.8] },
  { go: [8.5, 4.5], mode: "crouch" },
  { go: [9.5, 4.5], mode: "crouch" },
  { go: [9.5, 8.5], mode: "crouch" },
  { wait: 80, mode: "crouch" },
  { go: [10.5, 8.5] },
  { go: [10.5, 10.5] },
  { go: [16.5, 10.5] },
  { go: [16.5, 6.6] },
  { use: "door-manager", verb: "open" },
  { go: [16.5, 5.0] },
  { use: "door-manager", verb: "close" },
  { go: [16.5, 4.5] },
  // The book lies on the far side of a desk; stand against the desk to reach it.
  { go: [19.62, 4.5] },
  { go: [19.62, 2.5] },
  { use: "stub-book" },
  { go: [19.5, 4.5] },
  { go: [16.5, 4.5] },
  { go: [16.5, 5.0] },
  { wait: 180, mode: "crouch" },
  { use: "door-manager", verb: "open" },
  { go: [16.5, 7.5] },
  { go: [17.5, 7.5] },
  { go: [17.5, 12.5] },
  { go: [21.5, 12.5] },
  { use: "exit-stair" },
];
