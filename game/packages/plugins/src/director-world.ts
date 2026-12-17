import { UNITS_PER_TILE, byId, tileToUnits, type CommandQueue, type EntityId, type Plugin, type World } from "@llmstealth/core";
import { Container, Health, Pickup, Role, Transform, lookupOf, occupancyOf } from "@llmstealth/gameplay-base";
import { centreOf } from "@llmstealth/actions";
import { Fuse } from "@llmstealth/world-rules";
import { Brain, npcOrderPort } from "@llmstealth/npc";
import { createDirectorPlugin, rulesBackend, type Director, type DirectorWorld, type GuardView, type Point, type RecordedDecision, type RoomView, type SiteView } from "@llmstealth/director";
import type { MissionsController } from "@llmstealth/missions";

// Only the map fields the adapter reads, so this package needs no schema dependency.
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface DirectorMap {
  floors: ReadonlyArray<{ id: number; zones?: ReadonlyArray<{ id: string; rects: readonly Rect[] }> }>;
}

export interface DirectorBinding {
  // The scheduler's queue; decide commands enter the sim only through it.
  commands: CommandQueue;
  map: DirectorMap;
  mission?: MissionsController;
}

interface Slot {
  current?: DirectorBinding;
  record: RecordedDecision[];
  director?: Director;
}

const slots = new WeakMap<Plugin, Slot>();

const GUARD_ROLES = new Set(["guard", "captain"]);
const SWEEP_POINTS = 4;

const half = UNITS_PER_TILE / 2;
const tileCentreUnits = (t: number) => t * UNITS_PER_TILE + half;

