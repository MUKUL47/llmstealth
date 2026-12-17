import { UNITS_PER_TILE, tileToUnits, type EntityId, type Units, type World } from "@llmstealth/core";
import { Transform } from "./index.js";
import { Solid, solidCells, solidEdges, type Blocks } from "./solid.js";
import { circleHitsSeg, lineMeetsSeg, segTiles, segmentPieces, type Seg, type SegmentInput } from "./segments.js";

// Structural shape of the schema package's MapData: this package does not depend on schema.
export interface OccupancyMap {
  size: { w: number; h: number };
  floors: ReadonlyArray<{
    id: number;
    blocks: ReadonlyArray<{ x: number; y: number; w: number; h: number }>;
    edges?: ReadonlyArray<{ x: number; y: number; len: number; axis: "h" | "v"; blocks?: Blocks }>;
    // Sixteenths of a tile, arcs already expanded (parseMap does it).
    segments?: ReadonlyArray<SegmentInput & { blocks?: Blocks }>;
  }>;
}

// A map segment piece in units. `source` is the index in the floor's `segments`, shared by the pieces of one long wall.
export interface SegSolid extends Seg {
  source: number;
  blocks: Blocks;
}

export type BlockKind = "move" | "sight";
export type EdgeAxis = "h" | "v";

// A circle solid's live centre and radius in units, for movers to collide with as a circle rather than its tiles.
export interface DiscSolid {
  id: EntityId;
  floor: number;
  x: Units;
  y: Units;
  r: Units;
  blocks: Blocks;
}

const KIND_BITS: Record<Blocks, number> = { move: 1, sight: 2, both: 3 };

interface Tracked {
  floor: number;
  blocks: Blocks;
  cells: number[];
  // Edge cell indexes, see edgeIndex.
  edges: number[];
  key: string;
}

// Derived data: blocks come from the (immutable) map and solids from hashed components, so the grid is never part of
// the state hash and can always be rebuilt. `sync` is the incremental path, `rebuild` the reference it is tested against.
// Out-of-map tiles and edges and unknown floors read as blocked, so a mover can never walk off the edge.
// Edges live in one array per floor: h unit edges (w x (h+1)) first, then v unit edges ((w+1) x h).
export class Occupancy {
  private readonly w: number;
  private readonly h: number;
  private readonly hCount: number;
  private readonly blocks = new Map<number, Uint8Array>();
  // Static edge walls from the map, as KIND_BITS.
  private readonly edgeWalls = new Map<number, Uint8Array>();
  private readonly cells = new Map<number, Map<number, EntityId[]>>();
  private readonly edgeCells = new Map<number, Map<number, EntityId[]>>();
  private readonly tracked = new Map<EntityId, Tracked>();
  private readonly discs = new Map<EntityId, DiscSolid>();
  private readonly segs = new Map<number, SegSolid[]>();
  // Tile index -> indexes into segs of the pieces whose centre line meets the tile.
  private readonly segCells = new Map<number, Map<number, number[]>>();

