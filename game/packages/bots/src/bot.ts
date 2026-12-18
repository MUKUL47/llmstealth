import { DIR_X, DIR_Y, Rng, UNITS_PER_TILE, floorDiv, isqrt, normalizeHeading, scale, truncDiv, type EntityId, type GameEvent, type World } from "@llmstealth/core";
import { Container, Health, Interactable, Inventory, Lockable, Pickup, Role, Solid, Transform, lookupOf } from "@llmstealth/gameplay-base";
import { findPath, findRoute, type Tile } from "./astar.js";
import { Grid, HALF, centreUnits, unitsOf } from "./grid.js";
import type { BotStyle, Gait } from "./style.js";

// The parts of headless's PlaySession a bot drives; structural, so the bot never imports the host.
export interface BotSession {
  world: World;
  sched: { step(): void };
  player: EntityId;
  events: GameEvent[];
  command(type: string, payload?: unknown): void;
  byName(name: string): EntityId | undefined;
}

export interface BotOptions {
  style: BotStyle;
  seed: number;
  size: { w: number; h: number };
  // Map entity id of an item to take before the exit.
  objective?: string;
  // A level whose objective sits behind a door that opens on its own (a clock's time lock): with no way to it, hide
  // in the hiding place nearest it and try again, instead of giving up.
  waitForLocks?: boolean;
  // Ticks to stay hidden after such a door opens: a player who read the clock knows who is still at the door. Each
  // run waits between this and twice this (seeded), so the runs do not all leave on the same tick.
  lockSettleTicks?: number;
  // Tile rects a scouting player knows are watched (a post guard's desk), with an extra path cost; each style pays it
  // in proportion to how much it avoids guard cones (reckless not at all).
  avoid?: Array<{ rect: [number, number, number, number]; cost: number }>;
  // Levers to pull in order before the objective (a breaker to cut, a console to hold), from the sidecar's clever
  // routes: the lever-aware soak style plays the shortcuts a reading player would try (critic round 4 L4-I18).
  // `after`: the tick from which the lever is worth pulling (the desk is empty from the shift change); the bot hides
  // near it until then.
  levers?: Array<{ target: string; verb: string; after?: number; hide?: string }>;
  // Hiding places that only hold for part of the clock (a guard checks them at a set time): the bot, like a player who
  // read the time card, uses one only from `from` and leaves it before `until` (ticks).
  hideWindows?: Array<{ name: string; from?: number; until?: number }>;
}

// Event and component ids owned by other packages, matched by string so bots depends on none of them.
export const EV = {
  caught: "caught",
  spot: "spot",
  sight: "sight",
  exitReached: "exit_reached",
  missionWon: "mission_won",
  objectiveBlocked: "objective_blocked",
  itemPicked: "item_picked",
  doorOpened: "door_opened",
  doorLocked: "door_locked",
  refused: "action_refused",
  lights: "lights_switched",
  hid: "hid",
  unhid: "unhid",
  interact: "interact",
} as const;
const MOVE = "move";
const INTERACT = "interact";
const THROW = "throw";
// Items the distractions throw action takes, matched by id so bots depends on no gameplay package.
const THROWN: readonly string[] = ["coin", "can", "bottle"];
// Wind-up (distractions throw.windupTicks 6) plus the tick the rules apply it.
const THROW_TICKS = 8;
const THROW_COOLDOWN = 300;
// Longer than a patrol's waypoint pause (up to about 4 s with jitter), so only a post guard draws the lure.
const STILL_TICKS = 90;
const GUARD_KINDS: readonly string[] = ["guard", "captain"];
const DEFAULT_CONE = { cosHalf: 853, range: 1536 };

interface Seen {
  x: number;
  y: number;
  heading: number;
  tick: number;
  cosHalf: number;
  range: number;
  // Tick since which he has stood on this spot.
  still: number;
}

// The name is kept because a picked-up item is destroyed and the lookup forgets it.
type Goal = { target: EntityId; name: string; verb: string; kind: "objective" | "key" | "lure" | "exit" | "lever"; tries: number; after?: number; hide?: string };

type Mode =
  | { kind: "path" }
  | { kind: "retreat"; to: Tile; since: number; cab?: EntityId; wait?: boolean }
  | { kind: "use"; target: EntityId; verb: string; phase: "face" | "go" | "busy"; from: number; waited: number; purpose: "goal" | "hide" | "unhide" }
  | { kind: "hidden"; cab: EntityId; since: number; calm: number }
  | { kind: "door"; door: EntityId; phase: "face" | "go" | "busy"; from: number; waited: number }
  | { kind: "done"; why: string };

export interface BotCounters {
  waitTicks: number;
  retreats: number;
  hides: number;
  replans: number;
  stuck: number;
  doorsOpened: number;
  picked: string[];
  throws: number;
}

const ARRIVE = 48;
const USE_TICKS = 80;
// A lever may be a hold (the vault console is 80 ticks) on top of the use itself.
const LEVER_TICKS = 200;
// Leaves a timed hiding place this many ticks before its window ends.
const UNHIDE_LEAD = 60;
// Path cost per tile of distance between a waiting place and what the bot waits for: a closer place is worth some risk.
const WAIT_DIST_COST = 60;
const SETTLE_TICKS = 2;
// Goal tiles may lie a little past the use range; the last steps are made toward the target itself.
const GOAL_SLACK = 40;
const USE_MARGIN = 12;
const APPROACH_TICKS = 30;
const RETREAT_EXPANSIONS = 900;
const RETREAT_MIN_HOLD = 40;
const RETREAT_MAX_HOLD = 400;
const MAX_HIDES = 6;
const HEAT_STEP = 60;
const BODY_COST = 300;
const BURN_TICKS = 300;
const STUCK_TICKS = 30;
const STUCK_UNITS = 48;
const RECENTRE_TICKS = 15;
const HIDE_BIAS = 60;
const HIDE_CALM = 60;
const HIDE_MIN = 100;
const HIDE_MAX = 900;
const STUCK_COST = 500;
const HEAT_MAX = 1200;
const TURN_INTENT = 10;
const INTENT = 127;

