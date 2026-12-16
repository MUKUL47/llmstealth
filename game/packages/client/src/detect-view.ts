import { EventBus, tileCenterUnits, tileToUnits, type ComponentType, type EntityId, type System, type World } from "@llmstealth/core";
import type { DetectView, HudView, LightBand, LightField, ObserverView } from "@llmstealth/render-api";
import { DEFAULT_LIGHT_OPTIONS, Detection, Observer, createSensesPlugin, detectionOf, lightAt, stageOf, type DetectionConfig, type LightOptions } from "@llmstealth/senses";
import type { MapData } from "@llmstealth/schema";

const typeOf = <T>(world: World, id: string) => world.componentType(id) as ComponentType<T> | undefined;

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
      active: o.active,
      // Owner rule: cameras and drones see from above, so low props never shade their cones.
      overhead: o.kind === "camera" || o.kind === "drone",
      meter: meter / M,
      stage: s?.stage ?? stageOf(cfg, 0).id,
      inSight: s?.inSight ?? false,
      hold,
    });
  }
  return out;
}

export function lightBand(cfg: DetectionConfig, permille: number): LightBand {
  return permille < cfg.light.bands.dark ? "dark" : permille < cfg.light.bands.dim ? "dim" : "lit";
}

// The sim's lightAt at every tile centre, rebuilt only when a light or a solid changes, since walking never does.
export class LightFieldCache {
  builds = 0;
  private key = "";
  private field: LightField | undefined;

  constructor(private readonly opts: LightOptions = DEFAULT_LIGHT_OPTIONS) {}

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
    const values = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) values[y * w + x] = lightAt(world, floor, tileCenterUnits(x), tileCenterUnits(y), this.opts) / 1000;
    this.key = key;
    this.field = { w, h, values };
    this.builds++;
    return this.field;
  }
}

export function hudView(world: World, cfg: DetectionConfig, observers: readonly ObserverView[], player: EntityId | undefined, opts: LightOptions = DEFAULT_LIGHT_OPTIONS): HudView {
  const T = typeOf<{ x: number; y: number; floor: number }>(world, "transform");
  const t = player !== undefined && T ? world.get(player, T) : undefined;
  const light = t ? lightAt(world, t.floor, tileToUnits(t.x), tileToUnits(t.y), opts) : 0;
  const top = observers.reduce((m, o) => Math.max(m, o.meter), 0);
  const s = stageOf(cfg, Math.round(top * cfg.units.meterMax));
  return { light: light / 1000, band: lightBand(cfg, light), stage: s.id, meter: top, pips: s.pips, maxPips: Math.max(...cfg.stages.map((x) => x.pips)) };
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
