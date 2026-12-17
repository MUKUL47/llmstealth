import type { EntityId, World } from "@llmstealth/core";
import { Routine, Transform } from "@llmstealth/gameplay-base";
import { Brain, envOf } from "./brain.js";
import { Civilian } from "./civilian.js";
import { NpcMark, sq, tileCentre, unitsOf } from "./common.js";
import { resetWalk } from "./walk.js";

export { startRollCall } from "./escalation.js";

// The facility clock's NPC consequences (E1); the host passes these to world-rules' wireClock as its npc port.

// Roll calls come only from the clock's roll_call steps from now on, not from checkIn.everyTicks.
export function setClockRollCalls(world: World, on: boolean): void {
  envOf(world).clockRollCalls = on;
}

// Puts an NPC on another route from the map. He walks to its nearest waypoint first; a guard busy with a chase,
// search or order takes it up when he is back on his rounds. False when nothing changed or the route is unknown.
export function swapRoute(world: World, npc: EntityId, routeId: string): boolean {
  const route = envOf(world).routes.get(routeId);
  const r = world.isAlive(npc) ? world.get(npc, Routine) : undefined;
  if (!route || !r || r.route === routeId) return false;
  r.route = routeId;
  const u = unitsOf(world.get(npc, Transform)!);
  let wp = 0;
  let best = Infinity;
  route.waypoints.forEach((w, i) => {
    const d = sq(tileCentre(w.at.x) - u.x) + sq(tileCentre(w.at.y) - u.y);
    if (d < best) {
      best = d;
      wp = i;
    }
  });
  const b = world.get(npc, Brain);
  if (b) {
    b.wp = wp;
    b.wpDir = 1;
    b.errand = false;
    b.errandAt = 0;
    if (b.state === "patrol" || b.state === "return") {
      b.goal = false;
      b.path = [];
      b.hold = 0;
    }
  }
  const v = world.get(npc, Civilian);
  if (v) {
    v.wp = wp;
    v.hold = 0;
    if (v.state === "work") resetWalk(v);
  }
  return true;
}

// A door or light the facility changed on schedule is how it should be from now on, so guards neither close a door
// the clock opened nor relight what it turned off. value: a door is closed, a light is on.
export function expectState(world: World, e: EntityId, value: boolean): void {
  if (!world.isAlive(e) || !world.componentType(NpcMark.id)) return;
  const m = world.get(e, NpcMark);
  if (m) {
    m.start = value;
    m.byNpc = false;
  } else world.add(e, NpcMark, { start: value });
}
