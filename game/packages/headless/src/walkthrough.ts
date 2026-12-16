import type { PlayStep } from "./play.js";

export const HARBOUR4_MAP_URL = new URL("../../../maps/harbour-4.json", import.meta.url);

// Keycard, locked manager door, manager lights, hide and unhide, fire-stair exit. Waypoints are tile centres on free
// tiles, axis-aligned so the run never depends on sliding along a wall.
export const HARBOUR4_WALKTHROUGH: readonly PlayStep[] = [
  { go: [3.5, 9.5] },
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
