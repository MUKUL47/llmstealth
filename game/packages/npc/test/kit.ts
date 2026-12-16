import { PluginManager, Scheduler, World, type EntityId, type GameEvent } from "@llmstealth/core";
import {
  Health,
  Inventory,
  Lockable,
  Role,
  Routine,
  Solid,
  Transform,
  actorsPlugin,
  basePlugin,
  bindOccupancy,
  moverPlugin,
  objectsPlugin,
  solidPlugin,
  type OccupancyMap,
  type RoleKind,
} from "@llmstealth/gameplay-base";
import { bindNpcWorld, createNpcPlugin, type BrainSpec, type NpcRoute } from "../src/index.ts";

export interface Sim {
  world: World;
  sched: Scheduler;
  log: GameEvent[];
  step(n?: number): void;
  emit(type: string, payload: unknown): void;
}

export function makeSim(seed = 1, spec?: BrainSpec): Sim {
  const world = new World(seed);
  const sched = new Scheduler(world, 0.05);
  const pm = new PluginManager({
    registerComponent: (t) => world.register(t),
    hasComponent: (id) => world.componentType(id) !== undefined,
    registerSystem: (s, o) => sched.addSystem(s, o),
  });
  const r = pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createNpcPlugin(spec)]);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const log: GameEvent[] = [];
  sched.bus.on("*", (e) => void log.push(e));
  return {
    world,
    sched,
    log,
    step: (n = 1) => sched.run(n),
    emit: (type, payload) => void sched.bus.emit(type, payload),
  };
}

export function character(world: World, kind: RoleKind, x: number, y: number, opts: { route?: string; rot?: number; keys?: string[] } = {}): EntityId {
  const e = world.create();
  world.add(e, Transform, { x, y, rot: opts.rot ?? 0 });
  world.add(e, Role, { kind });
  world.add(e, Solid, { blocks: "move", shape: "circle", radius: kind === "player" ? 90 : 77 });
  if (kind !== "player") {
    world.add(e, Routine, { route: opts.route ?? "" });
    world.add(e, Health, {});
  }
  if (opts.keys) world.add(e, Inventory, { keys: opts.keys });
  return e;
}

// Edge door on the v line at tile x, row y.
export function door(world: World, x: number, y: number, open: boolean, lock?: string): EntityId {
  const e = world.create();
  world.add(e, Transform, { x, y, rot: 90 });
  world.add(e, Solid, { blocks: "both", shape: "edge", w: 1, active: !open });
  world.add(e, Lockable, lock ? { locked: true, key: lock } : {});
  return e;
}

export function bind(sim: Sim, map: OccupancyMap, routes: NpcRoute[] = []): void {
  bindOccupancy(sim.world, map);
  bindNpcWorld(sim.world, { routes });
}

// 14 x 8 room split by a wall on the v line x = 7, with a one-tile gap at row 4 for a door.
export const SPLIT_MAP: OccupancyMap = {
  size: { w: 14, h: 8 },
  floors: [{ id: 0, blocks: [], edges: [{ x: 7, y: 0, len: 4, axis: "v" }, { x: 7, y: 5, len: 3, axis: "v" }] }],
};

export const OPEN_MAP: OccupancyMap = { size: { w: 20, h: 12 }, floors: [{ id: 0, blocks: [] }] };

export const states = (log: GameEvent[], npc: EntityId): string[] =>
  log.filter((e) => e.type === "state" && (e.payload as { npc: number }).npc === npc).map((e) => (e.payload as { to: string }).to);
