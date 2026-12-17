import type { ArtTokens, CarpetPreset, ConcretePreset, RaisedPreset, TilePreset } from "@llmstealth/render-api";
import type { FloorGeometry } from "./scene.js";

export interface OffscreenSurface {
  canvas: CanvasImageSource;
  ctx: CanvasRenderingContext2D;
}

// Kept as a factory so drawFrame stays DOM-free: the browser renderer makes real canvases, tests a recording fake.
// readback: the caller reads pixels back (getImageData), so the browser keeps that canvas in CPU memory.
export type CanvasFactory = (w: number, h: number, opts?: { readback?: boolean }) => OffscreenSurface | undefined;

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
const black = (a: number) => `rgba(0,0,0,${a})`;

// One repeat of a preset, P x P texture px: a port of the feel mock's makePattern (critic F21 pass), random draws in
// the mock's order so both bake the same image. Every alpha is the pack's, kept under floors.maxAlpha by its validator.
function paintPreset(g: CanvasRenderingContext2D, kind: string, tokens: ArtTokens, P: number): void {
  const F = tokens.floors[kind] as Record<string, unknown>;
  const r = seeded(F.seed as number);
  const between = ([a, b]: [number, number]) => a + r() * (b - a);
  const num = (k: string, d = 0) => (typeof F[k] === "number" ? (F[k] as number) : d);
  if (kind === "carpet") {
    const c = F as unknown as CarpetPreset;
    const every = num("rowEveryPx");
    if (every > 0) {
      for (let y = 0; y < P; y += every) {
        g.fillStyle = black(num("rowAlpha") * (0.6 + 0.4 * r()));
        g.fillRect(0, y, P, 1);
      }
    }
    g.strokeStyle = white(c.weaveAlpha);
    for (let k = -P; k < P; k += c.weaveStepPx) {
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + P, P);
      g.stroke();
    }
    for (let i = 0; i < c.specks; i++) {
      g.fillStyle = white(between(c.speckAlpha));
      g.fillRect((r() * P) | 0, (r() * P) | 0, 1 + ((r() * c.speckMaxW) | 0), 1);
    }
  } else if (kind === "tile") {
    const t = F as unknown as TilePreset;
    const n = t.cellsPerTile * t.repeatTiles;
    const cs = P / n;
    const shade = num("cellShade");
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = (r() - 0.5) * 2 * shade;
        g.fillStyle = v > 0 ? white(v) : black(-v);
        g.fillRect(i * cs, j * cs, cs, cs);
      }
    }
    g.strokeStyle = white(num("bevelAlpha"));
    g.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const k = i * cs + t.lineWidthPx + 0.5;
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k, P);
      g.moveTo(0, k);
      g.lineTo(P, k);
      g.stroke();
    }
    g.strokeStyle = black(t.lineAlpha * 1.4);
    g.lineWidth = t.lineWidthPx;
    for (let i = 0; i < n; i++) {
      const k = i * cs + t.lineWidthPx / 2;
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k, P);
      g.moveTo(0, k);
      g.lineTo(P, k);
      g.stroke();
    }
  } else if (kind === "raised") {
    const t = F as unknown as RaisedPreset;
    const n = t.repeatTiles;
    const cs = P / n;
    const a = t.boltInsetPx;
    const sl = num("ventSlots", 5);
    const every = num("ventEvery");
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = i * cs;
        const y = j * cs;
        g.strokeStyle = white(t.lineAlpha);
        g.lineWidth = t.lineWidthPx;
        g.strokeRect(x + t.lineWidthPx / 2, y + t.lineWidthPx / 2, cs - t.lineWidthPx, cs - t.lineWidthPx);
        g.fillStyle = white(t.boltAlpha);
        const b = cs - a - t.boltPx;
        for (const [bx, by] of [[a, a], [b, a], [a, b], [b, b]] as const) g.fillRect(x + bx, y + by, t.boltPx, t.boltPx);
        if (every > 0 && (i * 3 + j * 2) % every === 0) {
          g.fillStyle = black(num("ventAlpha") * 2);
          for (let u = 1; u <= sl; u++) for (let v = 1; v <= sl; v++) g.fillRect(x + (u * cs) / (sl + 1) - 1.5, y + (v * cs) / (sl + 1) - 1.5, 3, 3);
        }
      }
    }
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
      g.fillStyle = black(between(c.pitAlpha));
      g.fillRect((r() * P) | 0, (r() * P) | 0, 1, 1);
    }
    g.strokeStyle = white(c.crackAlpha);
    g.beginPath();
    g.moveTo(P * 0.1, P * 0.7);
    g.lineTo(P * 0.3, P * 0.62);
    g.lineTo(P * 0.36, P * 0.8);
    g.moveTo(P * 0.6, P * 0.15);
    g.lineTo(P * 0.72, P * 0.3);
    g.lineTo(P * 0.7, P * 0.42);
    g.stroke();
    if (num("jointAlpha") > 0) {
      g.strokeStyle = black(num("jointAlpha"));
      g.lineWidth = 2;
      g.strokeRect(1, 1, P - 2, P - 2);
    }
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
  paintAccents(g, geo, tokens, TP);
  return { canvas: out.canvas, w: W, h: H };
}