  constructor(map: OccupancyMap) {
    this.w = map.size.w;
    this.h = map.size.h;
    this.hCount = this.w * (this.h + 1);
    for (const f of [...map.floors].sort((a, b) => a.id - b.id)) {
      const grid = new Uint8Array(this.w * this.h);
      for (const r of f.blocks) {
        for (let y = Math.max(0, r.y); y < Math.min(this.h, r.y + r.h); y++) {
          for (let x = Math.max(0, r.x); x < Math.min(this.w, r.x + r.w); x++) grid[y * this.w + x] = 1;
        }
      }
      const edges = new Uint8Array(this.hCount + (this.w + 1) * this.h);
      for (const e of f.edges ?? []) {
        const bits = KIND_BITS[e.blocks ?? "both"];
        for (let i = 0; i < e.len; i++) {
          const idx = e.axis === "h" ? this.edgeIndex("h", e.x + i, e.y) : this.edgeIndex("v", e.x, e.y + i);
          if (idx >= 0) edges[idx] = edges[idx]! | bits;
        }
      }
      const segs: SegSolid[] = [];
      const segCells = new Map<number, number[]>();
      (f.segments ?? []).forEach((src, source) => {
        for (const p of segmentPieces(src)) {
          for (const [tx, ty] of segTiles(p)) {
            if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
            const k = ty * this.w + tx;
            const list = segCells.get(k) ?? [];
            list.push(segs.length);
            segCells.set(k, list);
          }
          segs.push({ ...p, source, blocks: src.blocks ?? "both" });
        }
      });
      this.segs.set(f.id, segs);
      this.segCells.set(f.id, segCells);
      this.blocks.set(f.id, grid);
      this.edgeWalls.set(f.id, edges);
      this.cells.set(f.id, new Map());
      this.edgeCells.set(f.id, new Map());
    }
  }

