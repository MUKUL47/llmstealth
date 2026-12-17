import { DarkFog } from "./interactive.js";
import { floorWalls, wallChains, type ArtTokens, type EdgeView, type WallChain, type WallSegment } from "@llmstealth/render-api";
import type { EdgeBlocks, FloorData, MapData } from "@llmstealth/schema";
import { buildFloorTexture, type CanvasFactory, type FloorTexture } from "./floor-texture.js";
import { DetectCache, SoundRings } from "./detect-draw.js";
import { Lightmap } from "./lightmap.js";
import { ContactShadows, FlipClock, MotionCache, placeLabels, type LabelSpot } from "./polish.js";
import { FxState } from "./juice.js";
import type { EntityView } from "@llmstealth/render-api";

export type Rect = readonly [x: number, y: number, w: number, h: number];

export interface EdgeBand {
  rect: Rect;
  blocks: EdgeBlocks;
  axis: "h" | "v";
}

// One tinted floor area: a zone rect, or a room rect on maps without zones.
export interface FloorArea {
  rect: Rect;
  kind: string;
  tint: string;
  // Preset name in tokens.floors; absent draws the tint only.
  texture?: string;
}

// Map geometry in tile units, built once per map and floor; the map never changes while it is drawn.
export interface FloorGeometry {
  floor: Readonly<FloorData>;
  size: { w: number; h: number };
  areas: FloorArea[];
  // Block runs clipped to the map: filled whole.
  blocks: Rect[];
  // Rim bands on block faces that touch floor, merged into runs.
  rims: Rect[];
  edgeBands: EdgeBand[];
  // Angled walls as joined polylines, drawn with the edge-wall band look.
  walls: WallChain[];
  voids: FloorVoid;
}

// Floor an angled wall cuts off from every room (the corners outside a hexagon or a trapezoid): painted as solid mass.
// Runs of small cells, plus a strip on the void side of each wall so the cell staircase never peeks past the band, cut
// to `clip` (tiles holding void) so a strip never paints over the room on the far side of a corner.
export interface FloorVoid {
  runs: Rect[];
  strips: number[][];
  clip: Rect[];
}

// Cells per tile for the void flood: fine enough that the staircase hides under a 1/8-tile wall band.
const VOID_SUB = 16;

function distToSeg(px: number, py: number, w: WallSegment): number {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - w.x1) * dx + (py - w.y1) * dy) / l2)) : 0;
  return Math.hypot(px - (w.x1 + t * dx), py - (w.y1 + t * dy));
}

