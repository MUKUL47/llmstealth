import { UNITS_PER_TILE as U, isqrt, tileToUnits, truncDiv, type ComponentType, type EntityId, type EventBus, type GameEvent, type Plugin, type World } from "@llmstealth/core";
import { Health, Role, Solid, Transform, occupancyOf, solidEdges, type Occupancy } from "@llmstealth/gameplay-base";
import type { DampingKind, DetectionConfig, HearingConfig, HearingSurfaces, ObserverKind } from "./config.js";
import { walkCost } from "./ray.js";
import { Detection, Observer } from "./vision.js";

export const HEARING_EVENTS = {
  noise: "noise",
  heard: "heard",
  // World Rules' door events, matched by string so this package never imports it.
  doorOpened: "door_opened",
  doorClosed: "door_closed",
} as const;

// Any package may emit this. radius and level, when given, are the source's own reach and loudness and win over
// hearing.sources[source]; without them the source id must be in the table.
export interface NoiseEvent {
  x: number;
  y: number;
  level?: number;
  radius?: number;
  source: string;
  actor?: EntityId;
  // Defaults to the actor's floor, else 0.
  floor?: number;
  // "player": only the player's ears (audio) hear it; observers ignore it, so guards never hear each other's steps.
  audience?: "player";
  // Heard at all means go and look, like the source's investigateAlways (a run step on a hard floor).
  alerting?: boolean;
  tick?: number;
}

export interface HeardEvent {
  observer: EntityId;
  // Where the noise came from, not where the player is now.
  x: number;
  y: number;
  // 1..100 after distance and damping.
  level: number;
  source: string;
  actor: EntityId;
  // Loud enough to go and look at once, or the meter reached hearing's cap.
  investigate: boolean;
  tick: number;
}

const int = { kind: "number", int: true } as const;

// Distance the player covered since the last footstep, so steps come per stride, not per tick.
export interface Footfall {
  x: number;
  y: number;
  primed: boolean;
  travelled: number;
}
export const Footfall: ComponentType<Footfall> = {
  id: "footfall",
  defaults: () => ({ x: 0, y: 0, primed: false, travelled: 0 }),
  schema: { x: int, y: int, primed: { kind: "bool" }, travelled: { kind: "number", int: true, min: 0 } },
};

export type Gait = "crouch" | "sneak" | "walk" | "run";

// Map-free core of hearing, mirrored by hear() in content/design/validate-detection.mjs.
export function hearLevel(h: HearingConfig, kind: ObserverKind, radius: number, level: number, d: number, cost: number): number {
  const o = h.observers[kind];
  if (radius <= 0 || level <= 0) return 0;
  const hr = truncDiv(radius * o.rangePermille, 1000);
  const reach = hr - cost;
  if (hr <= 0 || d > reach) return 0;
  return Math.max(1, truncDiv(level * (reach - d), hr));
}

export function hearingCap(cfg: DetectionConfig): number {
  return cfg.stages.find((s) => s.id === cfg.hearing!.maxStage)!.from;
}

const doorKey = (floor: number, axis: string, x: number, y: number) => `${floor}:${axis}:${x}:${y}`;

