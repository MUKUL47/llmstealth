// What the player can see (owner decision B, 2026-12-17): characters are shown only with an open line from the
// player, through open doors, by the sim's own sight rule (walls, closed doors, tall props; light ignored, so a dark
// room you stand in is still seen). Behind closed doors and walls they are unknown and leave a fading "last seen"
// ghost. A door peek opens that room for its ticks. The map itself is always known. Client only: never feeds the sim.
import { tileToUnits, type ComponentType, type EntityId, type World } from "@llmstealth/core";
import { lineBlocked, occupancyOf, type Occupancy } from "@llmstealth/gameplay-base";
import type { DetectView, EntityView, GhostView, HeardView, PeekView } from "@llmstealth/render-api";
import type { MapData } from "@llmstealth/schema";
import { entityView } from "./views.js";

export interface PlayerViewOptions {
  // Accessibility and easy difficulty ("Show all guards"): every character visible, no ghosts.
  showAll?: boolean;
  // Seconds a ghost takes to fade out.
  ghostS?: number;
  tickHz?: number;
  // With the map, a guard in the same zone (open room) as the player is always visible.
  map?: Readonly<MapData>;
  // Without it, no heard-but-not-seen pulses.
  hearing?: HearingRules;
}

export const GHOST_SECONDS = 20;
// Owner fix after the flicker report (2026-12-17): hiding needs this long continuously out of view; showing is at once.
export const HIDE_AFTER_S = 0.4;
export const FADE_IN_S = 0.15;
export const FADE_OUT_S = 0.3;
export const HEARD_SECONDS = 0.6;
// The audio engine's own cut-off for a voice too quiet to play.
const HEARD_MIN_GAIN = 0.001;
const CORNER_TELL_TILES = 3;
const CORNER_TELL_GAIN = 0.25;

// sounds.json rules.spatial (the audio package's SpatialConfig), passed in so pulses match what the player hears.
export interface HearingRules {
  unitsPerTile?: number;
  refTiles: number;
  maxTiles: number;
  occlusion: { gainDb: number };
}

// A copy of audio/spatial.ts falloff: the client does not depend on the audio package.
function falloff(distTiles: number, cfg: HearingRules): number {
  if (distTiles >= cfg.maxTiles) return 0;
  const inv = distTiles <= cfg.refTiles ? 1 : cfg.refTiles / distTiles;
  const taperStart = cfg.maxTiles * 0.8;
  return inv * (distTiles <= taperStart ? 1 : (cfg.maxTiles - distTiles) / (cfg.maxTiles - taperStart));
}
// Always visible this close, tiles.
export const NEAR_TILES = 2;

interface Ghost {
  id: EntityId;
  x: number;
  y: number;
  rot: number;
  floor: number;
  // Tick he was last seen.
  tick: number;
}

// Per character: the last tick any ray reached him, when he became shown, and when he was hidden (fade-out start).
interface Track {
  lastClear: number;
  shownAt: number;
  hiddenAt: number | undefined;
}

// The ids shown this frame (fading ones included) and each one's alpha, so applyPlayerView can fade without a pop.
export class VisibleSet extends Set<EntityId> {
  readonly alpha = new Map<EntityId, number>();
}

const typeOf = <T>(world: World, id: string) => world.componentType(id) as ComponentType<T> | undefined;

// Body radii, units: the player's and a guard's circle, so a shoulder round a corner already counts.
const EYE_R = 80;
const BODY_R = 72;

