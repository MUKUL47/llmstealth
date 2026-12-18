import { DIR_SCALE, DIR_X, DIR_Y, isqrt, normalizeHeading, truncDiv } from "@llmstealth/core";
import type { StageId } from "./events.js";

// Shape of content/design/detection.json. The package never reads files: the host loads the JSON and passes it in.
export type Table = ReadonlyArray<readonly [number, number]>;

export const OBSERVER_KINDS = ["guard", "captain", "camera", "drone", "civilian"] as const;
export type ObserverKind = (typeof OBSERVER_KINDS)[number];
export const AWARENESS = ["calm", "wary", "searching"] as const;
export type Awareness = (typeof AWARENESS)[number];
// Ground eyes cannot see a crouched target over a low prop; overhead eyes (cameras, drones) look down past low props.
export const VANTAGES = ["ground", "overhead"] as const;
export type Vantage = (typeof VANTAGES)[number];
export const DIFFICULTIES = ["easy", "normal", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export interface ObserverConfig {
  vantage: Vantage;
  rangeUnits: number;
  cosHalf: number;
  baseFill: number;
  angleEdge: number;
  holdTicks: number;
  drainPerTick: number;
  loseTrackTicks: number;
  afterLoseTrack: number;
  // While latched (spotted), the target stays in sight within this many units with any clear ray, ignoring light and
  // cone; absent or 0 = no tracking.
  trackUnits?: number;
  motionOverride: Table | null;
  lowCover: boolean;
  disguise: { nearUnits: number; near: number };
  onFull: "spot" | "witness";
  canCatch: boolean;
}

export const DAMPING_KINDS = ["wall", "block", "window", "curtain", "closedDoor", "openDoor"] as const;
export type DampingKind = (typeof DAMPING_KINDS)[number];

export interface HearingSource {
  // Units the sound carries before damping; 0 is silent.
  radius: number;
  // 0..100.
  level: number;
  // Whether observers react when an NPC made it; footsteps and doors of colleagues are routine.
  fromNpc: boolean;
  // Heard at all means go and look (gunshots, alarms), however faint.
  investigateAlways: boolean;
  // Footsteps only: on a floor whose surface factor is at least this, any step heard sends the guard to look (critic
  // round 3 G3-2: a run on tile is never just a faint sound).
  investigateFromSurface?: number;
  // Footsteps only: the reach never drops below this after the floor's factor (loop 2 S2: a standing walk is heard at
  // take-down reach even on carpet).
  minRadius?: number;
}

export interface HearingConfig {
  strideUnits: number;
  // Per-gait stride (S14), so a sneak steps less often than a walk; a gait not listed uses strideUnits.
  strideByGait?: Partial<Record<"crouch" | "sneak" | "walk" | "run", number>>;
  sources: Record<string, HearingSource>;
  // Units subtracted from a noise's reach for each crossing on the straight line.
  damping: Record<DampingKind, number>;
  observers: Record<ObserverKind, { rangePermille: number; investigateLevel: number }>;
  meterPerLevel: number;
  // Hearing raises a meter at most to this stage's threshold, so it never spots on its own.
  maxStage: StageId;
  // Footstep reach by the floor under the player; absent means every floor is 1000.
  surfaces?: HearingSurfaces;
}

export interface HearingSurfaces {
  factor: Record<string, number>;
  byKind: Record<string, string>;
  default: string;
}

export interface DetectionConfig {
  units: { meterMax: number; unitsPerTile: number; dirScale: number };
  stages: ReadonlyArray<{ id: StageId; from: number; pips: number }>;
  minTicksToSpot: number;
  stance?: { crouchSpeed: number; sneakSpeed: number; walkSpeed: number; slowPerTileMax: number };
  light: { rangeFloor: number; fillAtDark: number; bands: { dark: number; dim: number } };
  // closeByUnits ramps up toward contact; byRangePermille is by share of the light-shortened reach. The larger applies.
  distance: { closeByUnits: Table; byRangePermille: Table };
  motion: { bySpeed: Table };
  cover: { rays: number; byVisibleRays: readonly number[]; lowProp: number; lowPropReachUnits: number; lowPropMaxSpeed: number };
  vigilance: { at0: number; per1: number };
  awareness: Record<Awareness, number>;
  difficulty: Record<Difficulty, number>;
  observers: Record<ObserverKind, ObserverConfig>;
  hearing?: HearingConfig;
}

// Light the problems a hand-edited file most often has; detection.json's own validator covers the rest.
export function checkDetectionConfig(raw: unknown): string[] {
  const errors: string[] = [];
  const c = raw as Partial<DetectionConfig> | null;
  if (!c || typeof c !== "object") return ["detection config must be an object"];
  if (!c.units || !Number.isInteger(c.units.meterMax)) errors.push("units.meterMax must be an integer");
  if (!Array.isArray(c.stages) || c.stages.length === 0) errors.push("stages must be a non-empty list");
  for (const k of OBSERVER_KINDS) {
    if (!c.observers?.[k]) errors.push(`observers.${k} missing`);
    else if (!VANTAGES.includes(c.observers[k].vantage)) errors.push(`observers.${k}.vantage must be ground or overhead`);
  }
  for (const k of AWARENESS) if (!Number.isInteger(c.awareness?.[k])) errors.push(`awareness.${k} missing`);
  for (const k of DIFFICULTIES) if (!Number.isInteger(c.difficulty?.[k])) errors.push(`difficulty.${k} missing`);
  if (c.hearing) {
    const h = c.hearing;
    for (const k of DAMPING_KINDS) if (!Number.isInteger(h.damping?.[k])) errors.push(`hearing.damping.${k} missing`);
    for (const k of OBSERVER_KINDS) if (!h.observers?.[k]) errors.push(`hearing.observers.${k} missing`);
    if (!c.stages?.some((s) => s.id === h.maxStage)) errors.push("hearing.maxStage must name a stage");
    if (!(Number.isInteger(h.strideUnits) && h.strideUnits > 0)) errors.push("hearing.strideUnits must be a positive integer");
    for (const [g, v] of Object.entries(h.strideByGait ?? {})) if (!(Number.isInteger(v) && v > 0)) errors.push(`hearing.strideByGait.${g} must be a positive integer`);
    for (const [id, src] of Object.entries(h.sources ?? {})) {
      if (src.minRadius !== undefined && !(Number.isInteger(src.minRadius) && src.minRadius >= 0 && src.minRadius <= src.radius)) errors.push(`hearing.sources.${id}.minRadius must be an integer 0..radius`);
    }
    if (h.surfaces) {
      const sf = h.surfaces;
      for (const [k, v] of Object.entries(sf.factor ?? {})) if (!(Number.isInteger(v) && v >= 0 && v <= 4000)) errors.push(`hearing.surfaces.factor.${k} must be an integer 0..4000`);
      for (const [k, v] of Object.entries(sf.byKind ?? {})) if (sf.factor?.[v] === undefined) errors.push(`hearing.surfaces.byKind.${k} names unknown surface ${v}`);
      if (sf.factor?.[sf.default] === undefined) errors.push("hearing.surfaces.default must name a surface");
    }
  }
  return errors;
}

export const mul = (rate: number, f: number): number => truncDiv(rate * f, 1000);
export const lerp = (a: number, b: number, t: number): number => a + truncDiv((b - a) * t, 1000);

export function table(points: Table, x: number): number {
  if (x <= points[0]![0]) return points[0]![1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]!;
    const [x1, y1] = points[i]!;
    if (x <= x1) return y0 + truncDiv((y1 - y0) * (x - x0), x1 - x0);
  }
  return points[points.length - 1]![1];
}