// Open doors are inactive edge solids, which the occupancy grid drops; they are still a doorway with a door in it.
function openDoorEdges(world: World): Set<string> {
  const out = new Set<string>();
  if (!world.componentType(Solid.id)) return out;
  for (const e of world.query(Solid as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    const s = world.get(e, Solid)!;
    if (s.active || s.shape !== "edge") continue;
    const t = world.get(e, Transform)!;
    for (const [axis, x, y] of solidEdges(t, s)) out.add(doorKey(t.floor, axis, x, y));
  }
  return out;
}

export function soundCost(h: HearingConfig, occ: Occupancy | undefined, openDoors: Set<string>, floor: number, x0: number, y0: number, x1: number, y1: number, limit: number): number {
  if (!occ) return 0;
  const d = h.damping;
  const edgeKind = (axis: "h" | "v", ex: number, ey: number): DampingKind | undefined => {
    const move = occ.isEdgeWall(floor, axis, ex, ey, "move");
    const sight = occ.isEdgeWall(floor, axis, ex, ey, "sight");
    if (move && sight) return "wall";
    if (occ.edgeBlockersAt(floor, axis, ex, ey, "move").length > 0 || occ.edgeBlockersAt(floor, axis, ex, ey, "sight").length > 0) return "closedDoor";
    if (move) return "window";
    if (sight) return "curtain";
    return openDoors.has(doorKey(floor, axis, ex, ey)) ? "openDoor" : undefined;
  };
  let sum = walkCost(
    x0,
    y0,
    x1,
    y1,
    (axis, ex, ey) => {
      const k = edgeKind(axis, ex, ey);
      return k ? d[k] : 0;
    },
    (tx, ty) => (occ.isBlock(floor, tx, ty) ? d.block : 0),
    limit,
  );
  // Angled walls damp like the edge wall of the same kind.
  for (const s of occ.segmentsCrossed(floor, x0, y0, x1, y1)) {
    if (sum >= limit) break;
    sum += d[s.blocks === "both" ? "wall" : s.blocks === "move" ? "window" : "curtain"];
  }
  return sum;
}

// The actions package owns `stance` and `action`; read by id so this package never imports it.
function gaitOf(world: World, e: EntityId, speed: number, cfg: DetectionConfig): Gait {
  const st = world.componentType("stance");
  if (st && world.has(e, st) && (world.get(e, st) as { crouched?: unknown }).crouched === true) return "crouch";
  const at = world.componentType("action");
  const mode = at && world.has(e, at) ? (world.get(e, at) as { mode?: unknown }).mode : undefined;
  if (mode === "crouch" || mode === "sneak" || mode === "walk" || mode === "run") return mode;
  const s = cfg.stance ?? { sneakSpeed: 18, walkSpeed: 22 };
  return speed <= s.sneakSpeed ? "sneak" : speed <= s.walkSpeed ? "walk" : "run";
}

// The floor under a point in units: a surface id ("carpet") or a zone kind ("office"); undefined when outside every zone. Maps
// live outside this package, so the host binds the lookup per world, as it does for zones.
export type SurfaceLookup = (floor: number, x: number, y: number) => string | undefined;
const surfaceLookups = new WeakMap<World, SurfaceLookup>();
export function bindSurfaces(world: World, lookup: SurfaceLookup): void {
  surfaceLookups.set(world, lookup);
}

export function surfaceFactor(s: HearingSurfaces | undefined, id: string | undefined): number {
  if (!s) return 1000;
  const surface = id === undefined ? s.default : s.factor[id] !== undefined ? id : (s.byKind[id] ?? s.default);
  return s.factor[surface] ?? 1000;
}

const roleOf = (world: World, e: EntityId) => (world.componentType(Role.id) && world.isAlive(e) ? world.get(e, Role)?.kind : undefined);

function stepFootsteps(world: World, cfg: DetectionConfig, emit: (p: NoiseEvent) => void, tick: number): void {
  const h = cfg.hearing!;
  if (!world.componentType(Role.id)) return;
  for (const e of world.query(Role as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    if (world.get(e, Role)!.kind !== "player") continue;
    const t = world.get(e, Transform)!;
    const x = tileToUnits(t.x);
    const y = tileToUnits(t.y);
    const f = world.get(e, Footfall) ?? world.add(e, Footfall);
    const speed = f.primed ? isqrt((x - f.x) * (x - f.x) + (y - f.y) * (y - f.y)) : 0;
    f.x = x;
    f.y = y;
    f.primed = true;
    if (speed === 0) continue;
    f.travelled += speed;
    const gait = gaitOf(world, e, speed, cfg);
    const stride = h.strideByGait?.[gait] ?? h.strideUnits;
    if (f.travelled < stride) continue;
    f.travelled %= stride;
    const source = `footstep.${gait}`;
    const s = h.sources[source];
    if (!s || s.radius <= 0 || s.level <= 0) continue;
    const factor = surfaceFactor(h.surfaces, surfaceLookups.get(world)?.(t.floor, x, y));
    const radius = Math.max(truncDiv(s.radius * factor, 1000), s.minRadius ?? 0);
    if (radius <= 0) continue;
    const alerting = s.investigateFromSurface !== undefined && factor >= s.investigateFromSurface;
    emit({ x, y, level: s.level, radius, source, actor: e, floor: t.floor, ...(alerting ? { alerting } : {}), tick });
  }
}

const inboxes = new WeakMap<EventBus, GameEvent[]>();

// Plugins get no bus at install time, so the system subscribes on its first run; events flushed at the end of tick N
// are heard in tick N+1, footsteps this system emitted included.
function takeInbox(bus: EventBus): GameEvent[] {
  let box = inboxes.get(bus);
  if (!box) {
    const b: GameEvent[] = [];
    for (const type of [HEARING_EVENTS.noise, HEARING_EVENTS.doorOpened, HEARING_EVENTS.doorClosed]) bus.on(type, (e) => void b.push(e));
    inboxes.set(bus, b);
    box = b;
  }
  return box.splice(0, box.length);
}

interface Resolved {
  x: number;
  y: number;
  floor: number;
  radius: number;
  level: number;
  source: string;
  actor: EntityId;
  alerting: boolean;
}

function resolve(world: World, h: HearingConfig, ev: GameEvent): Resolved | undefined {
  if (ev.type === HEARING_EVENTS.noise) {
    const p = ev.payload as NoiseEvent;
    if (p.audience === "player") return undefined;
    const s = h.sources[p.source];
    const radius = p.radius ?? s?.radius;
    const level = p.level ?? s?.level;
    if (radius === undefined || level === undefined) return undefined;
    const actor = p.actor ?? 0;
    const floor = p.floor ?? (actor && world.isAlive(actor) ? world.get(actor, Transform)?.floor : undefined) ?? 0;
    return { x: p.x, y: p.y, floor, radius, level, source: p.source, actor, alerting: p.alerting === true };
  }
  const p = ev.payload as { door: EntityId; actor?: EntityId };
  const source = ev.type === HEARING_EVENTS.doorOpened ? "door.open" : "door.close";
  const s = h.sources[source];
  if (!s || !world.isAlive(p.door)) return undefined;
  const t = world.get(p.door, Transform);
  if (!t) return undefined;
  const sol = world.componentType(Solid.id) ? world.get(p.door, Solid) : undefined;
  const edges = sol ? solidEdges(t, sol) : [];
  let x = tileToUnits(t.x);
  let y = tileToUnits(t.y);
  if (edges.length > 0) {
    const [axis, ex, ey] = edges[0]!;
    const half = truncDiv(edges.length * U, 2);
    x = axis === "h" ? ex * U + half : ex * U;
    y = axis === "h" ? ey * U : ey * U + half;
  }
  return { x, y, floor: t.floor, radius: s.radius, level: s.level, source, actor: p.actor ?? 0, alerting: false };
}

function isDown(world: World, e: EntityId): boolean {
  const t = world.componentType(Health.id) as ComponentType<Health> | undefined;
  return !!t && world.has(e, t) && world.get(e, t)!.state !== "alive";
}

export function hearNoises(world: World, cfg: DetectionConfig, events: readonly GameEvent[], tick: number, emit: (p: HeardEvent) => void): void {
  const h = cfg.hearing!;
  if (events.length === 0) return;
  const occ = occupancyOf(world);
  const openDoors = openDoorEdges(world);
  const cap = hearingCap(cfg);
  const observers = world.query(Observer as ComponentType<unknown>, Transform as ComponentType<unknown>);
  for (const ev of events) {
    const n = resolve(world, h, ev);
    if (!n || n.radius <= 0 || n.level <= 0) continue;
    const role = n.actor ? roleOf(world, n.actor) : undefined;
    if (role !== undefined && role !== "player" && !(h.sources[n.source]?.fromNpc ?? false)) continue;
    for (const e of observers) {
      if (e === n.actor) continue;
      const obs = world.get(e, Observer)!;
      const t = world.get(e, Transform)!;
      if (!obs.active || t.floor !== n.floor || isDown(world, e)) continue;
      const hr = truncDiv(n.radius * h.observers[obs.kind].rangePermille, 1000);
      const ex = tileToUnits(t.x);
      const ey = tileToUnits(t.y);
      const d = isqrt((ex - n.x) * (ex - n.x) + (ey - n.y) * (ey - n.y));
      if (hr <= 0 || d > hr) continue;
      const cost = soundCost(h, occ, openDoors, n.floor, n.x, n.y, ex, ey, hr - d + 1);
      const level = hearLevel(h, obs.kind, n.radius, n.level, d, cost);
      if (level === 0) continue;
      const det = world.get(e, Detection) ?? world.add(e, Detection);
      let investigate = n.alerting || (h.sources[n.source]?.investigateAlways ?? false) || level >= h.observers[obs.kind].investigateLevel;
      if (!det.latched) {
        const next = investigate ? cap : Math.min(cap, det.meter + level * h.meterPerLevel);
        if (next > det.meter) det.meter = next;
        if (det.meter >= cap) investigate = true;
        // A fresh sound restarts the hold, so the meter only drains once the observer has had quiet for a while.
        det.outTicks = 0;
      }
      emit({ observer: e, x: n.x, y: n.y, level, source: n.source, actor: n.actor, investigate, tick });
    }
  }
}

export const hearingComponents = [Footfall] as ComponentType<unknown>[];

export function createHearingPlugin(cfg: DetectionConfig): Plugin {
  if (!cfg.hearing) throw new Error("detection config has no hearing block");
  return {
    manifest: {
      id: "senses.hearing",
      version: "0.1.0",
      kind: "gameplay",
      requires: { "base.core": "^0.1.0", "base.actors": "^0.1.0", "senses.vision": "^0.1.0" },
      provides: { components: hearingComponents.map((c) => c.id), systems: ["senses.hearing"] },
    },
    install: (ctx) => {
      for (const c of hearingComponents) ctx.registerComponent(c);
      ctx.registerSystem({
        id: "senses.hearing",
        phase: "sense",
        // After vision, so a meter it advanced this tick is the one hearing raises.
        after: ["senses.vision"],
        run: (tick) => {
          const w = tick.world;
          hearNoises(w, cfg, takeInbox(tick.bus), tick.tick, (p) => tick.bus.emit<HeardEvent>(HEARING_EVENTS.heard, p));
          stepFootsteps(w, cfg, (p) => tick.bus.emit<NoiseEvent>(HEARING_EVENTS.noise, p), tick.tick);
        },
      });
    },
  };
}
