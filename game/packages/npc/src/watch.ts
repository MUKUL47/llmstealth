import type { ComponentType, EntityId, GameEvent, System, World } from "@llmstealth/core";
import { MAX_MOVER_RADIUS, Mover, Role, Routine, Solid, Transform, occupancyOf } from "@llmstealth/gameplay-base";
import { NPC_EVENTS, envOf } from "./brain.js";
import { isAlive, takeInbox, tileOfUnits, unitsOf } from "./common.js";
import { doorSignature, pathFinderOf } from "./path.js";
import { headingOfRot } from "@llmstealth/senses";
import { ensureObserver, observerActive, observerKind, setObserverActive } from "./senses-adapter.js";
import type { DroneSpec, OperatorSpec } from "./spec.js";
import { WALK_DEFAULTS, WALK_SCHEMA, halt, resetWalk, walkTo, type Walk, type WalkCtx } from "./walk.js";

export const WATCH_LISTENS = ["spot", "feed_looped", "feed_restored", "power_cut", "power_restored", "alarm_level"] as const;

// A camera has no body brain: its spots go to an operator at the monitors. `circuit` matches power_cut/power_restored.
export interface CameraFeed {
  looped: boolean;
  powered: boolean;
  circuit: string;
}
export const CameraFeed: ComponentType<CameraFeed> = {
  id: "cameraFeed",
  defaults: () => ({ looped: false, powered: true, circuit: "" }),
  schema: { looped: { kind: "bool" }, powered: { kind: "bool" }, circuit: { kind: "string" } },
};

// The operator's one pending confirmation; later spots while confirming only move the point.
export interface Watcher {
  pending: boolean;
  camera: number;
  x: number;
  y: number;
  timer: number;
}
const int = { kind: "number", int: true } as const;
export const Watcher: ComponentType<Watcher> = {
  id: "npcWatcher",
  defaults: () => ({ pending: false, camera: 0, x: 0, y: 0, timer: 0 }),
  schema: { pending: { kind: "bool" }, camera: { ...int, min: 0 }, x: int, y: int, timer: { ...int, min: 0 } },
};

export interface Drone extends Walk {
  flying: boolean;
  wp: number;
  // Last world-rules alarm level, kept per drone so it is saved.
  level: string;
  homeX: number;
  homeY: number;
}
export const Drone: ComponentType<Drone> = {
  id: "npcDrone",
  defaults: () => ({ ...WALK_DEFAULTS(), flying: false, wp: 0, level: "calm", homeX: 0, homeY: 0 }),
  schema: { ...WALK_SCHEMA, flying: { kind: "bool" }, wp: { ...int, min: 0 }, level: { kind: "string" }, homeX: int, homeY: int },
};

export interface AlarmRaisedEvent {
  npc: EntityId;
  camera: EntityId;
  x: number;
  y: number;
  tick: number;
}
export interface CameraCallEvent {
  camera: EntityId;
  operator: EntityId;
  x: number;
  y: number;
  tick: number;
}

const byRole = (world: World, kind: string): EntityId[] =>
  world.query(Role as ComponentType<unknown>, Transform as ComponentType<unknown>).filter((e) => world.get(e, Role)!.kind === kind);

const usable = (world: World, cam: EntityId): boolean => {
  const f = world.isAlive(cam) ? world.get(cam, CameraFeed) : undefined;
  return !!f && f.powered && !f.looped && observerActive(world, cam);
};

const idList = (p: Record<string, unknown>, one: string, many: string): EntityId[] | undefined =>
  typeof p[one] === "number" ? [p[one] as EntityId] : Array.isArray(p[many]) ? (p[many] as EntityId[]) : undefined;