function towards(dx: number, dy: number, len: number): { ix: number; iy: number } {
  const d = isqrt(dx * dx + dy * dy);
  return d === 0 ? { ix: 0, iy: 0 } : { ix: scale(dx, len, d), iy: scale(dy, len, d) };
}

export class Bot {
  readonly grid: Grid;
  readonly counters: BotCounters = { waitTicks: 0, retreats: 0, hides: 0, replans: 0, stuck: 0, doorsOpened: 0, picked: [], throws: 0 };
  private readonly rng: Rng;
  private readonly noise: Uint8Array;
  private readonly memory = new Map<EntityId, Seen>();
  private readonly trail: Tile[] = [];
  private goals: Goal[] = [];
  private path: Tile[] = [];
  private idx = 0;
  private mode: Mode = { kind: "path" };
  private lastPlan = -1_000_000;
  private patience: number;
  private waited = 0;
  private anchor = { x: 0, y: 0, tick: 0 };
  private recentre = 0;
  private stuckOnGoal = 0;
  private nudge = 0;
  private approach = 0;
  // Extra cost on tiles where the bot had to back off; it makes later plans try another way round.
  private heat: Uint16Array;
  // Tick until which a tile does not count as a hiding place.
  private burnt: Int32Array;
  private retreatsOnGoal = 0;
  private nudgeDir = { ix: 0, iy: 0 };
  // Highest meter on the player among guards in view this tick and the last, of 1,000,000.
  private meterNow = 0;
  private meterPrev = 0;
  private lightEvents = 0;
  private lockOpenedAt = -1;
  private avoidCost: Uint16Array | undefined;
  private settleTicks = 0;
  private dropped = new Set<EntityId>();
  // Lures lying on the map at the start; a thrown one lands near a guard and is not worth fetching.
  private readonly lures = new Set<EntityId>();
  private throwing = 0;
  private throwReady = 0;
  private holdUntil = 0;
  maxSeenMeter = 0;

  constructor(
    private readonly s: BotSession,
    private readonly o: BotOptions,
  ) {
    const t = s.world.get(s.player, Transform)!;
    this.grid = new Grid(s.world, o.size.w, o.size.h, t.floor);
    this.rng = new Rng((o.seed * 2654435761) >>> 0);
    // Per-run path noise and patience make seeds meet the patrols at different moments, without the bot
    // ever touching the world's own rng streams.
    this.noise = new Uint8Array(o.size.w * o.size.h);
    for (let i = 0; i < this.noise.length; i++) this.noise[i] = this.rng.int(5);
    this.heat = new Uint16Array(o.size.w * o.size.h);
    this.burnt = new Int32Array(o.size.w * o.size.h);
    this.patience = o.style.maxWaitTicks + this.rng.int(o.style.maxWaitTicks + 1);
    if (o.lockSettleTicks) this.settleTicks = o.lockSettleTicks + this.rng.int(o.lockSettleTicks + 1);
    for (const e of s.world.query(Pickup, Transform)) if (THROWN.includes(s.world.get(e, Pickup)!.item)) this.lures.add(e);
    this.planGoals();
  }

  get status(): string {
    return this.mode.kind === "done" ? this.mode.why : this.mode.kind;
  }

  // Gave up: no goal left it can reach or use.
  get gaveUp(): boolean {
    return this.mode.kind === "done" && this.mode.why !== "exit";
  }

  get style(): BotStyle {
    return this.o.style;
  }

  // One decision and one sim tick.
  tick(): void {
    const s = this.s;
    if (this.mode.kind === "done") {
      this.idle();
      return;
    }
    this.perceive();
    if (this.throwing > 0) {
      this.throwing--;
      this.s.sched.step();
      return;
    }
    const me = this.me();
    const last = this.trail[this.trail.length - 1];
    if (!last || last.x !== me.tx || last.y !== me.ty) {
      this.trail.push({ x: me.tx, y: me.ty });
      if (this.trail.length > 64) this.trail.shift();
    }
    switch (this.mode.kind) {
      case "use":
      case "door":
        this.interacting();
        return;
      case "retreat":
        this.retreating();
        return;
      case "hidden":
        this.hiding();
        return;
      default:
        break;
    }
    if (this.inDanger()) {
      this.startRetreat();
      if ((this.mode as Mode).kind === "retreat") {
        this.retreating();
        return;
      }
    }
    const goal = this.goals[0];
    if (!goal) {
      this.mode = { kind: "done", why: "no_goal" };
      this.idle();
      return;
    }
    if (this.inReach(goal.target, me.x, me.y, -USE_MARGIN) || this.approach > APPROACH_TICKS) {
      this.approach = 0;
      this.mode = { kind: "use", target: goal.target, verb: goal.verb, phase: "face", from: s.events.length, waited: 0, purpose: "goal" };
      this.interacting();
      return;
    }
    if (this.s.world.tick - this.lastPlan >= this.o.style.replanTicks || this.idx >= this.path.length) this.replan();
    if (this.mode.kind !== "path") {
      this.idle();
      return;
    }
    this.follow(me);
  }

  private me(): { x: number; y: number; tx: number; ty: number } {
    const u = unitsOf(this.s.world, this.s.player)!;
    return { ...u, tx: floorDiv(u.x, UNITS_PER_TILE), ty: floorDiv(u.y, UNITS_PER_TILE) };
  }

  private send(type: string, payload?: unknown): void {
    this.s.command(type, payload);
    this.s.sched.step();
  }

  private idle(): void {
    this.send(MOVE, { ix: 0, iy: 0, mode: this.o.style.gait });
  }