  isBlock(floor: number, tx: number, ty: number): boolean {
    const g = this.blocks.get(floor);
    if (!g || tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return true;
    return g[ty * this.w + tx] === 1;
  }

  // An "h" unit edge lies on grid line y from x to x+1, a "v" one on grid line x from y to y+1.
  edgeBlocked(floor: number, axis: EdgeAxis, x: number, y: number, kind: BlockKind = "move"): boolean {
    const g = this.edgeWalls.get(floor);
    const idx = this.edgeIndex(axis, x, y);
    if (!g || idx < 0) return true;
    return (g[idx]! & KIND_BITS[kind]) !== 0 || this.edgeBlockersAt(floor, axis, x, y, kind).length > 0;
  }

  // Static edge walls from the map only, no solids. Unlike edgeBlocked, an edge outside the map is false: it lies inside
  // out-of-map blocks anyway, and a box for it could poke into the map past a corner.
  isEdgeWall(floor: number, axis: EdgeAxis, x: number, y: number, kind: BlockKind = "move"): boolean {
    const g = this.edgeWalls.get(floor);
    const idx = this.edgeIndex(axis, x, y);
    return !!g && idx >= 0 && (g[idx]! & KIND_BITS[kind]) !== 0;
  }

  // Edge solids (doors) on the unit edge, ascending id. Edge walls from the map are not entities; ask edgeBlocked.
  edgeBlockersAt(floor: number, axis: EdgeAxis, x: number, y: number, kind: BlockKind = "move"): EntityId[] {
    const list = this.edgeCells.get(floor)?.get(this.edgeIndex(axis, x, y));
    return list ? list.filter((e) => this.blocksKind(this.tracked.get(e)!.blocks, kind)) : [];
  }

  // Whether a mover on tile (tx, ty) may step to the 8-neighbour (tx+dx, ty+dy). A diagonal needs both L-shaped
  // two-step paths open, so nothing cuts a wall corner or squeezes between two blocks that touch at a corner.
  canStep(floor: number, tx: number, ty: number, dx: number, dy: number, kind: BlockKind = "move"): boolean {
    if (dx < -1 || dx > 1 || dy < -1 || dy > 1 || (dx === 0 && dy === 0)) return false;
    if (dx === 0 || dy === 0) return this.orthStep(floor, tx, ty, dx, dy, kind);
    return (
      !this.centresCut(floor, tx, ty, dx, dy, kind) &&
      this.orthStep(floor, tx, ty, dx, 0, kind) &&
      this.orthStep(floor, tx + dx, ty, 0, dy, kind) &&
      this.orthStep(floor, tx, ty, 0, dy, kind) &&
      this.orthStep(floor, tx, ty + dy, dx, 0, kind)
    );
  }

  // Solid entities on the tile, ascending id. Blocks are not entities; ask isBlock.
  blockersAt(floor: number, tx: number, ty: number, kind: BlockKind = "move"): EntityId[] {
    const list = this.cells.get(floor)?.get(ty * this.w + tx);
    return list ? list.filter((e) => this.blocksKind(this.tracked.get(e)!.blocks, kind)) : [];
  }

  isDisc(e: EntityId): boolean {
    return this.discs.has(e);
  }

  // Active circle solids on the floor whose circle meets the closed rect, ascending id.
  discsIn(floor: number, x0: Units, y0: Units, x1: Units, y1: Units, kind: BlockKind = "move"): DiscSolid[] {
    const out: DiscSolid[] = [];
    for (const d of this.discs.values()) {
      if (d.floor === floor && this.blocksKind(d.blocks, kind) && d.x + d.r >= x0 && d.x - d.r <= x1 && d.y + d.r >= y0 && d.y - d.r <= y1) out.push(d);
    }
    return out.sort((a, b) => a.id - b.id);
  }

  // Movers step one by one inside a tick; each later one must see where an earlier one ended, not where sync last saw it.
  moveDisc(e: EntityId, x: Units, y: Units): void {
    const d = this.discs.get(e);
    if (d) {
      d.x = x;
      d.y = y;
    }
  }

  // Angled wall pieces of the floor, in map order.
  segmentsOf(floor: number): readonly SegSolid[] {
    return this.segs.get(floor) ?? [];
  }

  // Pieces whose capsule may touch the closed rect, in map order.
  segmentsIn(floor: number, x0: Units, y0: Units, x1: Units, y1: Units, kind: BlockKind = "move"): SegSolid[] {
    const out: SegSolid[] = [];
    for (const s of this.segs.get(floor) ?? []) {
      if (!this.blocksKind(s.blocks, kind)) continue;
      if (Math.max(s.ax, s.bx) + s.half < x0 || Math.min(s.ax, s.bx) - s.half > x1) continue;
      if (Math.max(s.ay, s.by) + s.half < y0 || Math.min(s.ay, s.by) - s.half > y1) continue;
      out.push(s);
    }
    return out;
  }

  // Pieces whose centre line meets the tile, in map order.
  segmentsAt(floor: number, tx: number, ty: number, kind: BlockKind = "move"): SegSolid[] {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return [];
    const all = this.segs.get(floor);
    const idx = this.segCells.get(floor)?.get(ty * this.w + tx);
    return all && idx ? idx.map((i) => all[i]!).filter((s) => this.blocksKind(s.blocks, kind)) : [];
  }

  // A tile an angled wall cuts through: walkable in part. Pathfinding treats it with care (see canStep, discFits).
  isPartlyBlocked(floor: number, tx: number, ty: number, kind: BlockKind = "move"): boolean {
    return this.segmentsAt(floor, tx, ty, kind).length > 0;
  }

  // Whether a disc of radius r centred at (x, y) clears every angled wall. Grid walls and solids are not checked.
  discFits(floor: number, x: Units, y: Units, r: Units, kind: BlockKind = "move"): boolean {
    for (const s of this.segmentsIn(floor, x - r, y - r, x + r, y + r, kind)) if (circleHitsSeg(x, y, r, s)) return false;
    return true;
  }

  // Whether the straight line meets an angled wall of the kind. Ends count, so a closed chain stays closed.
  segmentBlocks(floor: number, x0: Units, y0: Units, x1: Units, y1: Units, kind: BlockKind = "move"): boolean {
    const list = this.segs.get(floor);
    if (!list || list.length === 0) return false;
    for (const s of this.segmentsIn(floor, Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), kind)) if (lineMeetsSeg(x0, y0, x1, y1, s)) return true;
    return false;
  }

