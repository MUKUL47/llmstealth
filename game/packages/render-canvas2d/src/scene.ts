import { DarkFog } from "./interactive.js";
import type { ArtTokens, EdgeView } from "@llmstealth/render-api";
import type { EdgeBlocks, FloorData, MapData } from "@llmstealth/schema";
import { buildFloorTexture, type CanvasFactory, type FloorTexture } from "./floor-texture.js";
import { DetectCache } from "./detect-draw.js";
import { Lightmap } from "./lightmap.js";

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

  // A rim on every block face that touches floor, merged into runs so no seam shows between tiles.
  const T = tokens.structure.block.rimWidth;
  const rims: Rect[] = [];
  for (const [nx, ny] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
    const ax = nx === 0 ? 1 : 0;
    const ay = nx === 0 ? 0 : 1;
    const open = (x: number, y: number) => isBlock(x, y) && !isBlock(x + nx, y + ny);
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

  return { floor, size: { w: W, h: H }, areas: floorAreas(floor, tokens), blocks, rims, edgeBands };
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

  constructor(private readonly makeCanvas?: CanvasFactory) {
    this.light = new Lightmap(makeCanvas);
    this.dark = new DarkFog(makeCanvas);
    this.detect = new DetectCache(makeCanvas);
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
