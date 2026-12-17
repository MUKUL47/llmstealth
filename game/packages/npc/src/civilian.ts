import { tileToUnits, unitsToTile, type ComponentType, type EntityId, type GameEvent, type System } from "@llmstealth/core";
import { MAX_MOVER_RADIUS, Mover, Role, Routine, Solid, Transform, occupancyOf } from "@llmstealth/gameplay-base";
import { Brain, NPC_EVENTS, envOf, type NpcRoute } from "./brain.js";
import { grabbedSet, isAlive, isCarriedBody, jitterTicks, sees, sq, takeInbox, tileCentre, tileOfUnits, unitsOf } from "./common.js";
import { doorSignature, pathFinderOf } from "./path.js";
import { bodies, type ReportEvent } from "./reactions.js";
import { ensureObserver } from "./senses-adapter.js";
import { headingOfRot, type WitnessEvent } from "@llmstealth/senses";
import { CIVILIAN_STATES, type CivilianSpec, type CivilianState } from "./spec.js";
import { WALK_DEFAULTS, WALK_SCHEMA, halt, resetWalk, walkTo, type Walk, type WalkCtx } from "./walk.js";

export const CIVILIAN_LISTENS = ["witness", "takedown"] as const;

// A civilian works its route (each waypoint pause is a job: desk, kitchen, a cleaner's stop), and on a witness, a body
// or a seen take-down runs to the nearest guard and reports the point. Panic decays: shaken, then back to work.
export interface Civilian extends Walk {
  state: CivilianState;
  timer: number;
  wp: number;
  hold: number;
  // Guard being fled to; 0 = none.
  to: number;
  rx: number;
  ry: number;
  // Bodies this civilian has already reported.
  known: number[];
  repath: number;
  homeX: number;
  homeY: number;
  // Knocked out last tick, so waking is seen as a change.
  down: boolean;
}

const int = { kind: "number", int: true } as const;
export const Civilian: ComponentType<Civilian> = {
  id: "npcCivilian",
  defaults: () => ({ ...WALK_DEFAULTS(), state: "work", timer: 0, wp: 0, hold: 0, to: 0, rx: 0, ry: 0, known: [], repath: 0, homeX: 0, homeY: 0, down: false }),
  schema: {
    ...WALK_SCHEMA,
    state: { kind: "string", enum: CIVILIAN_STATES },
    timer: int,
    wp: { ...int, min: 0 },
    hold: { ...int, min: 0 },
    to: { ...int, min: 0 },
    rx: int,
    ry: int,
    known: { kind: "list", of: int, maxLength: 256 },
    repath: { ...int, min: 0 },
    homeX: int,
    homeY: int,
    down: { kind: "bool" },
  },
};