  // Every piece the line crosses, a joint of two pieces counted once, in map order. For costs like sound damping.
  segmentsCrossed(floor: number, x0: Units, y0: Units, x1: Units, y1: Units): SegSolid[] {
    const list = this.segs.get(floor);
    if (!list || list.length === 0) return [];
    const out: SegSolid[] = [];
    for (const s of list) {
      if (Math.max(s.ax, s.bx) < Math.min(x0, x1) || Math.min(s.ax, s.bx) > Math.max(x0, x1)) continue;
      if (Math.max(s.ay, s.by) < Math.min(y0, y1) || Math.min(s.ay, s.by) > Math.max(y0, y1)) continue;
      if (lineMeetsSeg(x0, y0, x1, y1, s, true)) out.push(s);
    }
    return out;
  }

  isBlocked(floor: number, tx: number, ty: number, kind: BlockKind = "move"): boolean {
    return this.isBlock(floor, tx, ty) || this.blockersAt(floor, tx, ty, kind).length > 0;
  }

  // Applies only what changed since the last call and returns how many solids were touched. A scan over the solid
  // query beats event wiring here: moves, door toggles, removals and destroys all arrive through components, and
  // nothing can forget to emit.
  sync(world: World): number {
    let changed = 0;
    const seen = new Set<EntityId>();
    for (const e of world.query(Solid, Transform)) {
      seen.add(e);
      const s = world.get(e, Solid)!;
      const t = world.get(e, Transform)!;
      const next = s.active ? this.footprint(t.floor, t.x, t.y, t.rot, s) : undefined;
      // Disc positions are refreshed every sync but not counted: a step inside the same tiles changes no cell.
      if (next && s.shape === "circle") this.discs.set(e, { id: e, floor: t.floor, x: tileToUnits(t.x), y: tileToUnits(t.y), r: s.radius, blocks: s.blocks });
      else this.discs.delete(e);
      const key = next ? `${t.floor}:${s.blocks}:${next.cells.join(",")}|${next.edges.join(",")}` : "";
      const old = this.tracked.get(e);
      if ((old?.key ?? "") === key) continue;
      if (old) this.untrack(e, old);
      if (next) this.track(e, { floor: t.floor, blocks: s.blocks, cells: next.cells, edges: next.edges, key });
      changed++;
    }
    for (const e of [...this.tracked.keys()].sort((a, b) => a - b)) {
      if (seen.has(e)) continue;
      this.untrack(e, this.tracked.get(e)!);
      changed++;
    }
    for (const e of [...this.discs.keys()]) if (!seen.has(e)) this.discs.delete(e);
    return changed;
  }

  rebuild(world: World): void {
    for (const m of this.cells.values()) m.clear();
    for (const m of this.edgeCells.values()) m.clear();
    this.tracked.clear();
    this.discs.clear();
    this.sync(world);
  }

  // Canonical text of the whole grid, for comparing an incremental grid with a rebuilt one.
  snapshot(): string {
    const lines: string[] = [];
    for (const f of [...this.cells.keys()].sort((a, b) => a - b)) {
      lines.push(`floor ${f} blocks ${this.blocks.get(f)!.join("")}`);
      lines.push(`floor ${f} edges ${this.edgeWalls.get(f)!.join("")}`);
      const segs = this.segs.get(f)!;
      if (segs.length > 0) lines.push(`floor ${f} segs ${segs.map((s) => `${s.ax},${s.ay},${s.bx},${s.by},${s.half}${s.blocks[0]}`).join(" ")}`);
      for (const [tag, m] of [["", this.cells.get(f)!], ["e", this.edgeCells.get(f)!]] as const) {
        for (const c of [...m.keys()].sort((a, b) => a - b)) {
          lines.push(`  ${tag}${c}: ${m.get(c)!.map((e) => `${e}${this.tracked.get(e)!.blocks[0]}`).join(",")}`);
        }
      }
      for (const d of [...this.discs.values()].filter((d) => d.floor === f).sort((a, b) => a.id - b.id)) lines.push(`  d${d.id}: ${d.x},${d.y},${d.r}${d.blocks[0]}`);
    }
    return lines.join("\n");
  }