interface AccentTokens {
  rug: string;
  rugAlpha: number;
  rugEdge: string;
  rugEdgeAlpha: number;
  aisle: string;
  aisleAlpha: number;
  aisleEdgeAlpha: number;
}

const rgbaOf = (hex: string | undefined, a: number) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex ?? "");
  return m ? `rgba(${parseInt(m[1]!, 16)},${parseInt(m[2]!, 16)},${parseInt(m[3]!, 16)},${a})` : `rgba(0,0,0,0)`;
};

// Critic A12, A27: one floor accent per room so rooms are told apart without a label: a rug in offices, lounges and
// lobbies, a cold-aisle stripe down the long axis of a server room. Baked with the texture, so free per frame.
function paintAccents(g: CanvasRenderingContext2D, geo: FloorGeometry, tokens: ArtTokens, TP: number): void {
  const A = (tokens.floors as unknown as { accent?: AccentTokens }).accent;
  if (!A) return;
  const C = tokens.colors;
  const seen = new Set<string>();
  for (const a of [...geo.areas].sort((p, q) => q.rect[2] * q.rect[3] - p.rect[2] * p.rect[3])) {
    const [x, y, w, h] = a.rect;
    const key = `${a.kind}@${Math.floor(x / 6)},${Math.floor(y / 6)}`;
    if (seen.has(key) || w < 3 || h < 3) continue;
    seen.add(key);
    if (a.kind === "office" || a.kind === "lounge" || a.kind === "lobby") {
      const rw = Math.min(4, w * 0.45);
      const rh = Math.min(3, h * 0.45);
      const rx = (x + w / 2 - rw / 2) * TP;
      const ry = (y + h / 2 - rh / 2) * TP;
      // Critic A3-12: a woven rug in a cool tone with a border stripe and no outline, so it never reads as a lamp pool
      // or a table: weft rows across, a warp every fifth row, then a band inset from the edge.
      g.fillStyle = rgbaOf(C[A.rug], A.rugAlpha);
      g.fillRect(rx, ry, rw * TP, rh * TP);
      g.fillStyle = rgbaOf(C[A.rugEdge], A.rugAlpha * 0.35);
      for (let k = 0; k * 4 < rh * TP; k++) if (k % 5 !== 0) g.fillRect(rx, ry + k * 4, rw * TP, 1);
      g.fillStyle = rgbaOf(C[A.rugEdge], A.rugEdgeAlpha);
      const b = 0.16 * TP;
      const bw = 0.07 * TP;
      g.fillRect(rx + b, ry + b, rw * TP - 2 * b, bw);
      g.fillRect(rx + b, ry + rh * TP - b - bw, rw * TP - 2 * b, bw);
      g.fillRect(rx + b, ry + b, bw, rh * TP - 2 * b);
      g.fillRect(rx + rw * TP - b - bw, ry + b, bw, rh * TP - 2 * b);
    } else if (a.kind === "server") {
      const hz = w >= h;
      const sx = hz ? x + 0.5 : x + w / 2 - 0.5;
      const sy = hz ? y + h / 2 - 0.5 : y + 0.5;
      const sw = hz ? w - 1 : 1;
      const sh = hz ? 1 : h - 1;
      g.fillStyle = rgbaOf(C[A.aisle], A.aisleAlpha);
      g.fillRect(sx * TP, sy * TP, sw * TP, sh * TP);
      g.strokeStyle = rgbaOf(C[A.aisle], A.aisleEdgeAlpha);
      g.lineWidth = 2;
      g.setLineDash([0.3 * TP, 0.2 * TP]);
      g.strokeRect(sx * TP, sy * TP, sw * TP, sh * TP);
      g.setLineDash([]);
    }
  }
}