// Floor is whatever a cell can reach, without crossing a wall, from a tile no angled wall touches inside a floor area;
// the rest of the cut tiles is void. Floors without angled walls get no void, so old maps draw exactly as before.
export function floorVoid(floor: Readonly<FloorData>, size: { w: number; h: number }, isBlock: (x: number, y: number) => boolean, areas: readonly FloorArea[]): FloorVoid {
  const walls = floorWalls(floor);
  const none: FloorVoid = { runs: [], strips: [], clip: [] };
  if (!walls.length) return none;
  const N = VOID_SUB;
  const { w: W, h: H } = size;
  const CW = W * N;
  const CH = H * N;
  const wall = new Uint8Array(CW * CH);
  const cutTile = new Uint8Array(W * H);
  const reach = 0.75 / N;
  for (const s of walls) {
    const r = s.width / 2 + reach;
    const cx0 = Math.max(0, Math.floor((Math.min(s.x1, s.x2) - r) * N));
    const cx1 = Math.min(CW - 1, Math.floor((Math.max(s.x1, s.x2) + r) * N));
    const cy0 = Math.max(0, Math.floor((Math.min(s.y1, s.y2) - r) * N));
    const cy1 = Math.min(CH - 1, Math.floor((Math.max(s.y1, s.y2) + r) * N));
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        if (distToSeg((cx + 0.5) / N, (cy + 0.5) / N, s) > r) continue;
        wall[cy * CW + cx] = 1;
        cutTile[Math.floor(cy / N) * W + Math.floor(cx / N)] = 1;
      }
    }
  }
  const inArea = new Uint8Array(W * H);
  for (const a of areas) {
    const [ax, ay, aw, ah] = a.rect;
    for (let y = Math.max(0, ay); y < Math.min(H, ay + ah); y++) for (let x = Math.max(0, ax); x < Math.min(W, ax + aw); x++) inArea[y * W + x] = 1;
  }
  const walled = new Set<string>();
  for (const e of floor.edges ?? []) for (let i = 0; i < e.len; i++) walled.add(e.axis === "h" ? `h${e.x + i},${e.y}` : `v${e.x},${e.y + i}`);
  const open = (cx: number, cy: number) => cx >= 0 && cy >= 0 && cx < CW && cy < CH && !wall[cy * CW + cx] && !isBlock(Math.floor(cx / N), Math.floor(cy / N));
  // Neighbour cells in different tiles across a grid wall do not touch.
  const crossesWall = (cx: number, cy: number, nx: number, ny: number) =>
    nx !== cx
      ? Math.floor(nx / N) !== Math.floor(cx / N) && walled.has(`v${Math.max(cx, nx) / N},${Math.floor(cy / N)}`)
      : Math.floor(ny / N) !== Math.floor(cy / N) && walled.has(`h${Math.floor(cx / N)},${Math.max(cy, ny) / N}`);
  const floorCell = new Uint8Array(CW * CH);
  const stack: number[] = [];
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      if (cutTile[ty * W + tx] || !inArea[ty * W + tx] || isBlock(tx, ty)) continue;
      const c = (ty * N) * CW + tx * N;
      if (!floorCell[c]) {
        floorCell[c] = 1;
        stack.push(c);
      }
    }
  }
  while (stack.length) {
    const c = stack.pop()!;
    const cx = c % CW;
    const cy = (c - cx) / CW;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!open(nx, ny) || floorCell[ny * CW + nx]) continue;
      if (crossesWall(cx, cy, nx, ny)) continue;
      floorCell[ny * CW + nx] = 1;
      stack.push(ny * CW + nx);
    }
  }
  const isVoid = (cx: number, cy: number) => {
    const tx = Math.floor(cx / N);
    const ty = Math.floor(cy / N);
    return cutTile[ty * W + tx] === 1 && inArea[ty * W + tx] === 1 && !isBlock(tx, ty) && !floorCell[cy * CW + cx];
  };
  const runs: Rect[] = [];
  const voidTile = new Uint8Array(W * H);
  for (let cy = 0; cy < CH; cy++) {
    let start = -1;
    for (let cx = 0; cx <= CW; cx++) {
      const v = cx < CW && isVoid(cx, cy) && !wall[cy * CW + cx];
      if (v) voidTile[Math.floor(cy / N) * W + Math.floor(cx / N)] = 1;
      if (v && start < 0) start = cx;
      if (!v && start >= 0) {
        runs.push([start / N, cy / N, (cx - start) / N, 1 / N]);
        start = -1;
      }
    }
  }
  if (!runs.length) return none;
  // A tile whose only void is under a wall's band (a sliver past a bend) still needs its strip.
  for (let cy = 0; cy < CH; cy++) {
    for (let cx = 0; cx < CW; cx++) {
      if (!wall[cy * CW + cx] || voidTile[Math.floor(cy / N) * W + Math.floor(cx / N)] || !isVoid(cx, cy)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= CW || ny >= CH || wall[ny * CW + nx] || !isVoid(nx, ny) || crossesWall(cx, cy, nx, ny)) continue;
        voidTile[Math.floor(cy / N) * W + Math.floor(cx / N)] = 1;
        break;
      }
    }
  }
  const strips: number[][] = [];
  const deep = 2.5 / N;
  // The void-side normal of the previous wall, to close the wedge where two pieces of a chain bend away from the void.
  let prev: { x: number; y: number; nx: number; ny: number; k: number } | undefined;
  for (const s of walls) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len = Math.hypot(dx, dy);
    let next: typeof prev;
    if (len === 0) continue;
    for (const side of [1, -1]) {
      const nx = (-dy / len) * side;
      const ny = (dx / len) * side;
      const off = s.width / 2 + 1.5 / N;
      // Void side: no sample along it is floor, and one at least is void or block (a corner may put a sample in either).
      let massy = false;
      let floorSide = false;
      for (const t of [0.25, 0.5, 0.75]) {
        const mx = Math.floor((s.x1 + dx * t + nx * off) * N);
        const my = Math.floor((s.y1 + dy * t + ny * off) * N);
        if (mx < 0 || my < 0 || mx >= CW || my >= CH) continue;
        if (floorCell[my * CW + mx]) floorSide = true;
        else if (isVoid(mx, my) || isBlock(Math.floor(mx / N), Math.floor(my / N))) massy = true;
      }
      if (floorSide || !massy) continue;
      const k = s.width / 2 + deep;
      strips.push([s.x1, s.y1, s.x2, s.y2, s.x2 + nx * k, s.y2 + ny * k, s.x1 + nx * k, s.y1 + ny * k]);
      if (prev && prev.x === s.x1 && prev.y === s.y1) strips.push([s.x1, s.y1, s.x1 + prev.nx * prev.k, s.y1 + prev.ny * prev.k, s.x1 + nx * k, s.y1 + ny * k]);
      next = { x: s.x2, y: s.y2, nx, ny, k };
    }
    prev = next;
  }
  const clip: Rect[] = [];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) if (voidTile[ty * W + tx]) clip.push([tx, ty, 1, 1]);
  return { runs, strips, clip };
}