  // Guards the player can see now: in view range with a clear line. The detection arcs over them are on screen too.
  private perceive(): void {
    const w = this.s.world;
    const me = unitsOf(w, this.s.player)!;
    const view = this.o.style.viewTiles * UNITS_PER_TILE;
    const obsType = w.componentType("observer");
    const detType = w.componentType("detection");
    let meter = 0;
    for (const e of w.query(Role, Transform)) {
      const kind = w.get(e, Role)!.kind;
      if (!GUARD_KINDS.includes(kind) || (w.get(e, Health)?.state ?? "alive") !== "alive") continue;
      const g = unitsOf(w, e)!;
      const dx = g.x - me.x;
      const dy = g.y - me.y;
      if (dx * dx + dy * dy > view * view || !this.grid.clearLine(me.x, me.y, g.x, g.y)) continue;
      const obs = obsType && w.has(e, obsType) ? (w.get(e, obsType) as { cosHalf: number; range: number }) : DEFAULT_CONE;
      const rot = w.get(e, Transform)!.rot;
      const prev = this.memory.get(e);
      const still = prev && prev.x === g.x && prev.y === g.y ? prev.still : w.tick;
      this.memory.set(e, { x: g.x, y: g.y, heading: normalizeHeading(Math.round((rot * 16) / 360)), tick: w.tick, cosHalf: obs.cosHalf, range: obs.range, still });
      if (detType && w.has(e, detType)) {
        const d = w.get(e, detType) as { meter: number; target?: EntityId };
        if ((d.target === undefined || d.target === this.s.player) && d.meter > meter) meter = d.meter;
      }
    }
    this.meterPrev = this.meterNow;
    this.meterNow = meter;
    if (meter > this.maxSeenMeter) this.maxSeenMeter = meter;
    let lights = 0;
    for (let i = this.lightEvents; i < this.s.events.length; i++) {
      const e = this.s.events[i]!;
      if (e.type === EV.lights) lights++;
      // Actor 0 is no one: a door the level opened by itself (a clock step).
      else if (e.type === EV.doorOpened && (e.payload as { actor?: number }).actor === 0 && this.lockOpenedAt < 0) this.lockOpenedAt = e.tick;
    }
    this.lightEvents = this.s.events.length;
    if (lights > 0) this.grid.refreshLight();
  }

  private known(maxAge: number): Seen[] {
    const out: Seen[] = [];
    const now = this.s.world.tick;
    for (const m of this.memory.values()) if (now - m.tick <= maxAge) out.push(m);
    return out;
  }

  private watchedBy(g: Seen, x: number, y: number): boolean {
    const st = this.o.style;
    const cx = centreUnits(x);
    const cy = centreUnits(y);
    const dx = cx - g.x;
    const dy = cy - g.y;
    const d = isqrt(dx * dx + dy * dy);
    if (d <= UNITS_PER_TILE) return true;
    const light = this.grid.lightAt(x, y);
    const reach = truncDiv(g.range * (300000 + 700 * light), 1000000) + st.reachMarginUnits;
    if (d > reach) return false;
    const h = normalizeHeading(g.heading);
    if ((DIR_X[h]! * dx + DIR_Y[h]! * dy) * 1000 < (g.cosHalf - st.coneMarginCos) * 1024 * d) return false;
    return this.grid.clearLine(g.x, g.y, cx, cy);
  }

  private watched(x: number, y: number, guards: readonly Seen[]): boolean {
    for (const g of guards) if (this.watchedBy(g, x, y)) return true;
    return false;
  }

  private planGoals(): void {
    const w = this.s.world;
    const goals: Goal[] = [];
    for (const l of this.o.levers ?? []) {
      const t = this.s.byName(l.target);
      if (t !== undefined) goals.push({ target: t, name: l.target, verb: l.verb, kind: "lever", tries: 0, ...(l.after !== undefined ? { after: l.after } : {}), ...(l.hide ? { hide: l.hide } : {}) });
    }
    if (this.o.objective) {
      const t = this.s.byName(this.o.objective);
      if (t !== undefined) goals.push({ target: t, name: this.o.objective, verb: this.verbFor(t, "pick_up"), kind: "objective", tries: 0 });
    }
    const exits = lookupOf(w)?.withTag("exit") ?? [];
    const exit = [...exits].sort((a, b) => a - b)[0];
    if (exit !== undefined) goals.push({ target: exit, name: this.nameOf(exit), verb: this.verbFor(exit, "use"), kind: "exit", tries: 0 });
    this.goals = goals;
  }

  private nameOf(e: EntityId): string {
    return lookupOf(this.s.world)?.nameOf(e) ?? `#${e}`;
  }

  private verbFor(e: EntityId, want: string): string {
    const acts = this.s.world.get(e, Interactable)?.actions ?? [];
    return acts.includes(want) ? want : (acts[0] ?? want);
  }

  private centre(e: EntityId): { x: number; y: number } | undefined {
    const w = this.s.world;
    const t = w.get(e, Transform);
    if (!t) return undefined;
    const sol = w.get(e, Solid);
    const tx = Math.floor(t.x);
    const ty = Math.floor(t.y);
    if (!sol || !sol.active) return { x: centreUnits(tx), y: centreUnits(ty) };
    if (sol.shape === "edge") {
      const vertical = t.rot % 180 === 90 || t.rot % 180 === -90;
      return vertical ? { x: tx * UNITS_PER_TILE, y: ty * UNITS_PER_TILE + sol.w * HALF } : { x: tx * UNITS_PER_TILE + sol.w * HALF, y: ty * UNITS_PER_TILE };
    }
    return unitsOf(w, e);
  }

  private inReach(e: EntityId, x: number, y: number, pad: number): boolean {
    const c = this.centre(e);
    const it = this.s.world.get(e, Interactable);
    if (!c || !it) return false;
    const r = Math.max(32, it.range + pad);
    return (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) <= r * r;
  }