  private blocksKind(b: Blocks, kind: BlockKind): boolean {
    return b === "both" || b === kind;
  }

  private edgeIndex(axis: EdgeAxis, x: number, y: number): number {
    if (axis === "h") return x >= 0 && y >= 0 && x < this.w && y <= this.h ? y * this.w + x : -1;
    return x >= 0 && y >= 0 && x <= this.w && y < this.h ? this.hCount + y * (this.w + 1) + x : -1;
  }

  // Angled walls between two tile centres. A rough rule for grid paths; movers still collide with the true capsule.
  private centresCut(floor: number, tx: number, ty: number, dx: number, dy: number, kind: BlockKind): boolean {
    const h = UNITS_PER_TILE / 2;
    const x = tx * UNITS_PER_TILE + h;
    const y = ty * UNITS_PER_TILE + h;
    return this.segmentBlocks(floor, x, y, x + dx * UNITS_PER_TILE, y + dy * UNITS_PER_TILE, kind);
  }

  private orthStep(floor: number, tx: number, ty: number, dx: number, dy: number, kind: BlockKind): boolean {
    if (this.isBlocked(floor, tx + dx, ty + dy, kind)) return false;
    if (this.centresCut(floor, tx, ty, dx, dy, kind)) return false;
    // The edge crossed: right/left is the v line at the larger x, down/up the h line at the larger y.
    return dx !== 0
      ? !this.edgeBlocked(floor, "v", tx + Math.max(dx, 0), ty, kind)
      : !this.edgeBlocked(floor, "h", tx, ty + Math.max(dy, 0), kind);
  }

  private footprint(floor: number, x: number, y: number, rot: number, s: Solid): { cells: number[]; edges: number[] } | undefined {
    if (!this.cells.has(floor)) return undefined;
    const cells: number[] = [];
    for (const [tx, ty] of solidCells({ x, y, rot }, s)) if (tx >= 0 && ty >= 0 && tx < this.w && ty < this.h) cells.push(ty * this.w + tx);
    const edges: number[] = [];
    for (const [axis, ex, ey] of solidEdges({ x, y, rot }, s)) {
      const idx = this.edgeIndex(axis, ex, ey);
      if (idx >= 0) edges.push(idx);
    }
    return { cells: cells.sort(byId2), edges: edges.sort(byId2) };
  }

  private track(e: EntityId, t: Tracked): void {
    this.tracked.set(e, t);
    add(this.cells.get(t.floor)!, t.cells, e);
    add(this.edgeCells.get(t.floor)!, t.edges, e);
  }

  private untrack(e: EntityId, t: Tracked): void {
    this.tracked.delete(e);
    drop(this.cells.get(t.floor)!, t.cells, e);
    drop(this.edgeCells.get(t.floor)!, t.edges, e);
  }
}

const byId2 = (a: number, b: number): number => a - b;

function add(m: Map<number, EntityId[]>, keys: readonly number[], e: EntityId): void {
  for (const c of keys) {
    const list = m.get(c) ?? [];
    list.push(e);
    list.sort(byId2);
    m.set(c, list);
  }
}

function drop(m: Map<number, EntityId[]>, keys: readonly number[], e: EntityId): void {
  for (const c of keys) {
    const list = m.get(c)!.filter((x) => x !== e);
    if (list.length > 0) m.set(c, list);
    else m.delete(c);
  }
}

const bound = new WeakMap<World, Occupancy>();

// The grid is a per-world resource kept outside World so core stays unaware of gameplay data. The host that spawns the
// map calls this once after spawnMap; the base.occupancy-sync system then keeps it current.
export function bindOccupancy(world: World, map: OccupancyMap): Occupancy {
  const occ = new Occupancy(map);
  occ.rebuild(world);
  bound.set(world, occ);
  return occ;
}

export function occupancyOf(world: World): Occupancy | undefined {
  return bound.get(world);
}