export function stageOf(cfg: DetectionConfig, meter: number): { id: StageId; pips: number } {
  let s = cfg.stages[0]!;
  for (const st of cfg.stages) if (meter >= st.from) s = st;
  return { id: s.id, pips: s.pips };
}

export interface ExposureInput {
  kind: ObserverKind;
  // Target minus observer, units.
  dx: number;
  dy: number;
  heading: number;
  rangeUnits: number;
  cosHalf: number;
  light: number;
  speed: number;
  // Rays clear of walls, closed doors and tall props.
  visibleRays: number;
  // How many of those clear rays cross a low prop; they count as blocked only for a crouched target and a ground eye.
  lowRays?: number;
  crouched?: boolean;
  lowCover: boolean;
  disguised: boolean;
  vigilance: number;
  awareness: Awareness;
  difficulty: Difficulty;
}

export interface Gate {
  d: number;
  reach: number;
  cos: number;
  inRange: boolean;
  inCone: boolean;
}

export const FACTOR_ORDER = ["light", "distance", "angle", "motion", "cover", "disguise", "vigilance", "awareness", "difficulty"] as const;
export type Factors = Record<(typeof FACTOR_ORDER)[number], number>;

export interface Exposure extends Gate {
  // Rays that count after stance and vantage.
  rays: number;
  inSight: boolean;
  fill: number;
  factors?: Factors;
}