function zoneAtTile(map: DirectorMap, tx: number, ty: number): string | undefined {
  for (const f of map.floors) {
    const z = f.zones?.find((zz) => zz.rects.some((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h));
    if (z) return z.id;
  }
  return undefined;
}

const touches = (a: Rect, b: Rect) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

// Rooms are fixed for a map; containers never move, so the whole list is built once per world.
const roomCache = new WeakMap<World, RoomView[]>();

function buildRooms(world: World, map: DirectorMap): RoomView[] {
  const occ = occupancyOf(world);
  const containers = world.query(Container, Transform).filter((e) => world.get(e, Container)!.hidesPerson);
  const out: RoomView[] = [];
  for (const f of map.floors) {
    const zones = f.zones ?? [];
    for (const z of zones) {
      const big = [...z.rects].sort((a, b) => b.w * b.h - a.w * a.h)[0];
      if (!big) continue;
      const centre = { x: tileCentreUnits(big.x + Math.floor(big.w / 2)), y: tileCentreUnits(big.y + Math.floor(big.h / 2)) };
      const neighbours = zones
        .filter((o) => o.id !== z.id && o.rects.some((r) => z.rects.some((q) => touches(r, q))))
        .map((o) => o.id)
        .sort(byId);
      // Walkable tiles nearest the rect's quarter points, so a sweep crosses the room.
      const want = [
        [big.x + Math.floor(big.w / 4), big.y + Math.floor(big.h / 4)],
        [big.x + Math.floor((3 * big.w) / 4), big.y + Math.floor(big.h / 4)],
        [big.x + Math.floor((3 * big.w) / 4), big.y + Math.floor((3 * big.h) / 4)],
        [big.x + Math.floor(big.w / 4), big.y + Math.floor((3 * big.h) / 4)],
      ] as const;
      const sweep: Point[] = [];
      const used = new Set<string>();
      for (const [wx, wy] of want.slice(0, SWEEP_POINTS)) {
        let best: [number, number] | undefined;
        let bestD = Infinity;
        for (let ty = big.y; ty < big.y + big.h; ty++) {
          for (let tx = big.x; tx < big.x + big.w; tx++) {
            if (occ?.isBlocked(f.id, tx, ty)) continue;
            const d = (tx - wx) * (tx - wx) + (ty - wy) * (ty - wy);
            if (d < bestD) {
              bestD = d;
              best = [tx, ty];
            }
          }
        }
        if (!best || used.has(`${best[0]},${best[1]}`)) continue;
        used.add(`${best[0]},${best[1]}`);
        sweep.push({ x: tileCentreUnits(best[0]), y: tileCentreUnits(best[1]) });
      }
      const inZone = containers.filter((e) => {
        const t = world.get(e, Transform)!;
        return t.floor === f.id && zoneAtTile(map, Math.floor(t.x), Math.floor(t.y)) === z.id;
      });
      out.push({ id: z.id, centre, neighbours, sweep, containers: inZone });
    }
  }
  return out.sort((a, b) => byId(a.id, b.id));
}

function guardState(b: Brain): GuardView["state"] {
  switch (b.state) {
    case "patrol":
    case "return":
      return b.wary ? "wary" : "calm";
    case "chase":
    case "detain":
      return "alert";
    default:
      return "busy";
  }
}

// The director's world view over the ECS, in units (256 per tile) like npc orders and body_found payloads. It never
// reads the player's position.
export function directorWorldOf(world: World, b: DirectorBinding): DirectorWorld {
  const lookup = lookupOf(world);
  const roomAt = (p: Point) => zoneAtTile(b.map, Math.floor(p.x / UNITS_PER_TILE), Math.floor(p.y / UNITS_PER_TILE)) ?? "open floor";
  const site = (e: EntityId): SiteView | undefined => {
    const c = world.isAlive(e) ? centreOf(world, e) : undefined;
    return c ? { id: e, room: roomAt(c), x: c.x, y: c.y } : undefined;
  };
  const sites = (es: Iterable<EntityId>) => [...new Set(es)].sort((x, y) => x - y).map(site).filter((s): s is SiteView => !!s);
  return {
    guards() {
      const out: GuardView[] = [];
      for (const e of world.query(Role, Transform)) {
        if (!GUARD_ROLES.has(world.get(e, Role)!.kind)) continue;
        const br = world.get(e, Brain);
        if (!br) continue;
        const t = world.get(e, Transform)!;
        const p = { x: tileToUnits(t.x), y: tileToUnits(t.y) };
        const h = world.get(e, Health);
        out.push({ id: e, name: lookup?.nameOf(e) ?? `guard ${e}`, trait: "steady", room: roomAt(p), x: p.x, y: p.y, state: guardState(br), seeing: br.seen, down: br.down || (!!h && h.state !== "alive") });
      }
      return out.sort((x, y) => x.id - y.id);
    },
    rooms() {
      let r = roomCache.get(world);
      if (!r) roomCache.set(world, (r = buildRooms(world, b.map)));
      return r;
    },
    roomAt,
    positionOf(e) {
      const c = world.isAlive(e) ? centreOf(world, e) : undefined;
      return c ? { x: c.x, y: c.y } : undefined;
    },
    exits: () => sites(lookup?.withTag("exit") ?? []),
    objectives() {
      const m = b.mission;
      if (!m) return [];
      const done = new Set(m.result().objectives.filter((o) => o.done).map((o) => o.id));
      const open = m.run.mission.objectives.filter((o) => !done.has(o.id));
      const items = new Set(open.filter((o) => o.type === "steal").map((o) => o.params.item));
      const named = open.filter((o) => o.type === "interact" && typeof o.params.target === "string").map((o) => lookup?.byName(o.params.target as string));
      const picks = world.query(Pickup, Transform).filter((e) => items.has(world.get(e, Pickup)!.item));
      return sites([...picks, ...named.filter((e): e is EntityId => e !== undefined)]);
    },
    powerOff: () => sites(world.query(Fuse, Transform).filter((e) => !world.get(e, Fuse)!.powered)),
    // Cheap and deterministic: the tile or one beside it is walkable on the guard's floor (solid targets are
    // approached from a side). The guard's own pathing handles the route.
    reachable(guard, p) {
      const t = world.isAlive(guard) ? world.get(guard, Transform) : undefined;
      const occ = occupancyOf(world);
      if (!t || !occ) return false;
      const tx = Math.floor(p.x / UNITS_PER_TILE);
      const ty = Math.floor(p.y / UNITS_PER_TILE);
      return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !occ.isBlocked(t.floor, tx + dx!, ty + dy!));
    },
    stillRelevant(hit) {
      if (hit.kind === "power_out") return world.isAlive(hit.ref) && world.get(hit.ref, Fuse)?.powered === false;
      return true;
    },
  };
}

// Built fresh per profile: the binding slot is per plugin object, so two sessions never share one. Rules backend only:
// sync and pure, so runs stay deterministic and need no network.
export function createPlayDirector(): Plugin {
  const slot: Slot = { record: [] };
  const commands = { push: (c: Parameters<CommandQueue["push"]>[0]) => slot.current?.commands.push(c) } as unknown as CommandQueue;
  const { plugin, director } = createDirectorPlugin({
    view: (world) => directorWorldOf(world, slot.current ?? { commands, map: { floors: [] } }),
    orders: npcOrderPort,
    commands,
    backend: rulesBackend,
    record: slot.record,
    frozen: () => {
      const phase = slot.current?.mission?.result().phase;
      return phase === "won" || phase === "failed";
    },
  });
  slot.director = director;
  slots.set(plugin, slot);
  return plugin;
}

export function bindDirector(plugins: readonly Plugin[], binding: DirectorBinding): boolean {
  for (const p of plugins) {
    const s = slots.get(p);
    if (s) {
      s.current = binding;
      return true;
    }
  }
  return false;
}

// The decision record of a built profile's director, to save with the run.
export function directorRecordOf(plugins: readonly Plugin[]): readonly RecordedDecision[] | undefined {
  for (const p of plugins) {
    const s = slots.get(p);
    if (s) return s.record;
  }
  return undefined;
}
