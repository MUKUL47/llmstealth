import {
  PluginManager,
  Scheduler,
  UNITS_PER_TILE,
  World,
  applyDiff,
  isqrt,
  scale,
  stateHash,
  tileToUnits,
  type EntityId,
  type GameEvent,
  type Plugin,
} from "@llmstealth/core";
import { parseMap } from "@llmstealth/schema";
import { MAX_MOVER_RADIUS, Mover, Role, Solid, Transform, bindLookup, bindOccupancy, spawnMap } from "@llmstealth/gameplay-base";
import { ACTION_REFUSED, ActorAction, DEFAULT_ACTIONS_CONFIG, INTERACT_ACTION, MOVE_ACTION, centreOf, type ActionRefusedEvent, type MoveMode } from "@llmstealth/actions";
import { WORLD_EVENTS } from "@llmstealth/world-rules";
import { setSenseDifficulty, type DetectionConfig, type Difficulty } from "@llmstealth/senses";
import { Brain, bindNpcWorld } from "@llmstealth/npc";
import { loadContent } from "./content-host.js";

export const PLAYER_NAME = "player";
export const DEFAULT_PLAYER_ASSET = "player.basic";

export interface PlayOptions {
  seed?: number;
  playerAsset?: string;
  // The same config the senses plugin was built from; guards read their observer tuning and meters through it.
  detection?: DetectionConfig;
  difficulty?: Difficulty;
}

// A playable world: the map spawned through the content host, a player on the map's player spawn, the occupancy grid
// and lookup bound, and commands fed through the scheduler queue exactly as a client would.
export interface PlaySession {
  world: World;
  sched: Scheduler;
  player: EntityId;
  byName(name: string): EntityId | undefined;
  // Every bus event in delivery order.
  events: GameEvent[];
  command(type: string, payload?: unknown): void;
}

export type PlayStart = { ok: true; session: PlaySession } | { ok: false; errors: string[] };

