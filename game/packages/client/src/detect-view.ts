import { EventBus, tileCenterUnits, tileToUnits, type ComponentType, type EntityId, type System, type World } from "@llmstealth/core";
import type { DetectView, HudView, LightBand, LightField, ObserverView, PeekView } from "@llmstealth/render-api";
import { DEFAULT_LIGHT_OPTIONS, Detection, Observer, createSensesPlugin, detectionOf, lightAt, observerBlind, stageOf, type DetectionConfig, type LightOptions } from "@llmstealth/senses";
import type { MapData } from "@llmstealth/schema";

const typeOf = <T>(world: World, id: string) => world.componentType(id) as ComponentType<T> | undefined;

// Blind for drawing: senses' own rule (health not alive), plus combat's body component (carried) and an observer
// disabled flag, looked up by id so the client needs no combat import.
function isDown(world: World, e: EntityId, o: Observer): boolean {
  if (observerBlind(world, e) || (o as Observer & { disabled?: boolean }).disabled) return true;
  const B = world.componentType("body");
  return !!B && world.has(e, B);
}

export function observerViews(world: World, cfg: DetectionConfig): ObserverView[] {
  const O = typeOf<Observer>(world, Observer.id);
  const T = typeOf<{ x: number; y: number; floor: number; rot: number }>(world, "transform");
  if (!O || !T) return [];
  const M = cfg.units.meterMax;
  const out: ObserverView[] = [];
  for (const e of world.query(O as ComponentType<unknown>, T as ComponentType<unknown>)) {
    const o = world.get(e, O)!;
    const t = world.get(e, T)!;
    const s = detectionOf(cfg, world, e);
    const d = typeOf<Detection>(world, Detection.id) && world.get(e, Detection);
    const meter = s?.meter ?? 0;
    const hold = !!d && !d.inSight && d.meter > 0 && (d.latched || d.outTicks <= cfg.observers[o.kind].holdTicks);
    out.push({
      id: e,
      x: t.x,
      y: t.y,
      floor: t.floor,
      rot: t.rot,
      kind: o.kind,
      cosHalf: o.cosHalf / 1000,
      range: o.range / cfg.units.unitsPerTile,
      rangeFloor: cfg.light.rangeFloor / 1000,
      active: o.active && !isDown(world, e, o),
      // Owner rule: cameras and drones see from above, so low props never shade their cones.
      overhead: o.kind === "camera" || o.kind === "drone",
      meter: meter / M,
      stage: s?.stage ?? stageOf(cfg, 0).id,
      inSight: s?.inSight ?? false,
      hold,
      down: isDown(world, e, o),
    });
  }
  return out;
}

export function lightBand(cfg: DetectionConfig, permille: number): LightBand {
  return permille < cfg.light.bands.dark ? "dark" : permille < cfg.light.bands.dim ? "dim" : "lit";
}

// The sim's lightAt at the centre of every cell (sub x sub per tile), rebuilt only when a light or a solid changes,
// since walking never does. The renderer draws the floor light from this same grid, so a shadow that looks dark is dark.
export class LightFieldCache {
  builds = 0;
  private key = "";
  private field: LightField | undefined;

  constructor(
    private readonly opts: LightOptions = DEFAULT_LIGHT_OPTIONS,
    readonly sub = 2,
  ) {}

  private keyOf(world: World, floor: number): string {
    let k = `${floor}|`;
    const L = typeOf<{ on: boolean; radius: number; intensity: number; flicker: string }>(world, "light");
    const S = typeOf<{ active: boolean; blocks: string }>(world, "solid");
    const T = typeOf<{ x: number; y: number; floor: number }>(world, "transform")!;
    if (L) for (const e of world.query(L as ComponentType<unknown>, T as ComponentType<unknown>)) {
      const l = world.get(e, L)!;
      const t = world.get(e, T)!;
      k += `${e}:${l.on ? 1 : 0}:${l.radius}:${l.intensity}:${l.flicker}:${t.x},${t.y},${t.floor};`;
    }
    if (S) for (const e of world.query(S as ComponentType<unknown>, T as ComponentType<unknown>)) {
      const s = world.get(e, S)!;
      if (s.blocks === "move") continue;
      const t = world.get(e, T)!;
      k += `s${e}:${s.active ? 1 : 0}:${t.x},${t.y};`;
    }
    return k;
  }