export function floorOf(map: Readonly<MapData>, id: number | undefined): Readonly<FloorData> | undefined {
  return id === undefined ? map.floors[0] : map.floors.find((f) => f.id === id);
}

// Collision size: the grid line +- half, ends extended so corners and door jambs close.
export function edgeRect(e: Readonly<EdgeView>, half: number, ext: number): Rect {
  return e.axis === "h" ? [e.x - ext, e.y - half, e.len + 2 * ext, 2 * half] : [e.x - half, e.y - ext, 2 * half, e.len + 2 * ext];
}

// Doors and partitions collide as the same unit edge boxes as walls, so they share the wall's end extension.
export function edgeSolidRect(e: Readonly<EdgeView>, tokens: ArtTokens): Rect {
  return edgeRect(e, tokens.scale.wall.thickness / 2, tokens.scale.wall.endExtend);
}

function floorAreas(floor: Readonly<FloorData>, tokens: ArtTokens): FloorArea[] {
  const C = tokens.colors;
  const area = (r: { x: number; y: number; w: number; h: number }, kind: string): FloorArea => {
    const preset = tokens.floors.byRoom[kind];
    return {
      rect: [r.x, r.y, r.w, r.h],
      kind,
      tint: C[`room.${kind}`] ?? C.floor ?? "#ff00ff",
      ...(preset && tokens.floors[preset] ? { texture: preset } : {}),
    };
  };
  // Zones carry the room kind; maps without zones fall back to room ids, which name kinds on older maps.
  if (floor.zones?.length) return floor.zones.flatMap((z) => z.rects.map((r) => area(r, z.kind ?? z.id)));
  return floor.rooms.map((r) => area(r.rect, r.id));
}

export function buildFloorGeometry(map: Readonly<MapData>, floor: Readonly<FloorData>, tokens: ArtTokens): FloorGeometry {
  const { w: W, h: H } = map.size;
  const grid = new Uint8Array(W * H);
  const blocks: Rect[] = [];
  for (const b of floor.blocks) {
    const x0 = Math.max(0, b.x);
    const y0 = Math.max(0, b.y);
    const x1 = Math.min(W, b.x + b.w);
    const y1 = Math.min(H, b.y + b.h);
    if (x1 <= x0 || y1 <= y0) continue;
    blocks.push([x0, y0, x1 - x0, y1 - y0]);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) grid[y * W + x] = 1;
  }
  // Outside the map counts as wall, as in Occupancy, so outer blocks get no rim on their outer face.
  const isBlock = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || grid[y * W + x] === 1;
  const areas = floorAreas(floor, tokens);
  const voids = floorVoid(floor, { w: W, h: H }, isBlock, areas);
  const voidAt = new Set(voids.clip.map(([x, y]) => y * W + x));
  // A block face next to void is not a room edge, so it gets no rim.
  const solidAt = (x: number, y: number) => isBlock(x, y) || voidAt.has(y * W + x);

  // A rim on every block face that touches floor, merged into runs so no seam shows between tiles. At least a wall's
  // thickness: the block itself is dark mass, so the rim is the bright wall band that outlines it.
  const T = Math.max(tokens.structure.block.rimWidth, tokens.scale.wall.thickness);
  const rims: Rect[] = [];
  // Critic A10 (round 3): a face with an edge wall on its grid line is outlined by that wall; a rim there showed as a
  // light bar in the mass just past the wall band.
  const walledFace = new Set<string>();
  for (const e of floor.edges ?? []) for (let i = 0; i < e.len; i++) walledFace.add(e.axis === "h" ? `h${e.x + i},${e.y}` : `v${e.x},${e.y + i}`);
  const faceKey = (x: number, y: number, nx: number, ny: number) => (nx === 0 ? `h${x},${ny < 0 ? y : y + 1}` : `v${nx < 0 ? x : x + 1},${y}`);
  for (const [nx, ny] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
    const ax = nx === 0 ? 1 : 0;
    const ay = nx === 0 ? 0 : 1;
    const open = (x: number, y: number) => isBlock(x, y) && !solidAt(x + nx, y + ny) && !walledFace.has(faceKey(x, y, nx, ny));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!open(x, y) || open(x - ax, y - ay)) continue;
        let len = 1;
        while (open(x + len * ax, y + len * ay)) len++;
        // Fill the notch where the floor wraps around a block corner.
        const a0 = isBlock(x - ax, y - ay) ? T : 0;
        const a1 = isBlock(x + len * ax, y + len * ay) ? T : 0;
        const along = len + a0 + a1;
        const sx = x - ax * a0;
        const sy = y - ay * a0;
        if (nx === 0) rims.push([sx, ny < 0 ? y : y + 1 - T, along, T]);
        else rims.push([nx < 0 ? x : x + 1 - T, sy, T, along]);
      }
    }
  }

  const half = tokens.scale.wall.thickness / 2;
  const ext = tokens.scale.wall.endExtend;
  const edgeBands: EdgeBand[] = (floor.edges ?? []).map((e) => ({ rect: edgeRect(e, half, ext), blocks: e.blocks ?? "both", axis: e.axis }));

  return { floor, size: { w: W, h: H }, areas, blocks, rims, edgeBands, walls: wallChains(floorWalls(floor)), voids };
}

