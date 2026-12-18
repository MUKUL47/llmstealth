import { HEADINGS, isqrt, normalizeHeading, tileToUnits, type ComponentType, type EntityId, type GameEvent, type Plugin, type World } from "@llmstealth/core";
import { Health, Mover, Role, Solid, Traits, Transform, Wearable, occupancyOf } from "@llmstealth/gameplay-base";
import { AWARENESS, OBSERVER_KINDS, exposure, gate, stageOf, type Awareness, type DetectionConfig, type Difficulty, type ObserverKind } from "./config.js";
import { SENSES_EVENTS, type DetectionState, type DisguiseBlownEvent, type HideSeenEvent, type LostSightEvent, type LostTrackEvent, type NoticeEvent, type SightEvent, type SpotEvent, type StageEvent, type SuspectClearEvent, type SuspectEvent, type WitnessEvent } from "./events.js";
import { DEFAULT_LIGHT_OPTIONS, lightAt, type LightOptions } from "./light.js";
import { clearRays, lowPropOnRay, rayCounts } from "./ray.js";

// Authored data: what kind of watcher this is and its cone. Facing comes from transform.rot.
export interface Observer {
  kind: ObserverKind;
  // Cosine of the cone half-angle, permille.
  cosHalf: number;
  // Units at full light; darkness shortens it (detection.json light.rangeFloor).
  range: number;
  // A docked drone or a switched-off camera never fills.
  active: boolean;
}
export const Observer: ComponentType<Observer> = {
  id: "observer",
  defaults: () => ({ kind: "guard", cosHalf: 853, range: 1536, active: true }),
  schema: {
    kind: { kind: "string", enum: OBSERVER_KINDS },
    cosHalf: { kind: "number", int: true, min: 0, max: 999 },
    range: { kind: "number", int: true, min: 0, max: 16384 },
    active: { kind: "bool" },
  },
};

// Runtime meter state, hashed and saved with the world. Added by the vision system on the first tick it sees an observer.
export interface Detection {
  target?: EntityId;
  meter: number;
  // Ticks since the target was last in sight; drain starts past the kind's holdTicks.
  outTicks: number;
  // Reached full and stays full while the target is in sight; cleared by losing track.
  latched: boolean;
  inSight: boolean;
  rays: number;
  awareness: Awareness;
  hasLast: boolean;
  lastX: number;
  lastY: number;
  lastTick: number;
  lastDx: number;
  lastDy: number;
  // Index into cfg.stages at the last vision step, so a change emits one stage event.
  stage: number;
}
const int = { kind: "number", int: true } as const;
export const Detection: ComponentType<Detection> = {
  id: "detection",
  defaults: () => ({ meter: 0, outTicks: 0, latched: false, inSight: false, rays: 0, awareness: "calm", hasLast: false, lastX: 0, lastY: 0, lastTick: 0, lastDx: 0, lastDy: 0, stage: 0 }),
  schema: {
    target: { kind: "entityRef", optional: true },
    meter: { kind: "number", int: true, min: 0 },
    outTicks: { kind: "number", int: true, min: 0 },
    latched: { kind: "bool" },
    inSight: { kind: "bool" },
    rays: { kind: "number", int: true, min: 0, max: 3 },
    awareness: { kind: "string", enum: AWARENESS },
    hasLast: { kind: "bool" },
    lastX: int,
    lastY: int,
    lastTick: int,
    lastDx: int,
    lastDy: int,
    stage: { kind: "number", int: true, min: 0 },
  },
};

// Where a target was last tick, so speed is the real displacement after collision, not the intended one.
export interface SenseMotion {
  x: number;
  y: number;
  primed: boolean;
}
export const SenseMotion: ComponentType<SenseMotion> = {
  id: "senseMotion",
  defaults: () => ({ x: 0, y: 0, primed: false }),
  schema: { x: int, y: int, primed: { kind: "bool" } },
};

export const sensesComponents = [Observer, Detection, SenseMotion] as ComponentType<unknown>[];

const difficulties = new WeakMap<World, Difficulty>();
export function setSenseDifficulty(world: World, d: Difficulty): void {
  difficulties.set(world, d);
}

// transform.rot is degrees, clockwise on screen like the DIR tables.
export function headingOfRot(rot: number): number {
  return normalizeHeading(Math.round((rot * HEADINGS) / 360));
}

function opt<T>(world: World, e: EntityId, type: ComponentType<T>): T | undefined {
  const t = world.componentType(type.id) as ComponentType<T> | undefined;
  return t && world.isAlive(e) ? world.get(e, t) : undefined;
}

// World Rules owns `hidden`; looked up by id so this package never imports it. Present means hidden unless the value
// carries an explicit false flag.
function isHidden(world: World, e: EntityId): boolean {
  const t = world.componentType("hidden");
  if (!t || !world.has(e, t)) return false;
  const v = world.get(e, t) as Record<string, unknown> | undefined;
  return !(v && (v.active === false || v.hidden === false));
}