export function startPlay(plugins: readonly Plugin[], rawMap: unknown, options: PlayOptions = {}): PlayStart {
  const content = loadContent(plugins);
  if (!content.ok) return content;
  const world = new World(options.seed ?? 1);
  const sched = new Scheduler(world);
  const pm = new PluginManager({
    registerComponent: (t) => world.register(t),
    hasComponent: (id) => world.componentType(id) !== undefined,
    registerSystem: (s, order) => sched.addSystem(s, order),
  });
  // Content plugins only add assets, which loadContent already validated into the registry.
  const installed = pm.install(plugins.filter((p) => p.manifest.kind !== "content"));
  if (!installed.ok) return installed;
  const order = sched.resolve();
  if (order.length > 0) return { ok: false, errors: order };

  let map;
  try {
    map = parseMap(rawMap);
  } catch (e) {
    return { ok: false, errors: [`map: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const s = spawnMap(world, map, content.registry, (id) => world.componentType(id));
  if (!s.ok) return s;

  const spawn = s.entities.find((e) => (s.assetTags.get(e) ?? []).includes("spawn") && s.assetTags.get(e)!.includes("player"));
  if (spawn === undefined) return { ok: false, errors: ["map: no entity with the asset tags spawn and player"] };
  const assetId = options.playerAsset ?? DEFAULT_PLAYER_ASSET;
  const asset = content.registry.get(assetId);
  if (!asset) return { ok: false, errors: [`player asset "${assetId}" is not loaded`] };

  const errors: string[] = [];
  const player = world.create();
  for (const [cid, diff] of Object.entries(asset.components).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
    const type = world.componentType(cid);
    if (!type) {
      errors.push(`player asset "${assetId}" uses component "${cid}", which is not registered`);
      continue;
    }
    const r = applyDiff(type, diff);
    if (r.ok) world.add(player, type, r.value as Partial<unknown>);
    else errors.push(...r.errors.map((m) => `player asset "${assetId}": ${m}`));
  }
  if (!world.componentType(Mover.id)) errors.push("the player needs base.mover installed to move");
  if (errors.length > 0) return { ok: false, errors };
  const at = world.get(spawn, Transform)!;
  // A spawn marker sits on a tile; the player stands on its centre.
  world.add(player, Transform, { x: Math.floor(at.x) + 0.5, y: Math.floor(at.y) + 0.5, floor: at.floor, rot: at.rot });
  const solid = world.get(player, Solid);
  world.add(player, Mover, solid?.shape === "circle" ? { radius: solid.radius } : {});

  // Mover radius defaults to 90; characters take their circle radius so contact is at exactly r1 + r2 both ways.
  for (const e of s.entities) {
    const sol = world.get(e, Solid);
    if (world.has(e, Role) && !world.has(e, Mover) && sol?.shape === "circle") world.add(e, Mover, { radius: Math.min(sol.radius, MAX_MOVER_RADIUS) });
  }
  bindOccupancy(world, map);
  // Guards path over the occupancy grid, so the npc binding must come after it.
  if (world.componentType(Brain.id)) bindNpcWorld(world, { routes: map.routes ?? [], detection: options.detection });
  if (options.difficulty) setSenseDifficulty(world, options.difficulty);
  const names = new Map(s.index);
  names.set(PLAYER_NAME, player);
  const tags = new Map(s.assetTags);
  if (asset.tags && asset.tags.length > 0) tags.set(player, [...asset.tags]);
  const lookup = bindLookup(world, { index: names, assetTags: tags });

  const events: GameEvent[] = [];
  sched.bus.on("*", (e) => void events.push(e));
  return {
    ok: true,
    session: {
      world,
      sched,
      player,
      byName: (n) => lookup.byName(n),
      events,
      command: (type, payload) => sched.commands.push({ tick: world.tick, source: "script", actor: player, type, payload }),
    },
  };
}

// Tile coordinates for `go`, map entity ids for `use`.
export type PlayStep = { go: [number, number]; mode?: MoveMode } | { use: string; verb?: string };

export interface ScriptLimits {
  // Ticks a `go` may make no progress before the script fails.
  stuckTicks: number;
  // Ticks a `use` may take from command to settled.
  useTicks: number;
}

export const DEFAULT_LIMITS: ScriptLimits = { stuckTicks: 40, useTicks: 60 };

export type ScriptResult = { ok: true; ticks: number } | { ok: false; step: number; error: string; caught?: boolean };

// The npc package's "caught" event; a caught player's script ends there.
const CAUGHT = "caught";

function caughtAfter(s: PlaySession, from: number): boolean {
  for (let i = from; i < s.events.length; i++) {
    const e = s.events[i]!;
    if (e.type === CAUGHT && (e.payload as { target?: EntityId }).target === s.player) return true;
  }
  return false;
}

// Arrival radius in units; small enough that a script can line up on a door gap.
const ARRIVE = 8;
// An intent this short gives a zero step at every move speed up to 12 u/t (sneak), so it turns the actor in place.
const TURN_INTENT = 10;

const WORLD_EVENT_TYPES: ReadonlySet<string> = new Set(Object.values(WORLD_EVENTS));

export function worldEvents(session: PlaySession): Array<[string, unknown]> {
  return session.events.filter((e) => WORLD_EVENT_TYPES.has(e.type)).map((e) => [e.type, e.payload]);
}

function posUnits(s: PlaySession): { x: number; y: number } {
  const t = s.world.get(s.player, Transform)!;
  return { x: tileToUnits(t.x), y: tileToUnits(t.y) };
}

// (dx, dy) rescaled to integer length `len`, or (0, 0) for a zero vector.
function towards(dx: number, dy: number, len: number): { ix: number; iy: number } {
  const d = isqrt(dx * dx + dy * dy);
  return d === 0 ? { ix: 0, iy: 0 } : { ix: scale(dx, len, d), iy: scale(dy, len, d) };
}

function go(s: PlaySession, tx: number, ty: number, mode: MoveMode, limits: ScriptLimits): string | undefined {
  const gx = Math.round(tx * UNITS_PER_TILE);
  const gy = Math.round(ty * UNITS_PER_TILE);
  // Only shapes the final approach; a host with other speeds still arrives, a tick or two later.
  const speed = DEFAULT_ACTIONS_CONFIG.move.speeds[mode];
  let best = Infinity;
  let sinceBest = 0;
  for (;;) {
    const p = posUnits(s);
    const d = isqrt((gx - p.x) * (gx - p.x) + (gy - p.y) * (gy - p.y));
    if (d <= ARRIVE) {
      s.command(MOVE_ACTION, { ix: 0, iy: 0, mode });
      s.sched.step();
      return undefined;
    }
    if (d < best) {
      best = d;
      sinceBest = 0;
    } else if (++sinceBest > limits.stuckTicks) {
      return `stuck at (${p.x / UNITS_PER_TILE}, ${p.y / UNITS_PER_TILE}) going to (${tx}, ${ty})`;
    }
    // Slows down for the last step so it lands inside the arrival radius instead of jumping over it.
    const len = d >= speed ? 127 : Math.max(1, scale(d, 127, speed));
    s.command(MOVE_ACTION, { mode, ...towards(gx - p.x, gy - p.y, len) });
    s.sched.step();
  }
}

function use(s: PlaySession, name: string, verb: string | undefined, limits: ScriptLimits): string | undefined {
  const target = s.byName(name);
  if (target === undefined) return `no live entity named "${name}"`;
  const c = centreOf(s.world, target);
  if (!c) return `"${name}" has no position`;
  const p = posUnits(s);
  const face = towards(c.x - p.x, c.y - p.y, TURN_INTENT);
  if (face.ix !== 0 || face.iy !== 0) {
    s.command(MOVE_ACTION, { ...face, mode: "sneak" });
    s.sched.step();
  }
  const from = s.events.length;
  s.command(INTERACT_ACTION, verb === undefined ? undefined : { verb });
  s.sched.step();
  // The use runs its ticks, the interact event is applied by the rules in the next tick, their events flush after it.
  for (let i = 0; i < limits.useTicks; i++) {
    const refused = s.events.slice(from).find((e) => e.type === ACTION_REFUSED);
    if (refused) return `use "${name}" refused: ${(refused.payload as ActionRefusedEvent).reason}`;
    if (s.world.get(s.player, ActorAction)?.current !== INTERACT_ACTION) {
      s.sched.step();
      s.sched.step();
      return undefined;
    }
    s.sched.step();
  }
  return `use "${name}" did not finish in ${limits.useTicks} ticks`;
}

export function runScript(s: PlaySession, steps: readonly PlayStep[], limits: ScriptLimits = DEFAULT_LIMITS): ScriptResult {
  const t0 = s.world.tick;
  const from = s.events.length;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i]!;
    const err = "go" in st ? go(s, st.go[0], st.go[1], st.mode ?? "walk", limits) : use(s, st.use, st.verb, limits);
    if (caughtAfter(s, from)) return { ok: false, step: i, error: `caught at tick ${s.world.tick}`, caught: true };
    if (err) return { ok: false, step: i, error: err };
  }
  return { ok: true, ticks: s.world.tick - t0 };
}

export function playHash(s: PlaySession): string {
  return stateHash(s.world);
}
