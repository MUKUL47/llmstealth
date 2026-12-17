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
import { Inventory, Lockable, MAX_MOVER_RADIUS, Mover, Role, Solid, Transform, bindLookup, bindOccupancy, spawnMap } from "@llmstealth/gameplay-base";
import { ACTION_REFUSED, ActorAction, CANCEL_COMMAND, DEFAULT_ACTIONS_CONFIG, INTERACT_ACTION, MOVE_ACTION, centreOf, type ActionRefusedEvent, type MoveMode } from "@llmstealth/actions";
import type { AssetRegistry, MapData } from "@llmstealth/schema";
import { WORLD_EVENTS } from "@llmstealth/world-rules";
import { bindSurfaces, setSenseDifficulty, type DetectionConfig, type Difficulty } from "@llmstealth/senses";
import { bindDirector, bindMission, bindZones, missionControllerOf } from "@llmstealth/plugins";
import { Brain, bindNpcWorld, type NpcStimulusDef } from "@llmstealth/npc";
import { loadContent } from "./content-host.js";

export const PLAYER_NAME = "player";
export const DEFAULT_PLAYER_ASSET = "player.basic";

export interface PlayOptions {
  seed?: number;
  playerAsset?: string;
  // The same config the senses plugin was built from; guards read their observer tuning and meters through it.
  detection?: DetectionConfig;
  difficulty?: Difficulty;
  // Item ids the player starts with (a coin to throw).
  pocket?: readonly string[];
  // Asset id -> component diffs added to every spawned entity of that asset whose components this profile registers.
  // Lets a play profile give plain props a role (a printer becomes a jammable device) without making the content
  // pack depend on the play plugins.
  assetExtras?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  // Stimulus table (distractions.json engine.stimuli) the guards use to decide who answers a distraction.
  stimuli?: Readonly<Record<string, NpcStimulusDef>>;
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
  map: MapData;
  registry: AssetRegistry;
  // Asset id an entity was spawned from (the player's own asset included); runtime entities have none.
  assetOf(e: EntityId): string | undefined;
  nameOf(e: EntityId): string | undefined;
  // Zone id under the entity's tile, from the map's zone rects.
  zoneOf(e: EntityId): string | undefined;
  command(type: string, payload?: unknown): void;
}