// Knocked out, dead, or carried (a carried body is always down): such an observer sees nothing and its meter is
// cleared, so the HUD and the renderer can hide its cone by the same test.
export function observerBlind(world: World, e: EntityId): boolean {
  const h = opt(world, e, Health);
  return !!h && h.state !== "alive";
}

function hiddenIn(world: World, e: EntityId): EntityId {
  const t = world.componentType("hidden");
  const v = t && world.has(e, t) ? (world.get(e, t) as { container?: unknown } | undefined) : undefined;
  return typeof v?.container === "number" ? v.container : 0;
}

// The actions package owns `stance` ({ crouched }); looked up by id so this package never imports it.
function isCrouched(world: World, e: EntityId): boolean {
  const t = world.componentType("stance");
  if (!t || !world.has(e, t)) return false;
  return (world.get(e, t) as { crouched?: unknown } | undefined)?.crouched === true;
}

const units = (t: Transform) => ({ x: tileToUnits(t.x), y: tileToUnits(t.y) });

export function detectionOf(cfg: DetectionConfig, world: World, observer: EntityId): DetectionState | undefined {
  const d = opt(world, observer, Detection);
  if (!d) return undefined;
  const s = stageOf(cfg, d.meter);
  return {
    meter: d.meter,
    stage: s.id,
    pips: s.pips,
    lastSeen: d.hasLast ? { x: d.lastX, y: d.lastY, tick: d.lastTick, dx: d.lastDx, dy: d.lastDy } : null,
    inSight: d.inSight,
    visibleRays: d.rays,
  };
}

export function setAwareness(world: World, observer: EntityId, a: Awareness): void {
  const d = opt(world, observer, Detection);
  if (d) d.awareness = a;
}

// For a radio call: the meter rises to at least `min` and the observer learns a point, but still needs its own sight to spot.
export function raiseMeter(world: World, observer: EntityId, min: number, at?: { x: number; y: number; tick: number }): void {
  const d = opt(world, observer, Detection);
  if (!d) return;
  if (d.meter < min && !d.latched) d.meter = min;
  if (at) Object.assign(d, { hasLast: true, lastX: at.x, lastY: at.y, lastTick: at.tick, lastDx: 0, lastDy: 0 });
}

// A body bump (critic round 2, G1): the observer turns and knows, but the spot still comes from its own eyes on the next
// vision step, so every spot goes through one path (events, alarm, radio). Fill is at least 1 at touching distance.
export function bumpMeter(cfg: DetectionConfig, world: World, observer: EntityId, target: EntityId): boolean {
  const d = opt(world, observer, Detection);
  if (!d || d.latched) return false;
  d.meter = Math.max(d.meter, cfg.units.meterMax - 1);
  d.outTicks = 0;
  d.target = target;
  return true;
}

interface TargetInfo {
  e: EntityId;
  floor: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  speed: number;
  light: number;
  radius: number;
  disguised: boolean;
  hidden: boolean;
  container: EntityId;
  crouched: boolean;
}

function targetOf(world: World, cfg: DetectionConfig, lightOpts: LightOptions): TargetInfo | undefined {
  if (!world.componentType(Role.id)) return undefined;
  const e = world.query(Role as ComponentType<unknown>, Transform as ComponentType<unknown>).find((x) => world.get(x, Role)!.kind === "player");
  if (e === undefined) return undefined;
  const t = world.get(e, Transform)!;
  const { x, y } = units(t);
  const m = world.get(e, SenseMotion) ?? world.add(e, SenseMotion);
  const dx = m.primed ? x - m.x : 0;
  const dy = m.primed ? y - m.y : 0;
  m.x = x;
  m.y = y;
  m.primed = true;
  const speed = isqrt(dx * dx + dy * dy);
  const solid = opt(world, e, Solid);
  const radius = opt(world, e, Mover)?.radius ?? (solid?.shape === "circle" ? solid.radius : 90);
  const outfit = opt(world, e, Wearable);
  // Running is a suspicious act that voids a disguise; the walk speed is the same line cover uses for "not running".
  const disguised = !!outfit && outfit.disguise !== "" && speed <= cfg.cover.lowPropMaxSpeed;
  return { e, floor: t.floor, x, y, dx, dy, speed, light: lightAt(world, t.floor, x, y, lightOpts), radius, disguised, hidden: isHidden(world, e), container: hiddenIn(world, e), crouched: isCrouched(world, e) };
}

type Emit = <P>(type: string, payload: P) => GameEvent<P>;

