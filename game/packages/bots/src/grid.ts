import { UNITS_PER_TILE, floorDiv, isqrt, tileToUnits, truncDiv, type EntityId, type World } from "@llmstealth/core";
import { Inventory, Light, Lockable, Transform, occupancyOf, type Occupancy } from "@llmstealth/gameplay-base";

export const HALF = UNITS_PER_TILE / 2;
export const centreUnits = (t: number): number => t * UNITS_PER_TILE + HALF;

export interface StepInfo {
  ok: boolean;
  // Closed doors on the crossed edge; the bot must open them before it steps.
  doors: EntityId[];
}

// What the player can read off the screen: walls, props, doors and their locks, lamps. Guards are not here; the bot
// sees them only through its own line of sight.
export class Grid {
  readonly occ: Occupancy;
  private light: Int32Array;
  private lightStamp = "";

  constructor(
    readonly world: World,
    readonly w: number,
    readonly h: number,
    readonly floor: number,
  ) {
    const occ = occupancyOf(world);
    if (!occ) throw new Error("bots: the world has no occupancy grid bound");
    this.occ = occ;
    this.light = new Int32Array(w * h);
    this.refreshLight();
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  // Characters are circle solids and also sit in the tile cells; a guard standing in a corridor is no wall to plan around.
  free(x: number, y: number): boolean {
    if (!this.inside(x, y) || this.occ.isBlock(this.floor, x, y)) return false;
    for (const e of this.occ.blockersAt(this.floor, x, y, "move")) if (!this.occ.isDisc(e)) return false;
    return true;
  }

  // `keys` the actor holds; `ignoreLocks` plans as if every lock were open, to find which key a route needs. A diagonal
  // needs both L-shaped routes open and no door on them, so the bot never cuts a wall corner or a door frame.
  step(x: number, y: number, dx: number, dy: number, keys: readonly string[], ignoreLocks: boolean): StepInfo {
    if (dx === 0 || dy === 0) return this.orth(x, y, dx, dy, keys, ignoreLocks);
    const clear = (a: StepInfo) => a.ok && a.doors.length === 0;
    const ok =
      clear(this.orth(x, y, dx, 0, keys, ignoreLocks)) &&
      clear(this.orth(x + dx, y, 0, dy, keys, ignoreLocks)) &&
      clear(this.orth(x, y, 0, dy, keys, ignoreLocks)) &&
      clear(this.orth(x, y + dy, dx, 0, keys, ignoreLocks));
    return { ok, doors: [] };
  }

  private orth(x: number, y: number, dx: number, dy: number, keys: readonly string[], ignoreLocks: boolean): StepInfo {
    const no: StepInfo = { ok: false, doors: [] };
    if (!this.free(x + dx, y + dy)) return no;
    const axis = dx !== 0 ? "v" : "h";
    const ex = dx !== 0 ? x + Math.max(dx, 0) : x;
    const ey = dx !== 0 ? y : y + Math.max(dy, 0);
    if (this.occ.isEdgeWall(this.floor, axis, ex, ey, "move")) return no;
    const blockers = this.occ.edgeBlockersAt(this.floor, axis, ex, ey, "move");
    for (const b of blockers) {
      const lock = this.world.get(b, Lockable);
      if (!lock) return no;
      if (lock.locked && !ignoreLocks && !keys.includes(lock.key)) return no;
    }
    return { ok: true, doors: blockers };
  }

  // Sight across tiles: blocked by blocks, tall props, sight edges and closed doors. Sampled every quarter tile, each
  // tile change checked as a one-tile step, so a line never slips through a wall corner.
  clearLine(x0: number, y0: number, x1: number, y1: number): boolean {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d = isqrt(dx * dx + dy * dy);
    const n = Math.max(1, truncDiv(d, 64));
    let tx = floorDiv(x0, UNITS_PER_TILE);
    let ty = floorDiv(y0, UNITS_PER_TILE);
    for (let i = 1; i <= n; i++) {
      const nx = floorDiv(x0 + truncDiv(dx * i, n), UNITS_PER_TILE);
      const ny = floorDiv(y0 + truncDiv(dy * i, n), UNITS_PER_TILE);
      if (nx === tx && ny === ty) continue;
      const sx = Math.sign(nx - tx);
      const sy = Math.sign(ny - ty);
      if (Math.abs(nx - tx) > 1 || Math.abs(ny - ty) > 1) return false;
      if (!this.occ.canStep(this.floor, tx, ty, sx, sy, "sight")) {
        // The end tile may hold the target's own solid (a guard on a chair tile); only walls in between count.
        if (!(nx === floorDiv(x1, UNITS_PER_TILE) && ny === floorDiv(y1, UNITS_PER_TILE) && !this.occ.isBlock(this.floor, nx, ny))) return false;
      }
      tx = nx;
      ty = ny;
    }
    return true;
  }

  // A player's estimate of how lit a tile looks, permille: the brightest lamp reaching it, fading to its radius.
  lightAt(x: number, y: number): number {
    return this.inside(x, y) ? this.light[y * this.w + x]! : 0;
  }

  refreshLight(): void {
    const lamps: Array<[number, number, number, number]> = [];
    let stamp = "";
    for (const e of this.world.query(Light, Transform)) {
      const l = this.world.get(e, Light)!;
      if (!l.on || l.radius <= 0) continue;
      const t = this.world.get(e, Transform)!;
      const lx = centreUnits(Math.floor(t.x));
      const ly = centreUnits(Math.floor(t.y));
      lamps.push([lx, ly, l.radius, l.intensity * 10]);
      stamp += `${e},`;
    }
    if (stamp === this.lightStamp) return;
    this.lightStamp = stamp;
    this.light.fill(0);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        let best = 0;
        for (const [lx, ly, r, i] of lamps) {
          const ddx = centreUnits(x) - lx;
          const ddy = centreUnits(y) - ly;
          const d = isqrt(ddx * ddx + ddy * ddy);
          if (d >= r) continue;
          const v = truncDiv(i * (r - d), r);
          if (v > best) best = v;
        }
        this.light[y * this.w + x] = Math.min(1000, best);
      }
    }
  }

  keysOf(e: EntityId): readonly string[] {
    return this.world.get(e, Inventory)?.keys ?? [];
  }

  itemsOf(e: EntityId): readonly string[] {
    return this.world.get(e, Inventory)?.items ?? [];
  }
}

export function unitsOf(world: World, e: EntityId): { x: number; y: number } | undefined {
  const t = world.get(e, Transform);
  return t ? { x: tileToUnits(t.x), y: tileToUnits(t.y) } : undefined;
}
