import { INTENT_MAX, Mover, Role, Solid, Transform } from "@llmstealth/gameplay-base";
import { headingOf, isqrt, scale, tileToUnits, type ComponentType, type EntityId, type System, type World } from "@llmstealth/core";
import { Brain } from "./brain.js";
import { Civilian } from "./civilian.js";
import { isAlive, sq } from "./common.js";
import type { GuardState } from "./spec.js";

// NPC-to-NPC traffic rules, applied after every NPC system set its intent this tick. Integer only; NPCs are handled in
// ascending id order and every tie goes to the lower id, so a replay resolves every meeting the same way.
export interface AvoidSpec {
  // Units ahead within which another character bends the walk to the side (keep right).
  lookUnits: number;
  // Extra units on top of both radii that still count as "in the way".
  padUnits: number;
  // Ticks pressed against another character before somebody gives way.
  yieldTicks: number;
  // Ticks a yielding NPC stays passable (its disc off) so the other can walk through.
  ghostTicks: number;
  // After this many ticks still blocked, the blocked NPC turns passable itself and walks on: a brief overlap beats a
  // frozen corridor.
  lastResortTicks: number;
}

export const AVOID_SPEC: AvoidSpec = { lookUnits: 448, padUnits: 24, yieldTicks: 10, ghostTicks: 30, lastResortTicks: 40 };

// Added on an NPC's first close meeting only, so worlds where NPCs never meet keep their state hash.
export interface NpcAvoid {
  blocked: number;
  // Ticks left with the disc switched off by this system; 0 = solid as authored.
  ghost: number;
  // The character it last yielded to; it waits while still touching that one.
  yieldTo: number;
}
export const NpcAvoid: ComponentType<NpcAvoid> = {
  id: "npcAvoid",
  defaults: () => ({ blocked: 0, ghost: 0, yieldTo: 0 }),
  schema: {
    blocked: { kind: "number", int: true, min: 0 },
    ghost: { kind: "number", int: true, min: 0 },
    yieldTo: { kind: "number", int: true, min: 0 },
  },
};

// Who gives way: civilians to guards, a patrolling guard to one on a lead, a lead to a chase.
const GUARD_RANK: Record<GuardState, number> = { patrol: 1, return: 1, curious: 1, investigate: 2, search: 2, chase: 3, detain: 3 };
function rank(world: World, e: EntityId): number {
  const b = world.get(e, Brain);
  if (b) return GUARD_RANK[b.state] ?? 1;
  return world.has(e, Civilian) ? 0 : 1;
}

interface Other {
  id: EntityId;
  x: number;
  y: number;
  r: number;
  player: boolean;
  moving: boolean;
}

function others(world: World): Other[] {
  const out: Other[] = [];
  for (const e of world.query(Role, Transform)) {
    if (!isAlive(world, e)) continue;
    const s = world.get(e, Solid);
    if (!s || s.shape !== "circle") continue;
    const t = world.get(e, Transform)!;
    const m = world.get(e, Mover);
    out.push({ id: e, x: tileToUnits(t.x), y: tileToUnits(t.y), r: s.radius, player: world.get(e, Role)!.kind === "player", moving: !!m && m.moving && (m.ix !== 0 || m.iy !== 0) });
  }
  return out;
}

const floorOf = (world: World, e: EntityId) => world.get(e, Transform)!.floor;

function setGhost(world: World, e: EntityId, a: NpcAvoid, ticks: number): void {
  a.ghost = Math.max(a.ghost, ticks);
  const s = world.get(e, Solid);
  if (s) s.active = false;
}

function avoidOf(world: World, e: EntityId, fresh: Map<EntityId, NpcAvoid>): NpcAvoid {
  return fresh.get(e) ?? world.get(e, NpcAvoid) ?? fresh.set(e, world.add(e, NpcAvoid)).get(e)!;
}

const halt = (m: Mover) => {
  m.moving = false;
  m.ix = 0;
  m.iy = 0;
};