  private tileCost(guards: readonly Seen[]): (x: number, y: number) => number {
    const st = this.o.style;
    const w = this.grid.w;
    const watched = new Uint8Array(this.grid.w * this.grid.h);
    for (const g of st.coneCost > 0 ? guards : []) {
      const r = truncDiv(g.range + st.reachMarginUnits, UNITS_PER_TILE) + 1;
      const gx = floorDiv(g.x, UNITS_PER_TILE);
      const gy = floorDiv(g.y, UNITS_PER_TILE);
      for (let y = Math.max(0, gy - r); y <= Math.min(this.grid.h - 1, gy + r); y++) {
        for (let x = Math.max(0, gx - r); x <= Math.min(w - 1, gx + r); x++) {
          if (!(watched[y * w + x]! & 1) && this.watchedBy(g, x, y)) watched[y * w + x] = 1;
        }
      }
    }
    // A guard's body blocks the way like a prop for as long as it stands there.
    for (const g of this.known(2)) {
      const i = floorDiv(g.y, UNITS_PER_TILE) * w + floorDiv(g.x, UNITS_PER_TILE);
      watched[i] = watched[i]! | 2;
    }
    const avoid = this.avoidCost ??= this.avoidGrid();
    return (x, y) => avoid[y * w + x]! + this.noise[y * w + x]! + this.heat[y * w + x]! + (watched[y * w + x]! & 2 ? BODY_COST : 0) + truncDiv(st.lightCost * this.grid.lightAt(x, y), 1000) + (watched[y * w + x]! & 1 ? st.coneCost : 0);
  }

  private replan(): void {
    this.lastPlan = this.s.world.tick;
    this.counters.replans++;
    const goal = this.goals[0];
    if (!goal) return;
    const me = this.me();
    if (goal.kind !== "lure" && goal.kind !== "exit") {
      const lure = this.nearLure(me);
      if (lure !== undefined) {
        this.goals.unshift({ target: lure, name: this.nameOf(lure), verb: this.verbFor(lure, "take"), kind: "lure", tries: 0 });
        return this.replan();
      }
    }
    const keys = this.grid.keysOf(this.s.player);
    const cost = this.tileCost(this.known(this.o.style.memoryTicks));
    const c = this.centre(goal.target);
    if (!c) return this.dropGoal("goal_gone");
    const towardsTile = { x: floorDiv(c.x, UNITS_PER_TILE), y: floorDiv(c.y, UNITS_PER_TILE) };
    const isGoal = (x: number, y: number) => this.inReach(goal.target, centreUnits(x), centreUnits(y), GOAL_SLACK - goal.tries * 48);
    const from = { x: me.tx, y: me.ty };
    const direct = findRoute(this.grid, { from, isGoal, towards: towardsTile, keys, tileCost: cost });
    // A key that opens a door can make a cheaper way round a guard; compare fetching it first with going direct.
    let viaKey: { key: EntityId; cost: number } | undefined;
    if (goal.kind !== "key") {
      for (const k of this.keyPickups(keys)) {
        const kc = this.centre(k)!;
        const toKey = findRoute(this.grid, {
          from,
          isGoal: (x, y) => this.inReach(k, centreUnits(x), centreUnits(y), GOAL_SLACK),
          towards: { x: floorDiv(kc.x, UNITS_PER_TILE), y: floorDiv(kc.y, UNITS_PER_TILE) },
          keys,
          tileCost: cost,
        });
        if (!toKey) continue;
        const at = toKey.path[toKey.path.length - 1] ?? from;
        const after = findRoute(this.grid, { from: at, isGoal, towards: towardsTile, keys: [...keys, this.s.world.get(k, Pickup)!.item], tileCost: cost });
        if (after && (!viaKey || toKey.cost + after.cost < viaKey.cost)) viaKey = { key: k, cost: toKey.cost + after.cost };
      }
    }
    if (viaKey && (!direct || viaKey.cost < direct.cost)) {
      this.goals.unshift({ target: viaKey.key, name: this.nameOf(viaKey.key), verb: this.verbFor(viaKey.key, "pick_up"), kind: "key", tries: 0 });
      return this.replan();
    }
    const path = direct?.path;
    if (goal.kind === "objective" && this.o.waitForLocks && (!path || this.settling())) return this.waitNear(goal.target, from, keys, cost);
    if (goal.kind === "lever" && goal.after !== undefined && this.s.world.tick < goal.after) return this.waitNear(goal.target, from, keys, cost, goal.hide);
    if (!path) return this.dropGoal("no_path");
    this.path = path;
    this.idx = 0;
  }