export function civilianSystem(spec: CivilianSpec): System {
  return {
    id: "npc.civilians",
    phase: "intent",
    run: ({ world, bus, tick }) => {
      const box = takeInbox(bus, "npc.civilians", CIVILIAN_LISTENS);
      const occ = occupancyOf(world);
      if (!occ) return;
      const pf = pathFinderOf(world, occ);
      pf.setEpoch(doorSignature(world));
      const env = envOf(world);
      const c: WalkCtx = { world, bus, tick, occ, pf };
      const grabbed = grabbedSet(world);
      for (const e of world.query(Role as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
        if (world.get(e, Role)!.kind !== "civilian") continue;
        if (!world.has(e, Civilian) || !world.has(e, Mover)) {
          attach(c, e, env.routes, env.detection);
          continue;
        }
        const m = world.get(e, Mover)!;
        const v = world.get(e, Civilian)!;
        if (!isAlive(world, e) || isCarriedBody(world, e)) {
          v.down = true;
          halt(m);
          continue;
        }
        if (grabbed.has(e)) {
          halt(m);
          continue;
        }
        const t = world.get(e, Transform)!;
        const eye = unitsOf(t);
        if (v.down) {
          // F29: waking up, the civilian goes to the nearest guard and reports where it was put down.
          v.down = false;
          v.state = "work";
          alarm(c, spec, e, v, eye.x, eye.y);
        }
        for (const ev of box) {
          if (ev.type === "witness") {
            const p = ev.payload as WitnessEvent;
            if (p.observer === e) alarm(c, spec, e, v, p.x, p.y, ev);
            continue;
          }
          // Combat's takedown carries no point: the victim's position is where it happened.
          const tt = world.get((ev.payload as { target: EntityId }).target, Transform);
          if (!tt || tt.floor !== t.floor) continue;
          const at = unitsOf(tt);
          if (sees(occ, t.floor, eye.x, eye.y, m.heading, at.x, at.y, spec.takedownUnits, spec.bodyCosHalf)) alarm(c, spec, e, v, at.x, at.y, ev);
        }
        for (const body of bodies(c)) {
          if (v.known.includes(body)) continue;
          const bt = world.get(body, Transform)!;
          const at = unitsOf(bt);
          if (bt.floor !== t.floor || !sees(occ, t.floor, eye.x, eye.y, m.heading, at.x, at.y, spec.bodyUnits, spec.bodyCosHalf)) continue;
          v.known.push(body);
          alarm(c, spec, e, v, at.x, at.y);
        }
        step(c, spec, e, v, m, env.routes);
      }
    },
  };
}

function attach(c: WalkCtx, e: EntityId, routes: Map<string, NpcRoute>, detection: Parameters<typeof ensureObserver>[0]): void {
  const { world } = c;
  if (!world.has(e, Mover)) {
    const s = world.get(e, Solid);
    world.add(e, Mover, { radius: Math.min(s?.shape === "circle" ? s.radius : 77, MAX_MOVER_RADIUS), heading: headingOfRot(world.get(e, Transform)!.rot) });
  }
  ensureObserver(detection, world, e, "civilian");
  if (world.has(e, Civilian)) return;
  const t = world.get(e, Transform)!;
  const u = unitsOf(t);
  const route = routes.get(world.get(e, Routine)?.route ?? "");
  let wp = 0;
  let best = Infinity;
  route?.waypoints.forEach((w, i) => {
    const d = sq(tileCentre(w.at.x) - u.x) + sq(tileCentre(w.at.y) - u.y);
    if (d < best) {
      best = d;
      wp = i;
    }
  });
  world.add(e, Civilian, { wp, homeX: u.x, homeY: u.y });
}

function nearestGuard(c: WalkCtx, e: EntityId): EntityId | undefined {
  const { world } = c;
  const t = world.get(e, Transform)!;
  const u = unitsOf(t);
  let best: EntityId | undefined;
  let bestD = Infinity;
  for (const g of world.query(Brain as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    const gt = world.get(g, Transform)!;
    if (gt.floor !== t.floor || !isAlive(world, g)) continue;
    const gu = unitsOf(gt);
    const d = sq(gu.x - u.x) + sq(gu.y - u.y);
    if (d < bestD) {
      bestD = d;
      best = g;
    }
  }
  return best;
}

function alarm(c: WalkCtx, spec: CivilianSpec, e: EntityId, v: Civilian, x: number, y: number, parent?: GameEvent): void {
  v.rx = x;
  v.ry = y;
  if (v.state === "flee") return;
  const g = nearestGuard(c, e);
  resetWalk(v);
  v.hold = 0;
  if (g === undefined) {
    enterState(c, spec, e, v, "shaken", parent);
    return;
  }
  v.to = g;
  enterState(c, spec, e, v, "flee", parent);
}

function enterState(c: WalkCtx, spec: CivilianSpec, e: EntityId, v: Civilian, to: CivilianState, parent?: GameEvent): void {
  const from = v.state;
  v.state = to;
  v.timer = to === "flee" ? spec.fleeTicks : to === "shaken" ? spec.shakenTicks : 0;
  v.repath = 0;
  if (to !== "flee") v.to = 0;
  c.bus.emit(NPC_EVENTS.state, { npc: e, from, to, tick: c.tick }, parent);
}

function step(c: WalkCtx, spec: CivilianSpec, e: EntityId, v: Civilian, m: Mover, routes: Map<string, NpcRoute>): void {
  const { world } = c;
  switch (v.state) {
    case "flee": {
      if (!isAlive(world, v.to)) {
        const g = nearestGuard(c, e);
        if (g === undefined) return enterState(c, spec, e, v, "shaken");
        v.to = g;
      }
      if (--v.timer <= 0) return enterState(c, spec, e, v, "shaken");
      const gt = world.get(v.to, Transform)!;
      const gu = unitsOf(gt);
      const u = unitsOf(world.get(e, Transform)!);
      if (sq(gu.x - u.x) + sq(gu.y - u.y) <= sq(spec.reportUnits)) {
        halt(m);
        c.bus.emit(NPC_EVENTS.report, { npc: e, to: v.to, x: v.rx, y: v.ry, tick: c.tick } satisfies ReportEvent);
        return enterState(c, spec, e, v, "shaken");
      }
      // The guard keeps walking, so the goal tile is refreshed every few ticks.
      if (++v.repath >= spec.repathTicks) {
        v.repath = 0;
        resetWalk(v);
      }
      walkTo(c, e, v, tileOfUnits(gu.x, gu.y), spec.runSpeed);
      return;
    }
    case "shaken":
      halt(m);
      if (--v.timer <= 0) {
        resetWalk(v);
        enterState(c, spec, e, v, "work");
      }
      return;
    case "work": {
      if (v.hold > 0) {
        v.hold--;
        halt(m);
        return;
      }
      const route = routes.get(world.get(e, Routine)?.route ?? "");
      const w = route?.waypoints[v.wp];
      const goal = w ? { x: w.at.x, y: w.at.y } : tileOfUnits(v.homeX, v.homeY);
      const r = walkTo(c, e, v, goal, spec.walkSpeed);
      if (r === "moving") return;
      if (!route || !w) return;
      resetWalk(v);
      v.hold = jitterTicks(world, w.pause ?? 0, spec.pauseJitterPermille);
      if (w.face !== undefined) {
        const t = world.get(e, Transform)!;
        t.rot = w.face;
        m.heading = ((Math.round((w.face * 16) / 360) % 16) + 16) % 16;
      }
      // Civilian schedules always loop: a day of work repeats.
      v.wp = (v.wp + 1) % route.waypoints.length;
      return;
    }
  }
}

// Something carried by an NPC (a cleaner's cart, a tray) follows it at a fixed offset, after movement.
export interface Carried {
  by: EntityId;
  ox: number;
  oy: number;
}
export const Carried: ComponentType<Carried> = {
  id: "npcCarried",
  // Always authored with a real carrier; the schema needs a valid id even in the default.
  defaults: () => ({ by: 1, ox: 0, oy: 0 }),
  schema: { by: { kind: "entityRef" }, ox: int, oy: int },
};

export const carrySystem: System = {
  id: "npc.carry",
  phase: "move",
  after: ["base.collision-move"],
  run: ({ world }) => {
    let moved = false;
    for (const e of world.query(Carried as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
      const k = world.get(e, Carried)!;
      const ct = world.isAlive(k.by) ? world.get(k.by, Transform) : undefined;
      if (!ct || !isAlive(world, k.by)) continue;
      const t = world.get(e, Transform)!;
      const x = unitsToTile(tileToUnits(ct.x) + k.ox);
      const y = unitsToTile(tileToUnits(ct.y) + k.oy);
      if (t.x === x && t.y === y && t.floor === ct.floor) continue;
      t.x = x;
      t.y = y;
      t.floor = ct.floor;
      moved = true;
    }
    if (moved) occupancyOf(world)?.sync(world);
  },
};
