import { tileToUnits, type ComponentType, type EntityId } from "@llmstealth/core";
import { Container, Transform } from "@llmstealth/gameplay-base";
import { sightBlocked } from "@llmstealth/senses";
import { NPC_EVENTS, enter, type Brain, type CaughtEvent, type Ctx } from "./brain.js";
import { sq, standTile, tileCentre, tileOfUnits } from "./common.js";
import type { Tile } from "./path.js";

const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

// Builds the search route as x, y, container triples: the container the target was seen getting into (if any), the
// last-seen tile, then hiding spots (tiles beside a container) and corners nearby, nearest first. Other containers are
// never opened: a player who hid unseen survives.
export function planSearch(c: Ctx, e: EntityId, b: Brain): void {
  const { world, spec, pf, occ } = c;
  const t = world.get(e, Transform)!;
  const floor = t.floor;
  const centre = tileOfUnits(b.px, b.py);
  const plan: number[] = [];
  const pulled = b.pull && world.isAlive(b.pull) ? world.get(b.pull, Transform) : undefined;
  if (pulled) {
    const stand = standTile(pf, floor, { x: Math.floor(pulled.x), y: Math.floor(pulled.y) }, tileOfUnits(tileToUnits(t.x), tileToUnits(t.y)));
    if (stand) plan.push(stand.x, stand.y, b.pull);
  }
  b.pull = 0;
  plan.push(centre.x, centre.y, 0);
  const containers: { id: EntityId; tile: Tile }[] = [];
  for (const k of world.query(Container as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    const kt = world.get(k, Transform)!;
    if (kt.floor !== floor || !world.get(k, Container)!.hidesPerson) continue;
    containers.push({ id: k, tile: { x: Math.floor(kt.x), y: Math.floor(kt.y) } });
  }
  const besideContainer = new Set(containers.map((k) => `${k.tile.x},${k.tile.y}`));
  const blocked = (x: number, y: number, dx: number, dy: number) =>
    !pf.tilePassable(floor, x + dx, y + dy) || sightBlocked(occ, floor, tileCentre(x), tileCentre(y), tileCentre(x + dx), tileCentre(y + dy));
  const spots: { x: number; y: number; score: number; d: number }[] = [];
  const r = spec.searchRadius;
  for (let y = centre.y - r; y <= centre.y + r; y++) {
    for (let x = centre.x - r; x <= centre.x + r; x++) {
      if ((x === centre.x && y === centre.y) || !pf.tilePassable(floor, x, y)) continue;
      let walls = 0;
      let hide = false;
      for (const [dx, dy] of SIDES) {
        if (blocked(x, y, dx, dy)) walls++;
        if (besideContainer.has(`${x + dx},${y + dy}`)) hide = true;
      }
      const score = hide ? 2 : walls >= 2 ? 1 : 0;
      if (score > 0) spots.push({ x, y, score, d: sq(x - centre.x) + sq(y - centre.y) });
    }
  }
  spots.sort((p, q) => q.score - p.score || p.d - q.d || p.y - q.y || p.x - q.x);
  for (const s of spots) {
    if (plan.length >= (spec.search.points + (pulled ? 1 : 0)) * 3) break;
    plan.push(s.x, s.y, 0);
  }
  b.plan = plan;
}

// Opens a container: a player hidden in it is caught on the spot.
export function checkContainer(c: Ctx, e: EntityId, b: Brain, container: EntityId): boolean {
  const { world } = c;
  const hidden = world.componentType("hidden") as ComponentType<{ container: number }> | undefined;
  if (!hidden) return false;
  for (const p of world.query(hidden as ComponentType<unknown>)) {
    if (world.get(p, hidden)!.container !== container) continue;
    const pt = world.get(p, Transform);
    if (pt) {
      b.px = tileToUnits(pt.x);
      b.py = tileToUnits(pt.y);
    }
    b.target = p;
    c.bus.emit(NPC_EVENTS.caught, { npc: e, target: p, tick: c.tick } satisfies CaughtEvent);
    enter(c, e, b, "detain");
    return true;
  }
  return false;
}