  private avoidGrid(): Uint16Array {
    const g = new Uint16Array(this.grid.w * this.grid.h);
    for (const a of this.o.avoid ?? []) {
      const c = Math.min(65535, truncDiv(a.cost * this.o.style.coneCost, 400));
      const [x0, y0, x1, y1] = a.rect;
      for (let y = Math.max(0, y0); y <= Math.min(this.grid.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(this.grid.w - 1, x1); x++) g[y * this.grid.w + x] = c;
    }
    return g;
  }

  private settling(): boolean {
    return this.o.waitForLocks === true && this.lockOpenedAt >= 0 && this.s.world.tick < this.lockOpenedAt + this.settleTicks;
  }

  // `prefer`: the hiding place the level's notes name for this wait (sidecar lure `hide`), when it can be reached.
  private waitNear(target: EntityId, from: Tile, keys: readonly string[], tileCost: (x: number, y: number) => number, prefer?: string): void {
    const c = this.centre(target)!;
    const dist = (e: EntityId) => {
      const k = this.centre(e)!;
      return truncDiv(isqrt((k.x - c.x) * (k.x - c.x) + (k.y - c.y) * (k.y - c.y)), UNITS_PER_TILE);
    };
    // The cheapest place to wait counting the way there, not simply the nearest: a hiding place beside the target is no
    // use behind a manned desk.
    let best: { cab: EntityId; score: number; path?: Tile[] } | undefined;
    const spots = this.hidingSpots().sort((a, b) => a - b);
    const named = prefer === undefined ? undefined : spots.find((e) => this.nameOf(e) === prefer);
    const pick = (list: readonly EntityId[]) => {
      for (const cab of list) {
        const extra = dist(cab) * WAIT_DIST_COST;
        if (this.inReach(cab, centreUnits(from.x), centreUnits(from.y), -USE_MARGIN)) {
          if (!best || extra < best.score) best = { cab, score: extra };
          continue;
        }
        const k = this.centre(cab)!;
        const r = findRoute(this.grid, { from, isGoal: (x, y) => this.inReach(cab, centreUnits(x), centreUnits(y), -USE_MARGIN), towards: { x: floorDiv(k.x, UNITS_PER_TILE), y: floorDiv(k.y, UNITS_PER_TILE) }, keys, tileCost });
        if (r && (!best || r.cost + extra < best.score)) best = { cab, score: r.cost + extra, path: r.path };
      }
    };
    // The named place may be shut off for now (behind a door still locked): then any other place will do.
    pick(named !== undefined ? [named] : spots);
    if (!best && named !== undefined) pick(spots);
    if (best && !best.path) {
      this.mode = { kind: "use", target: best.cab, verb: "hide", phase: "face", from: this.s.events.length, waited: 0, purpose: "hide" };
      return;
    }
    if (best?.path) {
      this.path = best.path;
      this.idx = 0;
      this.mode = { kind: "retreat", to: best.path[best.path.length - 1] ?? from, since: this.s.world.tick, cab: best.cab, wait: true };
      return;
    }
    // Nowhere to hide: stand still and plan again later.
    this.path = [];
    this.idx = 0;
  }

  // Key pickups that open a locked door the bot cannot open yet.
  private keyPickups(keys: readonly string[]): EntityId[] {
    const w = this.s.world;
    const needed = new Set<string>();
    for (const d of w.query(Lockable)) {
      const l = w.get(d, Lockable)!;
      if (l.locked && !keys.includes(l.key)) needed.add(l.key);
    }
    const out: EntityId[] = [];
    for (const e of w.query(Pickup, Transform)) {
      const p = w.get(e, Pickup)!;
      if (p.kind === "key" && needed.has(p.item) && !this.dropped.has(e) && !this.goals.some((g) => g.target === e)) out.push(e);
    }
    return out;
  }

  private dropGoal(why: string): void {
    const g = this.goals.shift();
    if (g) this.dropped.add(g.target);
    // Without the objective or a key the run cannot be won; the exit stays the last goal so a run still ends.
    if (!g || g.kind === "exit") this.mode = { kind: "done", why };
    this.path = [];
    this.idx = 0;
  }

  // Back off when a guard seen just now watches the bot's own tile, or a visible meter climbs past the style's line.
  private inDanger(): boolean {
    const st = this.o.style;
    if (st.backOffMeter === 0) return false;
    // Past these caps the bot makes a run for it, as a pinned player eventually does.
    if (this.retreatsOnGoal >= MAX_HIDES * 3) return false;
    if (this.meterNow >= st.backOffMeter && this.meterNow > this.meterPrev) return true;
    if (this.retreatsOnGoal >= MAX_HIDES) return false;
    const me = this.me();
    return this.watched(me.tx, me.ty, this.known(2));
  }

  // A tile no remembered guard has a line to within its reach: behind a wall, a tall prop or a closed door.
  private safe(x: number, y: number, guards: readonly Seen[]): boolean {
    if (this.burnt[y * this.grid.w + x]! > this.s.world.tick) return false;
    const cx = centreUnits(x);
    const cy = centreUnits(y);
    for (const g of guards) {
      const dx = cx - g.x;
      const dy = cy - g.y;
      const d = isqrt(dx * dx + dy * dy);
      if (d < 2 * UNITS_PER_TILE) return false;
      if (d <= g.range + this.o.style.reachMarginUnits && this.grid.clearLine(g.x, g.y, cx, cy)) return false;
    }
    return true;
  }

  private startRetreat(): void {
    const me = this.me();
    // Being seen here proves the estimate wrong for this tile: it is no hiding place for a while.
    this.burnt[me.ty * this.grid.w + me.tx] = this.s.world.tick + BURN_TICKS;
    const guards = this.known(this.o.style.memoryTicks);
    if (guards.length === 0) return;
    const from = { x: me.tx, y: me.ty };
    const keys = this.grid.keysOf(this.s.player);
    // Tiles a guard watches cost more, so the way out avoids the cone where it can.
    const tileCost = (x: number, y: number) => (this.watched(x, y, guards) ? 30 : 0);
    const out = findRoute(this.grid, { from, isGoal: (x, y) => this.safe(x, y, guards), keys, maxExpansions: RETREAT_EXPANSIONS, tileCost });
    let cab: EntityId | undefined;
    let route = out;
    if (this.o.style.hides) {
      const cabs = this.hidingSpots();
      const toCab = cabs.length === 0 ? undefined : findRoute(this.grid, {
        from,
        isGoal: (x, y) => cabs.some((c) => this.inReach(c, centreUnits(x), centreUnits(y), -USE_MARGIN)),
        keys,
        maxExpansions: RETREAT_EXPANSIONS,
        tileCost,
      });
      // A guard already closing in will look behind walls; a cabinet hides the bot from a search too.
      const pressed = this.meterNow >= this.o.style.backOffMeter || !out;
      if (toCab && pressed && (!out || toCab.cost <= out.cost + HIDE_BIAS)) {
        const end = toCab.path[toCab.path.length - 1] ?? from;
        cab = cabs.find((c) => this.inReach(c, centreUnits(end.x), centreUnits(end.y), -USE_MARGIN));
        route = toCab;
      }
    }
    if (!route) return;
    const path = route.path;
    if (path.length === 0 && cab === undefined) return;
    for (let y = 0; y < this.grid.h; y++) {
      for (let x = 0; x < this.grid.w; x++) {
        const i = y * this.grid.w + x;
        if (this.heat[i]! < HEAT_MAX && this.watched(x, y, guards)) this.heat[i] = this.heat[i]! + HEAT_STEP;
      }
    }
    const to = path[path.length - 1] ?? from;
    this.counters.retreats++;
    this.retreatsOnGoal++;
    this.path = path;
    this.idx = 0;
    this.mode = { kind: "retreat", to, since: this.s.world.tick, cab };
  }

  private retreating(): void {
    if (this.mode.kind !== "retreat") return;
    const me = this.me();
    const at = me.tx === this.mode.to.x && me.ty === this.mode.to.y;
    const held = this.s.world.tick - this.mode.since;
    // Arriving counts from the tile edge; a waiting bot walks on to the centre so the cabinet is in reach.
    if (at && this.mode.cab !== undefined && this.mode.wait) {
      const dx = centreUnits(this.mode.to.x) - me.x;
      const dy = centreUnits(this.mode.to.y) - me.y;
      if (dx * dx + dy * dy > 24 * 24) return this.moveTo(me, this.mode.to, this.o.style.retreatGait);
    }
    if (at && this.mode.cab !== undefined) {
      this.mode = { kind: "use", target: this.mode.cab, verb: "hide", phase: "face", from: this.s.events.length, waited: 0, purpose: "hide" };
      return this.interacting();
    }
    if (at && this.inDanger() && held > 10) {
      this.startRetreat();
      if (this.mode.kind === "retreat" && this.mode.since === this.s.world.tick) return this.idle();
    }
    const calm = this.meterNow < truncDiv(this.o.style.backOffMeter, 2) && !this.watched(me.tx, me.ty, this.known(2));
    if ((at && calm && held > RETREAT_MIN_HOLD) || held > RETREAT_MAX_HOLD) {
      this.mode = { kind: "path" };
      this.replan();
      this.idle();
      return;
    }
    while (this.idx < this.path.length) {
      const t = this.path[this.idx]!;
      const dx = centreUnits(t.x) - me.x;
      const dy = centreUnits(t.y) - me.y;
      if (dx * dx + dy * dy > ARRIVE * ARRIVE) break;
      this.idx++;
    }
    const next = this.path[this.idx];
    if (at || !next) return this.idle();
    const st = this.grid.step(me.tx, me.ty, next.x - me.tx, next.y - me.ty, this.grid.keysOf(this.s.player), false);
    if (st.doors.length > 0) {
      this.mode = { kind: "door", door: st.doors[0]!, phase: "face", from: this.s.events.length, waited: 0 };
      return this.interacting();
    }
    this.moveTo(me, next, this.o.style.retreatGait);
  }

  private follow(me: { x: number; y: number; tx: number; ty: number }): void {
    while (this.idx < this.path.length) {
      const t = this.path[this.idx]!;
      const dx = centreUnits(t.x) - me.x;
      const dy = centreUnits(t.y) - me.y;
      if (dx * dx + dy * dy > ARRIVE * ARRIVE) break;
      this.idx++;
    }
    const next = this.path[this.idx];
    if (!next) {
      // An empty path while a lever waits for its hour means nowhere to hide, not arrival: forcing the use from afar
      // made the interact take the nearest usable thing instead (c1-l3: the van doors at the spawn, a 2 s "win").
      if (this.stillWaiting()) return this.idle();
      // On the goal tile but not yet in reach: step in against the prop or onto the item, then use it.
      const goal = this.goals[0];
      const c = goal ? this.centre(goal.target) : undefined;
      if (!c) return this.idle();
      this.approach++;
      this.send(MOVE, { mode: this.o.style.gait, ...towards(c.x - me.x, c.y - me.y, 60) });
      return;
    }
    if (Math.abs(next.x - me.tx) > 1 || Math.abs(next.y - me.ty) > 1) {
      this.replan();
      this.idle();
      return;
    }
    if (next.x !== me.tx || next.y !== me.ty) {
      const st = this.grid.step(me.tx, me.ty, next.x - me.tx, next.y - me.ty, this.grid.keysOf(this.s.player), false);
      if (st.doors.length > 0) {
        this.mode = { kind: "door", door: st.doors[0]!, phase: "face", from: this.s.events.length, waited: 0 };
        this.interacting();
        return;
      }
      if (!st.ok) {
        this.replan();
        this.idle();
        return;
      }
    }
    if (this.s.world.tick < this.holdUntil) {
      this.counters.waitTicks++;
      this.idle();
      return;
    }
    if (this.tryThrow(me)) return;
    const hold = this.shouldWait(me);
    if (hold === "wait") {
      this.counters.waitTicks++;
      this.idle();
      return;
    }
    if (hold === "hide") {
      this.startRetreat();
      if (this.mode.kind === "retreat") return this.retreating();
    }
    if (this.nudge > 0) {
      this.nudge--;
      this.send(MOVE, { ...this.nudgeDir, mode: this.o.style.gait });
      return;
    }
    // Pressing on without getting anywhere (sliding along a door frame or a rotated prop): first re-centre on the
    // current tile, which frees most corner snags; the next tile also gets a lasting cost so the replan may go round,
    // and every third time a random shove frees what re-centring does not.
    if (this.recentre > 0) {
      this.recentre--;
      return this.moveTo(me, { x: me.tx, y: me.ty }, this.gait());
    }
    const tick = this.s.world.tick;
    if (tick - this.anchor.tick >= STUCK_TICKS) {
      const moved = Math.abs(me.x - this.anchor.x) + Math.abs(me.y - this.anchor.y);
      this.anchor = { x: me.x, y: me.y, tick };
      if (moved < STUCK_UNITS) {
        this.counters.stuck++;
        this.stuckOnGoal++;
        const i = next.y * this.grid.w + next.x;
        this.heat[i] = Math.min(65535, this.heat[i]! + STUCK_COST);
        this.recentre = RECENTRE_TICKS;
        if (this.stuckOnGoal % 3 === 0) {
          this.nudge = 10;
          const h = this.rng.int(16);
          this.nudgeDir = { ix: truncDiv(DIR_X[h]! * INTENT, 1024), iy: truncDiv(DIR_Y[h]! * INTENT, 1024) };
        }
        this.replan();
        return this.idle();
      }
    }
    this.moveTo(me, next, this.gait());
  }

  // A guard seen just now covers the next tiles: hold if the bot's own tile is out of every guard's line, otherwise
  // go hide first. After a few hides on one goal the bot accepts the risk, or a post guard would pin it forever.
  private shouldWait(me: { tx: number; ty: number }): "go" | "wait" | "hide" {
    const st = this.o.style;
    if (st.maxWaitTicks === 0 || st.lookAheadTiles === 0) return "go";
    const guards = this.known(2);
    if (guards.length === 0) {
      this.waited = 0;
      return "go";
    }
    let ahead = this.watched(me.tx, me.ty, guards);
    for (let i = this.idx; i < Math.min(this.path.length, this.idx + st.lookAheadTiles); i++) {
      if (this.watched(this.path[i]!.x, this.path[i]!.y, guards)) ahead = true;
    }
    if (!ahead) {
      this.waited = 0;
      return "go";
    }
    if (this.waited < 0) {
      this.waited++;
      return "go";
    }
    if (!this.safe(me.tx, me.ty, guards)) return this.retreatsOnGoal < MAX_HIDES ? "hide" : "go";
    if (++this.waited > this.patience) {
      this.waited = -this.patience;
      return "go";
    }
    this.anchor.tick = this.s.world.tick;
    return "wait";
  }

  private throwable(): string | undefined {
    const inv = this.s.world.get(this.s.player, Inventory);
    return inv?.items.find((i) => THROWN.includes(i));
  }

  // A lure from the map within lureTiles, when the bot carries nothing to throw.
  private nearLure(me: { tx: number; ty: number }): EntityId | undefined {
    const st = this.o.style;
    if (!st.throws || this.throwable() !== undefined) return undefined;
    const w = this.s.world;
    for (const e of this.lures) {
      if (!w.isAlive(e) || this.dropped.has(e) || !w.has(e, Pickup)) continue;
      const t = w.get(e, Transform)!;
      if (Math.max(Math.abs(Math.floor(t.x) - me.tx), Math.abs(Math.floor(t.y) - me.ty)) <= st.lureTiles) return e;
    }
    return undefined;
  }

  // A guard seen just now covers the next tiles: throw the lure 2-3 tiles from him (inside the landing noise), on
  // his far side and at least 3 off the path, so he walks away to it, then hold while he goes.
  private tryThrow(me: { x: number; y: number; tx: number; ty: number }): boolean {
    const st = this.o.style;
    const tick = this.s.world.tick;
    if (!st.throws || tick < this.throwReady) return false;
    const item = this.throwable();
    if (item === undefined) return false;
    const look = this.path.slice(this.idx, this.idx + st.throwLookTiles);
    // Only at a guard who holds his spot: a walking one moves off by himself, and the one lure is kept for a post.
    const g = this.known(2).find((k) => tick - k.still >= STILL_TICKS && (this.watchedBy(k, me.tx, me.ty) || look.some((t) => this.watchedBy(k, t.x, t.y))));
    if (!g) return false;
    const gx = floorDiv(g.x, UNITS_PER_TILE);
    const gy = floorDiv(g.y, UNITS_PER_TILE);
    const avoid = [{ x: me.tx, y: me.ty }, ...this.path.slice(this.idx, this.idx + st.throwLookTiles + 4)];
    // He must walk away from the thrower to reach it (the lure lies behind or beside him, never between).
    const gm = (gx - me.tx) * (gx - me.tx) + (gy - me.ty) * (gy - me.ty);
    let best: Tile | undefined;
    let bestScore = -1_000_000;
    for (let y = gy - 5; y <= gy + 5; y++) {
      for (let x = gx - 5; x <= gx + 5; x++) {
        if (!this.grid.free(x, y)) continue;
        const dg = (x - gx) * (x - gx) + (y - gy) * (y - gy);
        const dm = (x - me.tx) * (x - me.tx) + (y - me.ty) * (y - me.ty);
        if (dg < 4 || dg > 10 || dm < 9 || dm > 64 || dm < gm || (x - gx) * (me.tx - gx) + (y - gy) * (me.ty - gy) >= 0) continue;
        let near = 1_000_000;
        for (const a of avoid) near = Math.min(near, (x - a.x) * (x - a.x) + (y - a.y) * (y - a.y));
        if (near < 9 || !this.grid.clearLine(me.x, me.y, centreUnits(x), centreUnits(y))) continue;
        const score = 2 * near - dg;
        if (score > bestScore) (bestScore = score), (best = { x, y });
      }
    }
    if (!best) return false;
    this.send(THROW, { x: centreUnits(best.x), y: centreUnits(best.y), item });
    this.counters.throws++;
    this.throwing = THROW_TICKS;
    this.throwReady = tick + THROW_COOLDOWN;
    this.holdUntil = tick + THROW_TICKS + st.throwHoldTicks;
    return true;
  }

  // Slow near guards, quick where none was seen lately: what a careful player does.
  private gait(): Gait {
    const st = this.o.style;
    // Pinned past every cap: creeping would only keep it in view longer, so it makes a dash.
    if (this.retreatsOnGoal >= MAX_HIDES * 3) return st.retreatGait;
    const me = this.me();
    const near = st.nearTiles * UNITS_PER_TILE;
    for (const g of this.known(st.memoryTicks)) {
      if ((g.x - me.x) * (g.x - me.x) + (g.y - me.y) * (g.y - me.y) <= near * near) return st.gait;
    }
    return st.calmGait;
  }

  private moveTo(me: { x: number; y: number }, t: Tile, gait: Gait): void {
    const dx = centreUnits(t.x) - me.x;
    const dy = centreUnits(t.y) - me.y;
    this.send(MOVE, { mode: gait, ...towards(dx, dy, INTENT) });
  }

  // Face, then use: the interact action takes the nearest usable thing in the facing cone, so facing comes first.
  private interacting(): void {
    const m = this.mode;
    if (m.kind !== "use" && m.kind !== "door") return;
    const w = this.s.world;
    const target = m.kind === "use" ? m.target : m.door;
    const verb = m.kind === "use" ? m.verb : "open";
    if (!w.isAlive(target)) return this.finishUse(true);
    const me = this.me();
    if (m.phase === "face") {
      const c = this.centre(target);
      if (!c) return this.finishUse(false);
      const face = towards(c.x - me.x, c.y - me.y, TURN_INTENT);
      m.phase = "go";
      if (face.ix !== 0 || face.iy !== 0) {
        this.send(MOVE, { ...face, mode: this.o.style.gait === "crouch" ? "crouch" : "sneak" });
        return;
      }
    }
    if (m.phase === "go") {
      m.from = this.s.events.length;
      m.phase = "busy";
      this.send(INTERACT, { verb });
      return;
    }
    const act = w.componentType("action");
    const slot = act && w.has(this.s.player, act) ? (w.get(this.s.player, act) as { current: string }) : undefined;
    const cap = m.kind === "use" && this.goals[0]?.target === m.target && this.goals[0]?.kind === "lever" ? LEVER_TICKS : USE_TICKS;
    if (slot?.current === INTERACT && m.waited < cap) {
      m.waited++;
      this.s.sched.step();
      return;
    }
    // The use finished; the rules apply its event in the next tick and the bus flushes after that.
    if (m.waited < cap + SETTLE_TICKS) {
      m.waited = Math.max(m.waited, cap) + 1;
      this.s.sched.step();
      return;
    }
    const evs = this.s.events.slice(m.from);
    const refused = evs.some((e) => e.type === EV.refused && (e.payload as { actor?: EntityId }).actor === this.s.player);
    this.finishUse(!refused && this.useWorked(target, evs));
  }

  private isHidden(): boolean {
    const t = this.s.world.componentType("hidden");
    return !!t && this.s.world.has(this.s.player, t);
  }

  private tileIndexOf(e: EntityId): number {
    const t = this.s.world.get(e, Transform)!;
    return Math.floor(t.y) * this.grid.w + Math.floor(t.x);
  }

  // Hiding places the bot may use: containers that take a person, not ones it already found taken or watched.
  private hidingSpots(): EntityId[] {
    const w = this.s.world;
    const out: EntityId[] = [];
    for (const e of w.query(Container, Transform)) {
      if (w.get(e, Container)!.hidesPerson && w.has(e, Interactable) && this.burnt[this.tileIndexOf(e)]! <= w.tick && this.inWindow(e, w.tick)) out.push(e);
    }
    return out;
  }

  private inWindow(cab: EntityId, tick: number): boolean {
    const name = this.nameOf(cab);
    const win = this.o.hideWindows?.find((h) => h.name === name);
    if (!win) return true;
    return tick >= (win.from ?? 0) && (win.until === undefined || tick < win.until - UNHIDE_LEAD);
  }

  // Inside a container: no move commands (they would walk the parked body out), only watching until things calm down.
  private hiding(): void {
    const m = this.mode;
    if (m.kind !== "hidden") return;
    if (!this.isHidden()) {
      this.mode = { kind: "path" };
      this.replan();
      return this.idle();
    }
    m.calm = this.known(2).length === 0 && this.meterNow === 0 ? m.calm + 1 : 0;
    const held = this.s.world.tick - m.since;
    const ready = ((m.calm >= HIDE_CALM && held >= HIDE_MIN) || held >= HIDE_MAX) && !this.settling();
    // A bot waiting out a clock would only walk out and climb back in (seen doing it beside a guard): it stays put
    // while the wait is not over and this place still holds.
    if (ready && this.inWindow(m.cab, this.s.world.tick) && this.stillWaiting()) {
      m.since = this.s.world.tick - HIDE_MIN + HIDE_CALM;
      this.s.sched.step();
      return;
    }
    if (ready || !this.inWindow(m.cab, this.s.world.tick)) {
      this.mode = { kind: "use", target: m.cab, verb: "hide", phase: "go", from: this.s.events.length, waited: 0, purpose: "unhide" };
      return this.interacting();
    }
    this.s.sched.step();
  }

  private stillWaiting(): boolean {
    const goal = this.goals[0];
    if (!goal) return false;
    if (goal.kind === "lever") return goal.after !== undefined && this.s.world.tick < goal.after;
    if (goal.kind !== "objective" || !this.o.waitForLocks) return false;
    const c = this.centre(goal.target);
    if (!c) return false;
    const me = this.me();
    const keys = this.grid.keysOf(this.s.player);
    const r = findRoute(this.grid, { from: { x: me.tx, y: me.ty }, isGoal: (x, y) => this.inReach(goal.target, centreUnits(x), centreUnits(y), GOAL_SLACK), towards: { x: floorDiv(c.x, UNITS_PER_TILE), y: floorDiv(c.y, UNITS_PER_TILE) }, keys, tileCost: () => 0 });
    return !r;
  }

  private useWorked(target: EntityId, evs: readonly GameEvent[]): boolean {
    const me = this.s.player;
    for (const e of evs) {
      const p = e.payload as Record<string, unknown>;
      if (e.type === EV.itemPicked && p.actor === me && p.pickup === target) return true;
      if (e.type === EV.exitReached && p.actor === me) return true;
      if ((e.type === EV.hid || e.type === EV.unhid) && p.actor === me) return true;
      if (e.type === EV.doorOpened && p.door === target) return true;
      if (e.type === EV.interact && p.actor === me && p.target === target) return true;
      if (e.type === EV.doorLocked && p.door === target) return false;
    }
    return !this.s.world.isAlive(target);
  }

  private finishUse(ok: boolean): void {
    const m = this.mode;
    this.mode = { kind: "path" };
    if (m.kind === "door") {
      if (ok) this.counters.doorsOpened++;
      this.replan();
      this.idle();
      return;
    }
    if (m.kind !== "use") return;
    if (m.purpose === "hide") {
      const hidden = this.isHidden();
      if (hidden) {
        this.counters.hides++;
        this.mode = { kind: "hidden", cab: m.target, since: this.s.world.tick, calm: 0 };
        this.s.sched.step();
        return;
      }
      this.burnt[this.tileIndexOf(m.target)] = this.s.world.tick + BURN_TICKS;
    }
    if (m.purpose !== "goal") {
      this.replan();
      this.idle();
      return;
    }
    const goal = this.goals[0];
    if (goal && goal.target === m.target) {
      if (ok) {
        this.goals.shift();
        this.stuckOnGoal = 0;
        this.retreatsOnGoal = 0;
        if (goal.kind !== "exit") this.counters.picked.push(goal.name);
        else this.mode = { kind: "done", why: "exit" };
      } else if (++goal.tries > 3) this.dropGoal("use_failed");
    }
    if (this.mode.kind === "path") this.replan();
    this.idle();
  }
}