export function zoneAt(map: MapData, floor: number, x: number, y: number): string | undefined {
  const f = map.floors.find((fl) => fl.id === floor);
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return f?.zones?.find((z) => z.rects.some((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h))?.id;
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
  const assetOf = map.floors.flatMap((f) => (f.entities ?? []).map((e) => e.asset));
  const extraErrors = addAssetExtras(world, s.entities, assetOf, options.assetExtras ?? {});
  if (extraErrors.length > 0) return { ok: false, errors: extraErrors };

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
  if (options.pocket && options.pocket.length > 0) {
    const inv = world.get(player, Inventory) ?? world.add(player, Inventory);
    inv.items.push(...options.pocket);
  }

  // Mover radius defaults to 90; characters take their circle radius so contact is at exactly r1 + r2 both ways.
  for (const e of s.entities) {
    const sol = world.get(e, Solid);
    if (!world.has(e, Role) || sol?.shape !== "circle") continue;
    // Characters stand on tile centres like the player (orchestrator rule); on the corner they start inside walls and
    // never leave their spawn tile.
    const t = world.get(e, Transform)!;
    t.x = Math.floor(t.x) + 0.5;
    t.y = Math.floor(t.y) + 0.5;
    if (!world.has(e, Mover)) world.add(e, Mover, { radius: Math.min(sol.radius, MAX_MOVER_RADIUS) });
  }
  bindOccupancy(world, map);
  // Guards path over the occupancy grid, so the npc binding must come after it.
  if (world.componentType(Brain.id)) bindNpcWorld(world, { routes: map.routes ?? [], detection: options.detection, stimuli: options.stimuli });
  if (options.difficulty) setSenseDifficulty(world, options.difficulty);
  const names = new Map(s.index);
  names.set(PLAYER_NAME, player);
  const tags = new Map(s.assetTags);
  if (asset.tags && asset.tags.length > 0) tags.set(player, [...asset.tags]);
  const lookup = bindLookup(world, { index: names, assetTags: tags });

  // A picked-up item is gone by the time a listener asks where it was; its spawn zone answers instead.
  const spawnZones = new Map<EntityId, string>();
  const spawnAsset = new Map<EntityId, string>(s.entities.map((e, i) => [e, assetOf[i]!]));
  for (const e of s.entities) {
    const t = world.get(e, Transform);
    const z = t && zoneAt(map, t.floor, t.x, t.y);
    if (z) spawnZones.set(e, z);
  }
  const events: GameEvent[] = [];
  sched.bus.on("*", (e) => void events.push(e));
  const zoneOf = (e: EntityId) => {
    const t = world.get(e, Transform);
    return t ? zoneAt(map, t.floor, t.x, t.y) : spawnZones.get(e);
  };
  bindMission(plugins, { isPlayer: (e) => e === player, nameOf: (e) => lookup.nameOf(e), zoneOf });
  bindZones(world, zoneOf);
  const mission = missionControllerOf(plugins);
  bindDirector(plugins, { commands: sched.commands, map, ...(mission ? { mission } : {}) });
  // A zone's own surface wins ("carpet"); otherwise hearing maps its room kind to one.
  bindSurfaces(world, (floor, x, y) => {
    const id = zoneAt(map, floor, x / UNITS_PER_TILE, y / UNITS_PER_TILE);
    const z = id === undefined ? undefined : map.floors.find((f) => f.id === floor)?.zones?.find((zz) => zz.id === id);
    return z ? ((z as { surface?: string }).surface ?? z.kind) : undefined;
  });
  return {
    ok: true,
    session: {
      world,
      sched,
      player,
      byName: (n) => lookup.byName(n),
      events,
      map,
      registry: content.registry,
      assetOf: (e) => (e === player ? assetId : spawnAsset.get(e)),
      nameOf: (e) => lookup.nameOf(e),
      zoneOf,
      command: (type, payload) => sched.commands.push({ tick: world.tick, source: "script", actor: player, type, payload }),
    },
  };
}

function addAssetExtras(world: World, entities: readonly EntityId[], assetOf: readonly string[], extras: NonNullable<PlayOptions["assetExtras"]>): string[] {
  const errors: string[] = [];
  entities.forEach((e, i) => {
    const comps = extras[assetOf[i]!];
    if (!comps) return;
    for (const [cid, diff] of Object.entries(comps).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
      const type = world.componentType(cid);
      if (!type) continue;
      const base = world.get(e, type);
      const r = applyDiff(type, base ? { ...(base as object), ...(diff as object) } : diff);
      if (!r.ok) errors.push(...r.errors.map((m) => `asset extras "${assetOf[i]}": ${m}`));
      else if (base) Object.assign(base as object, r.value);
      else world.add(e, type, r.value as Partial<unknown>);
    }
  });
  return errors;
}

// Tile coordinates for `go` and `throw`, map entity ids for `use`. `act` sends a verb command (subdue, drag, drop) at
// the nearest fitting target and waits for it; `wait` steps idle ticks.
export type PlayStep =
  | { go: [number, number]; mode?: MoveMode }
  | { use: string; verb?: string }
  | { throw: [number, number] }
  | { act: string; target?: string }
  | { face: [number, number] }
  | { wait: number; mode?: MoveMode };

export interface ScriptLimits {
  // Ticks a `go` may make no progress before the script fails.
  stuckTicks: number;
  // Ticks a `use` may take from command to settled.
  useTicks: number;
}

// useTicks covers the longest hold a level sets (the c1-l3 vault console, 80 ticks).
export const DEFAULT_LIMITS: ScriptLimits = { stuckTicks: 40, useTicks: 100 };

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

// A closed door counts as on the route when it is the use prompt while the runner makes no progress: it opens it
// the way a player would and walks on.
const DOOR_STUCK_TICKS = 4;

function closedDoorAhead(s: PlaySession): EntityId | undefined {
  const slot = s.world.get(s.player, ActorAction);
  const t = slot?.promptTarget ?? 0;
  if (t === 0 || slot!.promptVerb !== "open") return undefined;
  const sol = s.world.get(t, Solid);
  return sol?.active && s.world.has(t, Lockable) ? t : undefined;
}

function go(s: PlaySession, tx: number, ty: number, mode: MoveMode, limits: ScriptLimits): string | undefined {
  const gx = Math.round(tx * UNITS_PER_TILE);
  const gy = Math.round(ty * UNITS_PER_TILE);
  // Only shapes the final approach; a host with other speeds still arrives, a tick or two later.
  const speed = DEFAULT_ACTIONS_CONFIG.move.speeds[mode];
  let best = Infinity;
  let sinceBest = 0;
  // A door that will not open (stuck, locked) must fail the step, not be tried forever.
  let doorTries = 0;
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
    } else {
      ++sinceBest;
      const door = sinceBest === DOOR_STUCK_TICKS ? closedDoorAhead(s) : undefined;
      if (door !== undefined && ++doorTries > 3) return `door #${door} will not open going to (${tx}, ${ty})`;
      if (door !== undefined) {
        s.command(MOVE_ACTION, { ix: 0, iy: 0, mode });
        s.sched.step();
        const err = useEntity(s, door, "open", `door #${door}`, limits);
        if (err) return err;
        best = Infinity;
        sinceBest = 0;
        continue;
      }
      if (sinceBest > limits.stuckTicks) return `stuck at (${p.x / UNITS_PER_TILE}, ${p.y / UNITS_PER_TILE}) going to (${tx}, ${ty})`;
    }
    // Slows down for the last step so it lands inside the arrival radius instead of jumping over it.
    const len = d >= speed ? 127 : Math.max(1, scale(d, 127, speed));
    s.command(MOVE_ACTION, { mode, ...towards(gx - p.x, gy - p.y, len) });
    s.sched.step();
  }
}