export function stepObserver(world: World, cfg: DetectionConfig, e: EntityId, target: TargetInfo | undefined, tick: number, emit: Emit): void {
  const obs = world.get(e, Observer)!;
  const t = world.get(e, Transform)!;
  const det = world.get(e, Detection) ?? world.add(e, Detection);
  const o = cfg.observers[obs.kind];
  if (observerBlind(world, e)) {
    Object.assign(det, { meter: 0, outTicks: 0, latched: false, inSight: false, rays: 0, stage: 0 });
    return;
  }
  const eye = units(t);
  const heading = headingOfRot(t.rot);
  const occ = occupancyOf(world);

  let inSight = false;
  let fill = 0;
  let disguisedNoFill = false;
  let rays = 0;
  if (target && obs.active && !target.hidden && t.floor === target.floor) {
    const base = { dx: target.x - eye.x, dy: target.y - eye.y, heading, rangeUnits: obs.range, cosHalf: obs.cosHalf, light: target.light };
    const g = gate(cfg, base);
    if (g.inRange && g.inCone) {
      const ignore = [e, target.e];
      // Low-prop rays only matter for a crouched target in front of a ground eye; skip the extra walks otherwise.
      const counts = target.crouched && o.vantage === "ground" ? rayCounts(world, occ, t.floor, eye.x, eye.y, target.x, target.y, target.radius, ignore) : { clear: clearRays(occ, t.floor, eye.x, eye.y, target.x, target.y, target.radius), low: 0 };
      const lowCover = counts.clear - counts.low > 0 && o.lowCover && lowPropOnRay(world, occ, t.floor, eye.x, eye.y, target.x, target.y, cfg.cover.lowPropReachUnits, ignore);
      const vigilance = opt(world, e, Traits)?.vigilance ?? 50;
      const difficulty = difficulties.get(world) ?? "normal";
      // Once full, a disguise no longer protects: the observer already knows who it is looking at.
      const ex = exposure(cfg, { ...base, kind: obs.kind, speed: target.speed, visibleRays: counts.clear, lowRays: counts.low, crouched: target.crouched, lowCover, disguised: target.disguised && !det.latched, vigilance, awareness: det.awareness, difficulty });
      inSight = ex.inSight;
      fill = ex.fill;
      rays = ex.rays;
      disguisedNoFill = inSight && fill === 0 && target.disguised;
    }
    // A hunter keeps a spotted target within trackUnits whatever the light or his facing (loop 3 S5: a chased runner
    // lost him at 3-4 tiles by reaching a dark yard). Only walls and closed doors, through the rays, break the track.
    const track = o.trackUnits ?? 0;
    if (!inSight && det.latched && track > 0 && base.dx * base.dx + base.dy * base.dy <= track * track) {
      rays = clearRays(occ, t.floor, eye.x, eye.y, target.x, target.y, target.radius);
      inSight = rays > 0;
    }
  }

  const wasInSight = det.inSight;
  // Seen going in: the observer knows the hiding spot, whatever the meter says.
  if (target && wasInSight && target.hidden && t.floor === target.floor) {
    Object.assign(det, { hasLast: true, lastX: target.x, lastY: target.y, lastTick: tick, lastDx: 0, lastDy: 0 });
    emit<HideSeenEvent>(SENSES_EVENTS.hideSeen, { observer: e, target: target.e, container: target.container, x: target.x, y: target.y, meter: det.meter, tick });
  }
  det.rays = rays;
  if (target) det.target = target.e;
  const hadLast = det.hasLast;
  const r = advanceMeter(cfg, obs.kind, det, { inSight, fill, disguisedNoFill });
  if (r.seen) Object.assign(det, { hasLast: true, lastX: target!.x, lastY: target!.y, lastTick: tick, lastDx: target!.dx, lastDy: target!.dy });
  for (const ev of r.events) {
    if (ev === "lost_sight") {
      if (wasInSight && det.hasLast && det.target !== undefined) emit<LostSightEvent>(SENSES_EVENTS.lostSight, { observer: e, target: det.target, lastX: det.lastX, lastY: det.lastY, tick });
      continue;
    }
    if (ev === "lost_track") {
      if (det.target !== undefined) {
        emit<LostTrackEvent>(SENSES_EVENTS.lostTrack, { observer: e, target: det.target, x: det.lastX, y: det.lastY, tick });
        emit<SuspectEvent>(SENSES_EVENTS.suspect, { observer: e, target: det.target, x: det.lastX, y: det.lastY, tick });
      }
      continue;
    }
    const p = { observer: e, target: target!.e };
    if (ev === "sight") emit<SightEvent>(SENSES_EVENTS.sight, { ...p, tick });
    else if (ev === "notice") emit<NoticeEvent>(SENSES_EVENTS.notice, { ...p, x: target!.x, y: target!.y, tick });
    else if (ev === "full") {
      const at = { ...p, x: target!.x, y: target!.y, tick };
      if (o.onFull === "witness") emit<WitnessEvent>(SENSES_EVENTS.witness, at);
      else if (target!.disguised) emit<DisguiseBlownEvent>(SENSES_EVENTS.disguiseBlown, at);
      else emit<SpotEvent>(SENSES_EVENTS.spot, at);
    }
  }
  const stage = stageIndex(cfg, det.meter);
  if (det.target !== undefined && hadLast && ((r.seen && !wasInSight) || (stage === 0 && det.stage !== 0))) emit<SuspectClearEvent>(SENSES_EVENTS.suspectClear, { observer: e, target: det.target, tick });
  if (stage !== det.stage) {
    const from = cfg.stages[det.stage]?.id ?? "unaware";
    det.stage = stage;
    if (det.target !== undefined) emit<StageEvent>(SENSES_EVENTS.stage, { observer: e, target: det.target, from, to: cfg.stages[stage]!.id, tick });
  }
}

