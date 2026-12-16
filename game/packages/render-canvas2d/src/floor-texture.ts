import type { ArtTokens, CarpetPreset, ConcretePreset, RaisedPreset, TilePreset } from "@llmstealth/render-api";
import type { FloorGeometry } from "./scene.js";

export interface OffscreenSurface {
  canvas: CanvasImageSource;
  ctx: CanvasRenderingContext2D;
}

// Kept as a factory so drawFrame stays DOM-free: the browser renderer makes real canvases, tests a recording fake.
export type CanvasFactory = (w: number, h: number) => OffscreenSurface | undefined;

export interface FloorTexture {
  canvas: CanvasImageSource;
  // Tiles covered, drawn at (0, 0) in world units.
  w: number;
  h: number;
}

// A big map at 64 px per tile would need a canvas past what browsers allow (and hundreds of MB); past this the texture
// is baked at a lower resolution instead of being cut off.
export const MAX_TEXTURE_PX = 4096;

// mulberry32, the same generator as the feel mock, so a preset's seed gives the same specks in both.
export function seeded(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const white = (a: number) => `rgba(255,255,255,${a})`;

// One repeat of a preset, P x P texture px. Random draws happen in the mock's order so both bake the same image.
function paintPreset(g: CanvasRenderingContext2D, kind: string, tokens: ArtTokens, P: number): void {
  const F = tokens.floors[kind] as Record<string, unknown>;
  const r = seeded(F.seed as number);
  const between = ([a, b]: [number, number]) => a + r() * (b - a);
  if (kind === "carpet") {
    const c = F as unknown as CarpetPreset;
    for (let i = 0; i < c.specks; i++) {
      g.fillStyle = white(between(c.speckAlpha));
      g.fillRect((r() * P) | 0, (r() * P) | 0, 1 + ((r() * c.speckMaxW) | 0), 1);
    }
    g.strokeStyle = white(c.weaveAlpha);
    for (let k = -P; k < P; k += c.weaveStepPx) {
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + P, P);
      g.stroke();
    }
  } else if (kind === "tile") {
    const t = F as unknown as TilePreset;
    g.strokeStyle = white(t.lineAlpha);
    g.lineWidth = t.lineWidthPx;
    for (let n = 0; n < t.cellsPerTile; n++) {
      const k = (n * P) / t.cellsPerTile + t.lineWidthPx / 2;
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k, P);
      g.moveTo(0, k);
      g.lineTo(P, k);
      g.stroke();
    }
  } else if (kind === "raised") {
    const t = F as unknown as RaisedPreset;
    g.strokeStyle = white(t.lineAlpha);
    g.lineWidth = t.lineWidthPx;
    g.strokeRect(t.lineWidthPx / 2, t.lineWidthPx / 2, P - t.lineWidthPx, P - t.lineWidthPx);
    const a = t.boltInsetPx;
    const b = P - a - t.boltPx;
    g.fillStyle = white(t.boltAlpha);
    for (const [x, y] of [[a, a], [b, a], [a, b], [b, b]] as const) g.fillRect(x, y, t.boltPx, t.boltPx);
  } else if (kind === "concrete") {
    const c = F as unknown as ConcretePreset;
    for (let i = 0; i < c.blotches; i++) {
      const x = r() * P;
      const y = r() * P;
      const rr = between(c.blotchR);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, white(between(c.blotchAlpha)));
      gr.addColorStop(1, white(0));
      g.fillStyle = gr;
      g.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
    }
    for (let i = 0; i < c.pits; i++) {
      g.fillStyle = `rgba(0,0,0,${between(c.pitAlpha)})`;
      g.fillRect((r() * P) | 0, (r() * P) | 0, 1, 1);
    }
    g.strokeStyle = white(c.crackAlpha);
    g.beginPath();
    g.moveTo(P * 0.1, P * 0.7);
    g.lineTo(P * 0.3, P * 0.62);
    g.lineTo(P * 0.36, P * 0.8);
    g.stroke();
  }
}

// The texture of every area on one canvas, transparent where there is no texture, so it lies over the tint layer.
// Patterns repeat from the world origin, as in the mock.
export function buildFloorTexture(geo: FloorGeometry, tokens: ArtTokens, make: CanvasFactory): FloorTexture | undefined {
  const textured = geo.areas.filter((a) => a.texture);
  if (!textured.length) return undefined;
  const TP = tokens.floors.texPxPerTile;
  const { w: W, h: H } = geo.size;
  const k = Math.min(1, MAX_TEXTURE_PX / (W * TP), MAX_TEXTURE_PX / (H * TP));
  const out = make(Math.ceil(W * TP * k), Math.ceil(H * TP * k));
  if (!out) return undefined;
  const g = out.ctx;
  g.setTransform(k, 0, 0, k, 0, 0);
  const patterns = new Map<string, CanvasPattern | null>();
  for (const a of textured) {
    const kind = a.texture!;
    if (!patterns.has(kind)) {
      const P = TP * ((tokens.floors[kind] as { repeatTiles: number }).repeatTiles ?? 1);
      const tile = make(P, P);
      if (tile) paintPreset(tile.ctx, kind, tokens, P);
      patterns.set(kind, tile ? g.createPattern(tile.canvas, "repeat") : null);
    }
    const pat = patterns.get(kind);
    if (!pat) continue;
    g.fillStyle = pat;
    const [x, y, w, h] = a.rect;
    g.fillRect(x * TP, y * TP, w * TP, h * TP);
  }
  return { canvas: out.canvas, w: W, h: H };
}