export function watchSystem(op: OperatorSpec, drone: DroneSpec): System {
  return {
    id: "npc.watch",
    phase: "intent",
    run: ({ world, bus, tick }) => {
      const box = takeInbox(bus, "npc.watch", WATCH_LISTENS);
      const env = envOf(world);
      // Senses cameras get a feed the first time they are seen; levels can author one to set a circuit.
      if (world.componentType("observer")) {
        for (const e of world.query(world.componentType("observer")!, Transform as ComponentType<unknown>)) {
          if (!world.has(e, CameraFeed) && observerKind(world, e) === "camera") world.add(e, CameraFeed, {});
        }
      }
      const cams = world.query(CameraFeed as ComponentType<unknown>);
      const ops = byRole(world, "operator");
      for (const e of ops) if (!world.has(e, Watcher)) world.add(e, Watcher, {});
      const drones = byRole(world, "drone");
      for (const ev of box) {
        const p = ev.payload as Record<string, unknown>;
        switch (ev.type) {
          case "feed_looped":
          case "feed_restored":
            for (const cam of idList(p, "camera", "cameras") ?? cams) {
              const f = world.isAlive(cam) ? world.get(cam, CameraFeed) : undefined;
              if (f) f.looped = ev.type === "feed_looped";
            }
            break;
          case "power_cut":
          case "power_restored": {
            const circuit = typeof p.circuit === "string" ? p.circuit : "";
            for (const cam of cams) {
              const f = world.get(cam, CameraFeed)!;
              if (circuit === "" || f.circuit === circuit) f.powered = ev.type === "power_restored";
            }
            break;
          }
          case "spot":
            cameraSpot(world, bus, tick, op, p.observer as EntityId, p.x as number, p.y as number, ev);
            break;
          case "alarm_level":
            for (const d of drones) if (world.has(d, Drone)) world.get(d, Drone)!.level = typeof p.level === "string" ? p.level : "calm";
            break;
        }
      }
      for (const o of ops) confirm(world, bus, tick, o);
      const occ = occupancyOf(world);
      if (!occ) return;
      const pf = pathFinderOf(world, occ);
      pf.setEpoch(doorSignature(world));
      const c: WalkCtx = { world, bus, tick, occ, pf };
      for (const d of drones) fly(c, drone, d, env.routes, env.detection);
    },
  };
}

function cameraSpot(world: World, bus: WalkCtx["bus"], tick: number, op: OperatorSpec, cam: EntityId, x: number, y: number, parent: GameEvent): void {
  if (!usable(world, cam)) return;
  const operator = byRole(world, "operator").find((o) => isAlive(world, o));
  if (operator === undefined) return;
  const w = world.get(operator, Watcher);
  if (!w) return;
  w.x = x;
  w.y = y;
  if (w.pending) return;
  Object.assign(w, { pending: true, camera: cam, timer: op.confirmTicks });
  bus.emit("camera_call", { camera: cam, operator, x, y, tick } satisfies CameraCallEvent, parent);
}

// The alarm goes out only if, at the end of the confirm delay, the operator is still up and the feed still live: a
// loop or a power cut during the delay leaves the operator with nothing to confirm.
function confirm(world: World, bus: WalkCtx["bus"], tick: number, o: EntityId): void {
  const w = world.get(o, Watcher);
  if (!w?.pending) return;
  if (!isAlive(world, o) || !usable(world, w.camera)) {
    w.pending = false;
    return;
  }
  if (--w.timer > 0) return;
  w.pending = false;
  bus.emit(NPC_EVENTS.alarmRaised, { npc: o, camera: w.camera, x: w.x, y: w.y, tick } satisfies AlarmRaisedEvent);
}

function fly(c: WalkCtx, spec: DroneSpec, e: EntityId, routes: ReturnType<typeof envOf>["routes"], detection: Parameters<typeof ensureObserver>[0]): void {
  const { world } = c;
  // Components added during a run land after it, so a new drone starts flying logic next tick.
  if (!world.has(e, Mover) || !world.has(e, Drone)) {
    const s = world.get(e, Solid);
    const t = world.get(e, Transform)!;
    if (!world.has(e, Mover)) world.add(e, Mover, { radius: Math.min(s?.shape === "circle" ? s.radius : 64, MAX_MOVER_RADIUS), heading: headingOfRot(t.rot) });
    ensureObserver(detection, world, e, "drone", false);
    const u = unitsOf(t);
    if (!world.has(e, Drone)) world.add(e, Drone, { homeX: u.x, homeY: u.y });
    return;
  }
  const d = world.get(e, Drone)!;
  const m = world.get(e, Mover)!;
  if (!isAlive(world, e)) {
    halt(m);
    setObserverActive(world, e, false);
    return;
  }
  const wake = spec.wakeOn.includes(d.level);
  if (wake && !d.flying) {
    d.flying = true;
    resetWalk(d);
    c.bus.emit(NPC_EVENTS.state, { npc: e, from: "docked", to: "patrol", tick: c.tick });
  }
  setObserverActive(world, e, d.flying);
  if (!d.flying) {
    halt(m);
    return;
  }
  if (!wake) {
    // Back to the dock; it docks (and its eye goes dark) on arrival.
    if (walkTo(c, e, d, tileOfUnits(d.homeX, d.homeY), spec.speed) === "moving") return;
    d.flying = false;
    resetWalk(d);
    setObserverActive(world, e, false);
    c.bus.emit(NPC_EVENTS.state, { npc: e, from: "patrol", to: "docked", tick: c.tick });
    return;
  }
  const route = routes.get(world.get(e, Routine)?.route ?? "");
  const w = route?.waypoints[d.wp];
  if (!route || !w) {
    halt(m);
    return;
  }
  if (walkTo(c, e, d, { x: w.at.x, y: w.at.y }, spec.speed) === "moving") return;
  resetWalk(d);
  d.wp = (d.wp + 1) % route.waypoints.length;
}