interface CacheEntry {
  geo: FloorGeometry;
  // null: built and empty (no canvas factory or no textured area); undefined: not built yet.
  tex?: FloorTexture | null;
}

// Keyed on the map object: a new map (or a reloaded one) gets fresh geometry and texture, the same one is reused every
// frame. The factory makes the offscreen canvases; without one (tests of geometry only) the texture layer stays empty.
export class GeometryCache {
  private byMap = new WeakMap<object, Map<number, CacheEntry>>();
  // Texture canvases built so far, for tests and the perf overlay.
  textureBuilds = 0;
  // Light polygons and lightmap canvases; unlike the rest it changes while the map is drawn (doors, switches, flicker).
  readonly light: Lightmap;
  readonly detect: DetectCache;
  readonly dark: DarkFog;
  readonly shadows: ContactShadows;
  // Per-character stride and body angle, door open flips, and sound rings pushed by the audio listener.
  readonly motion = new MotionCache();
  readonly doors = new FlipClock();
  readonly sounds = new SoundRings();
  // Feedback beats found by comparing frames (spotted, takedown, drag rope, throws, pickups, unlocks).
  readonly fx = new FxState();
  // Each observer's cone as last drawn, for the dashed last cone on his ghost once he is out of sight.
  readonly lastCones = new Map<number, { range: number; cosHalf: number; kind: string }>();
  private labelSpots = new WeakMap<object, Map<number, LabelSpot[]>>();

  constructor(private readonly makeCanvas?: CanvasFactory) {
    this.light = new Lightmap(makeCanvas);
    this.dark = new DarkFog(makeCanvas);
    this.detect = new DetectCache(makeCanvas);
    this.shadows = new ContactShadows(makeCanvas);
  }

  // Placed once per map and floor, from the entities of the first frame: props do not move while a level runs.
  labels(map: Readonly<MapData>, floor: Readonly<FloorData>, entities: readonly Readonly<EntityView>[], art: Parameters<typeof placeLabels>[2]): LabelSpot[] {
    let m = this.labelSpots.get(map);
    if (!m) this.labelSpots.set(map, (m = new Map()));
    let l = m.get(floor.id);
    if (!l) {
      const geo = this.get(map, floor, art.tokens);
      m.set(floor.id, (l = placeLabels(floor, entities, art, [...geo.blocks, ...geo.voids.clip])));
    }
    return l;
  }

  private entry(map: Readonly<MapData>, floor: Readonly<FloorData>, tokens: ArtTokens): CacheEntry {
    let m = this.byMap.get(map);
    if (!m) this.byMap.set(map, (m = new Map()));
    let e = m.get(floor.id);
    if (!e) m.set(floor.id, (e = { geo: buildFloorGeometry(map, floor, tokens) }));
    return e;
  }

  get(map: Readonly<MapData>, floor: Readonly<FloorData>, tokens: ArtTokens): FloorGeometry {
    return this.entry(map, floor, tokens).geo;
  }

  texture(map: Readonly<MapData>, floor: Readonly<FloorData>, tokens: ArtTokens): FloorTexture | undefined {
    const e = this.entry(map, floor, tokens);
    if (e.tex === undefined) {
      e.tex = this.makeCanvas ? (buildFloorTexture(e.geo, tokens, this.makeCanvas) ?? null) : null;
      if (e.tex) this.textureBuilds++;
    }
    return e.tex ?? undefined;
  }
}
