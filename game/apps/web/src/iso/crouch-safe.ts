// The crouch-safe part of a cone (3D critic round 2, fix 2): where a crouched player is out of the observer's sight.
// The rule itself is the sim's (senses rayCounts, passed in as `safe`); this only samples it over the cone so the view
// can hatch it. Pure: no Three.js, so tests run it with any rule.

export interface SafeGrid {
  // Tile coords of the grid's corner, and the cell size in tiles.
  x0: number;
  y0: number;
  cell: number;
  w: number;
  h: number;
  // Row-major, 1 = safe, with a one-cell empty border so a clamped bilinear read fades to nothing outside.
  data: Uint8Array;
}

// Even-odd test against a polygon given as flat x, y pairs.
export function pointInPoly(poly: readonly number[], x: number, y: number): boolean {
  let inside = false;
  const n = poly.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i * 2]!;
    const yi = poly[i * 2 + 1]!;
    const xj = poly[j * 2]!;
    const yj = poly[j * 2 + 1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Samples `safe` at cell centres inside the cone polygon. A coarse pass at 2x the cell finds the shadows first, so a
// cone with no low prop in it costs only the coarse samples. Undefined when no cell is safe.
export function safeGrid(poly: readonly number[], safe: (x: number, y: number) => boolean, cell = 0.125): SafeGrid | undefined {
  if (poly.length < 6) return undefined;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < poly.length; i += 2) {
    minX = Math.min(minX, poly[i]!);
    maxX = Math.max(maxX, poly[i]!);
    minY = Math.min(minY, poly[i + 1]!);
    maxY = Math.max(maxY, poly[i + 1]!);
  }
  const x0 = Math.floor(minX / cell) * cell - cell;
  const y0 = Math.floor(minY / cell) * cell - cell;
  const w = Math.ceil((maxX - x0) / cell) + 2;
  const h = Math.ceil((maxY - y0) / cell) + 2;
  const data = new Uint8Array(w * h);
  const cx = (i: number) => x0 + (i + 0.5) * cell;
  const cy = (j: number) => y0 + (j + 0.5) * cell;
  // Coarse cells are 2x2 fine cells; a coarse hit marks its block and the blocks around it for the fine pass.
  const cw = Math.ceil(w / 2);
  const ch = Math.ceil(h / 2);
  const near = new Uint8Array(cw * ch);
  let any = false;
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      const x = x0 + (i + 0.5) * cell * 2;
      const y = y0 + (j + 0.5) * cell * 2;
      if (!pointInPoly(poly, x, y) || !safe(x, y)) continue;
      any = true;
      for (let b = Math.max(0, j - 1); b <= Math.min(ch - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(cw - 1, i + 1); a++) near[b * cw + a] = 1;
    }
  }
  if (!any) return undefined;
  let hits = 0;
  for (let j = 1; j < h - 1; j++) {
    for (let i = 1; i < w - 1; i++) {
      if (!near[(j >> 1) * cw + (i >> 1)]) continue;
      const x = cx(i);
      const y = cy(j);
      if (pointInPoly(poly, x, y) && safe(x, y)) {
        data[j * w + i] = 1;
        hits++;
      }
    }
  }
  return hits ? { x0, y0, cell, w, h, data } : undefined;
}

export function safeAt(g: SafeGrid, x: number, y: number): boolean {
  const i = Math.floor((x - g.x0) / g.cell);
  const j = Math.floor((y - g.y0) / g.cell);
  return i >= 0 && j >= 0 && i < g.w && j < g.h && g.data[j * g.w + i] === 1;
}