function faceUnits(s: PlaySession, x: number, y: number, mode: MoveMode = "sneak"): void {
  const p = posUnits(s);
  const face = towards(x - p.x, y - p.y, TURN_INTENT);
  if (face.ix !== 0 || face.iy !== 0) {
    s.command(MOVE_ACTION, { ...face, mode });
    s.sched.step();
  }
}

// Runs one verb command to its end; refused or failed verbs are script errors.
function runAction(s: PlaySession, type: string, payload: unknown, label: string, limits: ScriptLimits): string | undefined {
  const from = s.events.length;
  s.command(type, payload);
  s.sched.step();
  // The action runs its ticks, its event is applied by the rules in the next tick, their events flush after it.
  for (let i = 0; i < limits.useTicks; i++) {
    const refused = s.events.slice(from).find((e) => e.type === ACTION_REFUSED);
    if (refused) return `${label} refused: ${(refused.payload as ActionRefusedEvent).reason}`;
    if (s.world.get(s.player, ActorAction)?.current !== type) {
      s.sched.step();
      s.sched.step();
      return undefined;
    }
    s.sched.step();
  }
  s.command(CANCEL_COMMAND);
  return `${label} did not finish in ${limits.useTicks} ticks`;
}

function useEntity(s: PlaySession, target: EntityId, verb: string | undefined, name: string, limits: ScriptLimits): string | undefined {
  const c = centreOf(s.world, target);
  if (!c) return `"${name}" has no position`;
  faceUnits(s, c.x, c.y);
  return runAction(s, INTERACT_ACTION, verb === undefined ? undefined : { verb }, `use "${name}"`, limits);
}

function use(s: PlaySession, name: string, verb: string | undefined, limits: ScriptLimits): string | undefined {
  const target = s.byName(name);
  if (target === undefined) return `no live entity named "${name}"`;
  return useEntity(s, target, verb, name, limits);
}

function step(s: PlaySession, st: PlayStep, limits: ScriptLimits): string | undefined {
  if ("go" in st) return go(s, st.go[0], st.go[1], st.mode ?? "walk", limits);
  if ("use" in st) return use(s, st.use, st.verb, limits);
  if ("face" in st) {
    faceUnits(s, Math.round(st.face[0] * UNITS_PER_TILE), Math.round(st.face[1] * UNITS_PER_TILE), "crouch");
    return undefined;
  }
  if ("throw" in st) {
    const x = Math.round(st.throw[0] * UNITS_PER_TILE);
    const y = Math.round(st.throw[1] * UNITS_PER_TILE);
    return runAction(s, "throw", { x, y }, `throw at (${st.throw[0]}, ${st.throw[1]})`, limits);
  }
  if ("act" in st) {
    let payload: unknown = {};
    if (st.target !== undefined) {
      const t = s.byName(st.target);
      if (t === undefined) return `no live entity named "${st.target}"`;
      payload = { target: t };
    }
    return runAction(s, st.act, payload, st.act, limits);
  }
  for (let i = 0; i < st.wait; i++) {
    s.command(MOVE_ACTION, { ix: 0, iy: 0, mode: st.mode ?? "walk" });
    s.sched.step();
  }
  return undefined;
}

export function runScript(s: PlaySession, steps: readonly PlayStep[], limits: ScriptLimits = DEFAULT_LIMITS): ScriptResult {
  const t0 = s.world.tick;
  const from = s.events.length;
  for (let i = 0; i < steps.length; i++) {
    const err = step(s, steps[i]!, limits);
    if (caughtAfter(s, from)) return { ok: false, step: i, error: `caught at tick ${s.world.tick}`, caught: true };
    if (err) return { ok: false, step: i, error: err };
  }
  return { ok: true, ticks: s.world.tick - t0 };
}

export function playHash(s: PlaySession): string {
  return stateHash(s.world);
}