  get(world: World, map: Readonly<MapData>, floor: number): LightField {
    const key = this.keyOf(world, floor);
    if (this.field && key === this.key) return this.field;
    const { w, h } = map.size;
    const n = this.sub;
    const W = w * n;
    const values = new Float32Array(W * h * n);
    const at = (c: number) => (n === 1 ? tileCenterUnits(c) : tileToUnits((c + 0.5) / n));
    for (let y = 0; y < h * n; y++) for (let x = 0; x < W; x++) values[y * W + x] = lightAt(world, floor, at(x), at(y), this.opts) / 1000;
    this.key = key;
    this.field = { w, h, sub: n, values };
    this.builds++;
    return this.field;
  }
}

// Whether this observer's meter is about the player (owner F10): seeing the player now, latched on them, or drained
// from a sighting recent enough that the meter can still hold it. A meter raised only by a noise or a coin does not count.
export function seesPlayer(world: World, cfg: DetectionConfig, o: ObserverView, player: EntityId | undefined): boolean {
  if (o.meter <= 0 || o.down) return false;
  if (o.inSight) return true;
  const D = typeOf<Detection>(world, Detection.id);
  const d = D && world.get(o.id, D);
  if (!d || (player !== undefined && d.target !== player)) return false;
  if (d.latched) return true;
  const k = cfg.observers[o.kind as keyof DetectionConfig["observers"]];
  if (!d.hasLast || !k) return false;
  const drainTicks = Math.ceil(cfg.units.meterMax / Math.max(1, k.drainPerTick));
  return world.tick - d.lastTick <= k.holdTicks + drainTicks;
}

export function hudView(world: World, cfg: DetectionConfig, observers: readonly ObserverView[], player: EntityId | undefined, opts: LightOptions = DEFAULT_LIGHT_OPTIONS): HudView {
  const T = typeOf<{ x: number; y: number; floor: number }>(world, "transform");
  const t = player !== undefined && T ? world.get(player, T) : undefined;
  const light = t ? lightAt(world, t.floor, tileToUnits(t.x), tileToUnits(t.y), opts) : 0;
  let top = 0;
  let investigating = 0;
  for (const o of observers) {
    if (seesPlayer(world, cfg, o, player)) top = Math.max(top, o.meter);
    else if (o.meter > 0 && !o.down) investigating++;
  }
  const s = stageOf(cfg, Math.round(top * cfg.units.meterMax));
  return { light: light / 1000, band: lightBand(cfg, light), stage: s.id, meter: top, pips: s.pips, maxPips: Math.max(...cfg.stages.map((x) => x.pips)), investigating };
}

// The vision system on a world that was booted without a scheduler (the demo viewer): installs the senses components
// if missing and returns one-tick stepping. Events go to `onEvent`.
export function attachSenses(world: World, cfg: DetectionConfig, onEvent?: (type: string, payload: unknown) => void): { step(tick: number): void } {
  let sys: System | undefined;
  createSensesPlugin(cfg).install({
    pluginId: "senses.vision",
    registerComponent: (t) => {
      if (!world.componentType(t.id)) world.register(t);
    },
    registerSystem: (s) => void (sys = s),
    registerAssets() {},
  });
  const bus = new EventBus(() => world.tick);
  if (onEvent) bus.on("*", (e) => onEvent(e.type, e.payload));
  return {
    step: (tick) => {
      sys?.run({ world, bus, commands: [], tick, dt: 0.05 });
      bus.flush();
    },
  };
}

export interface DetectViewOptions {
  // The entity the HUD light meter reads; usually the player.
  player?: EntityId;
  floor: number;
  lightField?: LightFieldCache;
  lightOptions?: LightOptions;
}

// Everything cones, arcs and the HUD draw, read through senses' public API only.
export function detectView(world: World, cfg: DetectionConfig, map: Readonly<MapData>, opts: DetectViewOptions): DetectView {
  const observers = observerViews(world, cfg);
  return {
    stages: cfg.stages.map((s) => ({ id: s.id, from: s.from / cfg.units.meterMax })),
    observers,
    ...(opts.lightField ? { lightField: opts.lightField.get(world, map, opts.floor) } : {}),
    hud: hudView(world, cfg, observers, opts.player, opts.lightOptions),
  };
}

// The actions `peek {actor, door, side, ticks, tick}` event as the renderer reads it. `side` is where the actor
// stands, so the reveal looks the other way: from north into +y, from west into +x.
export function peekViewOf(ev: { door: EntityId; side: "north" | "south" | "east" | "west"; ticks: number; tick: number }, nowTick: number, tickHz = 20, alpha = 0): PeekView | undefined {
  const age = (nowTick - ev.tick + alpha) / tickHz;
  const seconds = ev.ticks / tickHz;
  if (age < 0 || age >= seconds) return undefined;
  return { door: ev.door, side: ev.side === "north" || ev.side === "west" ? 1 : -1, age, seconds };
}