export function avoidSystem(spec: AvoidSpec = AVOID_SPEC): System {
  return {
    id: "npc.avoid",
    phase: "intent",
    run: ({ world }) => {
      const all = others(world);
      // World.add defers to the end of the phase, so components added this tick are kept here.
      const fresh = new Map<EntityId, NpcAvoid>();
      const npcs = [...world.query(Mover, Transform)].filter((e) => world.has(e, Brain) || world.has(e, Civilian)).sort((a, b) => a - b);
      for (const e of npcs) {
        if (!isAlive(world, e)) continue;
        const m = world.get(e, Mover)!;
        const t = world.get(e, Transform)!;
        const ex = tileToUnits(t.x);
        const ey = tileToUnits(t.y);
        const me = all.find((o) => o.id === e);
        const rE = me?.r ?? m.radius;
        const floor = t.floor;
        let a = world.get(e, NpcAvoid);

        // A yielding NPC waits while it still touches the one it gave way to; its disc comes back once it is clear
        // of everyone, never on top of someone.
        if (a && a.ghost > 0) {
          const touching = all.filter((o) => o.id !== e && floorOf(world, o.id) === floor && sq(o.x - ex) + sq(o.y - ey) < sq(o.r + rE));
          if (a.yieldTo !== 0 && touching.some((o) => o.id === a!.yieldTo)) halt(m);
          else a.yieldTo = 0;
          if (--a.ghost === 0) {
            if (touching.length > 0) a.ghost = 1;
            else {
              const s = world.get(e, Solid);
              if (s) s.active = true;
            }
          }
        }
        if (!m.moving || (m.ix === 0 && m.iy === 0)) {
          if (a) a.blocked = 0;
          continue;
        }

        const ix = m.ix;
        const iy = m.iy;
        const L = Math.max(1, isqrt(ix * ix + iy * iy));
        const chasing = rank(world, e) >= 3;
        let ahead: (Other & { along: number; lat: number }) | undefined;
        for (const o of all) {
          // Ghosts are walked through, so only solid characters are in the way.
          if (o.id === e || floorOf(world, o.id) !== floor || !world.get(o.id, Solid)!.active) continue;
          // A chasing guard has to reach the player, so the player is never something to walk around.
          if (o.player && chasing) continue;
          const dx = o.x - ex;
          const dy = o.y - ey;
          const along = scale(dx * ix + dy * iy, 1, L);
          // Right-hand side of the walk, with y pointing down the screen.
          const lat = scale(dx * -iy + dy * ix, 1, L);
          if (along <= 0 || along > spec.lookUnits || Math.abs(lat) >= rE + o.r + spec.padUnits) continue;
          if (!ahead || along < ahead.along) ahead = { ...o, along, lat };
        }
        if (!ahead) {
          if (a) a.blocked = 0;
          continue;
        }

        // Keep right: bend toward the right of the walk, or to the left when the other is already on the right, more
        // the closer it is. A ghost walks straight through.
        if (!(a && a.ghost > 0)) {
          const side = ahead.lat > 0 ? -1 : 1;
          const push = scale(INTENT_MAX, spec.lookUnits - ahead.along, spec.lookUnits) * side;
          let nx = ix + scale(-iy, push, INTENT_MAX);
          let ny = iy + scale(ix, push, INTENT_MAX);
          const n = Math.max(1, isqrt(nx * nx + ny * ny));
          if (n > INTENT_MAX) {
            nx = scale(nx, INTENT_MAX, n);
            ny = scale(ny, INTENT_MAX, n);
          }
          m.ix = nx;
          m.iy = ny;
        }

        const contact = ahead.along * ahead.along + ahead.lat * ahead.lat <= sq(rE + ahead.r + spec.padUnits);
        if (!contact) {
          if (a) a.blocked = 0;
          continue;
        }
        a = avoidOf(world, e, fresh);
        a.blocked++;
        if (ahead.player) {
          // Walking into somebody makes you look at them; the guard's own eyes decide the rest. It waits meanwhile.
          if (a.blocked >= spec.yieldTicks) {
            m.heading = headingOf(ahead.x - ex, ahead.y - ey);
            t.rot = (m.heading * 45) / 2;
            halt(m);
          }
          continue;
        }
        if (a.blocked === spec.yieldTicks) {
          const ro = rank(world, ahead.id);
          const re = rank(world, e);
          // An NPC standing still is in the way of one that walks; otherwise the lower rank gives way, and on equal rank
          // the higher id does.
          const iYield = !ahead.moving ? false : re !== ro ? re < ro : e > ahead.id;
          const y = iYield ? e : ahead.id;
          const ay = avoidOf(world, y, fresh);
          ay.yieldTo = iYield ? ahead.id : e;
          setGhost(world, y, ay, spec.ghostTicks);
          if (iYield) halt(m);
        } else if (a.blocked >= spec.lastResortTicks) {
          setGhost(world, e, a, spec.ghostTicks);
          a.blocked = 0;
        }
      }
    },
  };
}