function stageIndex(cfg: DetectionConfig, meter: number): number {
  let i = 0;
  cfg.stages.forEach((s, k) => {
    if (meter >= s.from) i = k;
  });
  return i;
}

export type MeterEvent = "sight" | "notice" | "full" | "lost_sight" | "lost_track";
export type MeterState = Pick<Detection, "meter" | "outTicks" | "latched" | "inSight" | "awareness">;

// One tick of one meter, map-free so the detection.json sequences can drive it directly. `seen` means the last seen
// point should be stored this tick.
export function advanceMeter(cfg: DetectionConfig, kind: ObserverKind, det: MeterState, input: { inSight: boolean; fill: number; disguisedNoFill: boolean }): { events: MeterEvent[]; seen: boolean } {
  const o = cfg.observers[kind];
  const M = cfg.units.meterMax;
  const events: MeterEvent[] = [];
  const wasInSight = det.inSight;
  det.inSight = input.inSight;

  if (input.inSight && (input.fill > 0 || det.latched)) {
    const before = det.meter;
    det.meter = Math.min(M, det.meter + input.fill);
    det.outTicks = 0;
    if (before === 0 && det.meter > 0) events.push("sight");
    const suspicious = cfg.stages.find((s) => s.id === "suspicious")?.from ?? M;
    if (before < suspicious && det.meter >= suspicious) events.push("notice");
    if (det.meter >= M && !det.latched) {
      det.latched = true;
      events.push("full");
    }
    return { events, seen: true };
  }

  // A disguise at distance reads as no fill with no hold: the observer sees someone and dismisses them.
  if (input.disguisedNoFill) {
    det.outTicks = 0;
    det.meter = Math.max(0, det.meter - o.drainPerTick);
    return { events, seen: false };
  }

  if (wasInSight && !input.inSight) events.push("lost_sight");
  det.outTicks++;
  if (det.latched) {
    if (det.outTicks >= o.loseTrackTicks) {
      det.latched = false;
      det.meter = o.afterLoseTrack;
      det.awareness = "searching";
      events.push("lost_track");
    }
    return { events, seen: false };
  }
  if (det.outTicks > o.holdTicks) det.meter = Math.max(0, det.meter - o.drainPerTick);
  return { events, seen: false };
}

export function createSensesPlugin(cfg: DetectionConfig, light: Partial<LightOptions> = {}): Plugin {
  const lightOpts: LightOptions = { ...DEFAULT_LIGHT_OPTIONS, ...light };
  return {
    manifest: {
      id: "senses.vision",
      version: "0.1.0",
      kind: "gameplay",
      requires: { "base.core": "^0.1.0", "base.actors": "^0.1.0" },
      provides: { components: sensesComponents.map((c) => c.id), systems: ["senses.vision"] },
    },
    install: (ctx) => {
      for (const c of sensesComponents) ctx.registerComponent(c);
      ctx.registerSystem({
        id: "senses.vision",
        phase: "sense",
        run: (tick) => {
          const w = tick.world;
          const target = targetOf(w, cfg, lightOpts);
          const emit: Emit = (type, payload) => tick.bus.emit(type, payload);
          for (const e of w.query(Observer as ComponentType<unknown>, Transform as ComponentType<unknown>)) stepObserver(w, cfg, e, target, tick.tick, emit);
        },
      });
    },
  };
}

// Critic round 3 GI-11: whether any active observer has the target in sight right now, which is the test hide_seen
// applies on the tick the target hides. The HUD tints a hiding spot's outline red while this is true.
export function seenNow(world: World, target: EntityId): boolean {
  if (!world.componentType(Detection.id)) return false;
  for (const e of world.query(Detection as ComponentType<unknown>)) {
    const d = world.get(e, Detection)!;
    if (d.inSight && d.target === target) return true;
  }
  return false;
}