function zoneOf(map: Readonly<MapData> | undefined, floor: number, x: number, y: number): string | undefined {
  const f = map?.floors.find((fl) => fl.id === floor);
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return f?.zones?.find((z) => z.rects.some((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h))?.id;
}

// The player looks over the furniture from above: only walls, map blocks, angled walls and edge solids (closed doors,
// partitions) stop the view. Tile props never do, tall racks included, so walking past a desk or a rack row never
// hides a guard.
function viewBlocked(occ: Occupancy | undefined, floor: number, x0: number, y0: number, x1: number, y1: number): boolean {
  return !!occ && lineBlocked(occ, floor, x0, y0, x1, y1, "sight", () => false);
}

// Any of three points across the viewer's body to any of five on the target's (centre and four at its radius).
export function bodySeen(occ: Occupancy | undefined, floor: number, ex: number, ey: number, tx: number, ty: number): boolean {
  const dx = tx - ex;
  const dy = ty - ey;
  const d = Math.hypot(dx, dy) || 1;
  const nx = Math.round((-dy / d) * EYE_R);
  const ny = Math.round((dx / d) * EYE_R);
  const eyes = [[ex, ey], [ex + nx, ey + ny], [ex - nx, ey - ny]] as const;
  const R = BODY_R;
  const targets = [[tx, ty], [tx + R, ty], [tx - R, ty], [tx, ty + R], [tx, ty - R]] as const;
  for (const [ax, ay] of eyes) for (const [bx, by] of targets) if (!viewBlocked(occ, floor, ax, ay, bx, by)) return true;
  return false;
}

// The point the peek looks from: just past the door's gap centre on the far side, so the closed door is behind it.
function peekEye(world: World, p: PeekView): { x: number; y: number; floor: number } | undefined {
  const v = entityView(world, p.door);
  const e = v?.edge;
  if (!v || !e) return undefined;
  const cx = e.axis === "h" ? e.x + e.len / 2 : e.x;
  const cy = e.axis === "h" ? e.y : e.y + e.len / 2;
  const off = 0.15 * p.side;
  return { x: tileToUnits(e.axis === "h" ? cx : cx + off), y: tileToUnits(e.axis === "h" ? cy + off : cy), floor: v.floor };
}

export class PlayerView {
  private ghosts = new Map<EntityId, Ghost>();
  private tracks = new Map<EntityId, Track>();
  private lastPose = new Map<EntityId, { x: number; y: number; rot: number; floor: number }>();
  showAll: boolean;
  readonly ghostS: number;
  readonly tickHz: number;
  map: Readonly<MapData> | undefined;
  hearing: HearingRules | undefined;

  constructor(opts: PlayerViewOptions = {}) {
    this.showAll = !!opts.showAll;
    this.ghostS = opts.ghostS ?? GHOST_SECONDS;
    this.tickHz = opts.tickHz ?? 20;
    this.map = opts.map;
    this.hearing = opts.hearing;
  }

  // Characters: every entity with a role other than the player's.
  private characters(world: World, player: EntityId): EntityId[] {
    const R = typeOf<{ kind: string }>(world, "role");
    const T = typeOf<unknown>(world, "transform");
    if (!R || !T) return [];
    return world.query(R as ComponentType<unknown>, T).filter((e) => e !== player);
  }

  // Whether any eye reaches him right now, before hysteresis.
  private clearNow(t: { x: number; y: number; floor: number }, eyes: readonly { x: number; y: number; floor: number }[], pt: { x: number; y: number; floor: number } | undefined, occ: Occupancy | undefined): boolean {
    if (this.showAll) return true;
    if (pt && pt.floor === t.floor) {
      if (Math.hypot(pt.x - t.x, pt.y - t.y) <= NEAR_TILES) return true;
      const z = zoneOf(this.map, t.floor, t.x, t.y);
      if (z !== undefined && z === zoneOf(this.map, pt.floor, pt.x, pt.y)) return true;
    }
    const tx = tileToUnits(t.x);
    const ty = tileToUnits(t.y);
    return eyes.some((e) => e.floor === t.floor && bodySeen(occ, t.floor, e.x, e.y, tx, ty));
  }

  // Call once per frame (it only reads the world). `now` is seconds on any clock that runs with the game (defaults to
  // the sim tick); fades and the hide delay use it. Returns the characters drawn now, fading ones included.
  update(world: World, player: EntityId, peeks: readonly PeekView[] = [], now?: number): VisibleSet {
    const T = typeOf<{ x: number; y: number; floor: number; rot: number }>(world, "transform")!;
    const time = now ?? world.tick / this.tickHz;
    const chars = this.characters(world, player);
    const out = new VisibleSet();
    const pt = world.get(player, T);
    const occ = occupancyOf(world);
    const eyes: { x: number; y: number; floor: number }[] = [];
    if (pt) eyes.push({ x: tileToUnits(pt.x), y: tileToUnits(pt.y), floor: pt.floor });
    for (const p of peeks) {
      const e = peekEye(world, p);
      if (e) eyes.push(e);
    }
    for (const c of chars) {
      const t = world.get(c, T);
      if (!t) continue;
      let tr = this.tracks.get(c);
      const clear = this.clearNow(t, eyes, pt, occ);
      if (clear) {
        if (!tr || tr.hiddenAt !== undefined) {
          // Back from hidden mid fade-out: continue from the alpha he had, so nothing pops.
          const was = tr?.hiddenAt !== undefined ? Math.max(0, 1 - (time - tr.hiddenAt) / FADE_OUT_S) : 0;
          tr = { lastClear: time, shownAt: time - was * FADE_IN_S, hiddenAt: undefined };
          // Only the characters in view on the first update (level start) show at once; anyone met later fades in.
          if (this.first) tr.shownAt = -Infinity;
          this.tracks.set(c, tr);
        }
        tr.lastClear = time;
        this.ghosts.delete(c);
        this.lastPose.set(c, { x: t.x, y: t.y, rot: t.rot, floor: t.floor });
      } else if (tr && tr.hiddenAt === undefined && time - tr.lastClear >= HIDE_AFTER_S) {
        // From when the delay ran out, not this frame, so a slow frame does not stretch the fade.
        tr.hiddenAt = tr.lastClear + HIDE_AFTER_S;
        const last = this.lastPose.get(c);
        if (last) this.ghosts.set(c, { id: c, ...last, tick: Math.round(tr.lastClear * this.tickHz) });
      }
      if (!tr) continue;
      let a = 1;
      if (tr.hiddenAt !== undefined) a = Math.max(0, 1 - (time - tr.hiddenAt) / FADE_OUT_S);
      else a = Math.min(1, (time - tr.shownAt) / FADE_IN_S);
      if (a > 0 || tr.hiddenAt === undefined) {
        out.add(c);
        out.alpha.set(c, a);
      }
    }
    this.now = time;
    this.first = false;
    for (const [id, g] of this.ghosts) if (!world.isAlive(id) || time - g.tick / this.tickHz >= this.ghostS + HIDE_AFTER_S) this.ghosts.delete(id);
    return out;
  }

  private now = 0;
  private first = true;

  // Ghosts for the renderer: they fade in while the guard fades out, then down to 0 over ghostS.
  ghostViews(nowTick: number, spriteOf: (id: EntityId) => string | undefined): GhostView[] {
    const out: GhostView[] = [];
    if (this.showAll) return out;
    for (const g of this.ghosts.values()) {
      const tr = this.tracks.get(g.id);
      const since = tr?.hiddenAt !== undefined ? this.now - tr.hiddenAt : FADE_OUT_S;
      const age = (nowTick - g.tick) / this.tickHz;
      const sprite = spriteOf(g.id);
      const fade = Math.max(0, 1 - age / this.ghostS) * Math.min(1, since / FADE_OUT_S);
      out.push({ id: g.id, x: g.x, y: g.y, rot: g.rot, floor: g.floor, fade, ...(sprite ? { sprite } : {}) });
    }
    return out;
  }

  // Heard but not seen (owner, 2026-12-17): a footstep of a guard the player cannot see, within the step's own radius
  // of the player, leaves a pulse at his position through the wall. Feed every bus event; others are ignored.
  onEvent(type: string, payload: unknown, world: World, player: EntityId): void {
    if (type !== "noise" || this.showAll) return;
    const p = payload as { x?: number; y?: number; radius?: number; level?: number; actor?: EntityId; floor?: number; audience?: string; source?: string };
    if (p.audience !== "player" || p.actor === undefined || typeof p.x !== "number" || typeof p.y !== "number") return;
    // A drawn guard is already on screen; only fully hidden ones get a pulse.
    const tr = this.tracks.get(p.actor);
    if (tr && tr.hiddenAt === undefined) return;
    const T = typeOf<{ x: number; y: number; floor: number }>(world, "transform");
    const pt = T && world.get(player, T);
    if (!pt || (p.floor !== undefined && p.floor !== pt.floor)) return;
    const H = this.hearing;
    if (!H) return;
    const px = tileToUnits(pt.x);
    const py = tileToUnits(pt.y);
    // Same loudness as the audio engine plays the step at (audio/spatial.ts falloff), with its wall cut when a wall
    // or closed door stands between; a step the player cannot hear leaves no pulse.
    const upt = H.unitsPerTile ?? 256;
    const tiles = Math.hypot(p.x - px, p.y - py) / upt;
    let gain = falloff(tiles, H);
    if (viewBlocked(occupancyOf(world), pt.floor, px, py, p.x, p.y)) gain *= 10 ** (H.occlusion.gainDb / 20);
    // Corner tell (critic round 4 G4-6): a guard about to round the corner always leaves a pulse, however muffled,
    // so a close catch never comes from nowhere. Guards themselves stay hidden (owner keeper).
    if (tiles <= CORNER_TELL_TILES) gain = Math.max(gain, CORNER_TELL_GAIN);
    if (gain <= HEARD_MIN_GAIN) return;
    this.pulses.push({ x: p.x / 256, y: p.y / 256, floor: pt.floor, t0: this.now, level: Math.min(100, 100 * gain), run: (p.source ?? "").endsWith("run") });
  }

  private pulses: { x: number; y: number; floor: number; t0: number; level: number; run: boolean }[] = [];

  // Pulses still alive at the last update's clock, with their age in seconds.
  heardViews(lifeS = HEARD_SECONDS): HeardView[] {
    this.pulses = this.pulses.filter((p) => this.now - p.t0 < lifeS);
    return this.pulses.map((p) => ({ x: p.x, y: p.y, floor: p.floor, age: Math.max(0, this.now - p.t0), level: p.level, run: p.run }));
  }

  ghostOf(id: EntityId): Ghost | undefined {
    return this.ghosts.get(id);
  }

  reset(): void {
    this.ghosts.clear();
    this.first = true;
    this.pulses = [];
    this.tracks.clear();
    this.lastPose.clear();
  }
}

// Drops the characters the player cannot see, and their cones, rings and off-screen arrows. Cameras and other
// observers without a role stay; the HUD (the player's own detection meter) is kept as computed from every observer.
// A character fading in or out gets its alpha scaled (a VisibleSet from PlayerView.update carries it); its cone and
// ring go once it is under half faded, so they never outlive the figure.
export function applyPlayerView<E extends Pick<EntityView, "id" | "alpha">>(entities: readonly E[], detect: DetectView | undefined, visible: ReadonlySet<EntityId>, hidden: (id: EntityId) => boolean): { entities: E[]; detect: DetectView | undefined } {
  const alphaOf = (id: EntityId) => (visible instanceof VisibleSet ? (visible.alpha.get(id) ?? 1) : 1);
  const keep = (id: EntityId) => !hidden(id) || visible.has(id);
  return {
    entities: entities.filter((e) => keep(e.id)).map((e) => (hidden(e.id) && alphaOf(e.id) < 1 ? { ...e, alpha: (e.alpha ?? 1) * alphaOf(e.id) } : e)),
    detect: detect && { ...detect, observers: detect.observers.filter((o) => keep(o.id) && (!hidden(o.id) || alphaOf(o.id) >= 0.5)) },
  };
}

// Whether `id` is a character the player view governs (a role that is not the player).
export function isCharacter(world: World, id: EntityId, player: EntityId): boolean {
  const R = typeOf<unknown>(world, "role");
  return id !== player && !!R && world.has(id, R);
}