// Range and cone only; line of sight is the caller's, since it needs the map.
export function gate(cfg: DetectionConfig, i: Pick<ExposureInput, "dx" | "dy" | "heading" | "rangeUnits" | "cosHalf" | "light">): Gate {
  const d = isqrt(i.dx * i.dx + i.dy * i.dy);
  const floor = cfg.light.rangeFloor;
  const reach = truncDiv(i.rangeUnits * (floor * 1000 + (1000 - floor) * i.light), 1000000);
  const h = normalizeHeading(i.heading);
  const cos = d === 0 ? 1000 : truncDiv((DIR_X[h]! * i.dx + DIR_Y[h]! * i.dy) * 1000, DIR_SCALE * d);
  return { d, reach, cos, inRange: d <= reach, inCone: cos >= i.cosHalf };
}

// Mirrors exposure() in content/design/validate-detection.mjs step for step; replays depend on the same truncation order.
export function exposure(cfg: DetectionConfig, i: ExposureInput): Exposure {
  const o = cfg.observers[i.kind];
  const g = gate(cfg, i);
  const rays = o.vantage === "ground" && i.crouched ? i.visibleRays - (i.lowRays ?? 0) : i.visibleRays;
  const inSight = g.inRange && g.inCone && rays > 0;
  if (!inSight) return { ...g, rays, inSight, fill: 0 };
  const centre = Math.max(0, Math.min(1000, truncDiv((g.cos - i.cosHalf) * 1000, 1000 - i.cosHalf)));
  const f: Factors = {
    light: lerp(cfg.light.fillAtDark, 1000, i.light),
    distance: Math.max(table(cfg.distance.closeByUnits, g.d), table(cfg.distance.byRangePermille, truncDiv(g.d * 1000, g.reach))),
    angle: lerp(o.angleEdge, 1000, centre),
    motion: table(o.motionOverride ?? cfg.motion.bySpeed, i.speed),
    cover: mul(cfg.cover.byVisibleRays[rays] ?? 0, i.lowCover && o.lowCover && i.speed <= cfg.cover.lowPropMaxSpeed ? cfg.cover.lowProp : 1000),
    disguise: !i.disguised ? 1000 : g.d <= o.disguise.nearUnits ? o.disguise.near : 0,
    vigilance: cfg.vigilance.at0 + cfg.vigilance.per1 * i.vigilance,
    awareness: cfg.awareness[i.awareness],
    difficulty: cfg.difficulty[i.difficulty],
  };
  let fill = o.baseFill;
  for (const k of FACTOR_ORDER) fill = mul(fill, f[k]);
  fill = Math.min(fill, truncDiv(cfg.units.meterMax, cfg.minTicksToSpot));
  return { ...g, rays, inSight, fill, factors: f };
}
