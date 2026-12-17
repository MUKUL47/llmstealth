import { LightPolyCache, flickerAt, lightTokens, type ArtPack, type CastLight, type LightField, type WorldView } from "@llmstealth/render-api";
import type { FloorData } from "@llmstealth/schema";
import { MAX_TEXTURE_PX, type CanvasFactory, type OffscreenSurface } from "./floor-texture.js";
import { FlipClock, lightOnFactor } from "./polish.js";

// One light's blurred colour pool, baked at intensity 1 over its own square (tiles x, y, size); the frame screens it at
// alpha `alpha`, so flicker never re-blurs anything.
export interface WashPool {
  img: CanvasImageSource;
  x: number;
  y: number;
  size: number;
  alpha: number;
  // A pool collapsing after its light switched off: drawn shrunk toward its centre by this factor (1 = full size).
  shrink?: number;
}

// The light of one frame: the blurred mask covers the whole floor (drawn at (0, 0) with size w x h in tiles); the wash
// is one pool per lit light.
export interface LightFrame {
  mask: CanvasImageSource;
  washes: WashPool[];
  w: number;
  h: number;
  lights: CastLight[];
  // Lights that went dark within tokens.light.off.s: the tick ring at each, 0..1 of the way through.
  offs: { x: number; y: number; u: number }[];
}

export function rgbOf(hex: string | undefined): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex ?? "");
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : [255, 0, 255];
}

// A light's flicker seed: its id, so two screens side by side never blink in step, and the same frame draws the same.
export const lightSeed = (id: number): number => id * 3.1;

interface Sprite {
  poly: readonly number[];
  key: string;
  surf: OffscreenSurface;
  x: number;
  y: number;
  size: number;
}

interface OffTokens {
  s: number;
}

function polyPath(c: CanvasRenderingContext2D, poly: readonly number[]): void {
  c.beginPath();
  for (let i = 0; i < poly.length; i += 2) (i ? c.lineTo(poly[i]!, poly[i + 1]!) : c.moveTo(poly[i]!, poly[i + 1]!));
  c.closePath();
}

// Critic round 2 A28: the old path redrew and blurred two full-floor maps every frame for the flicker, which is GPU fill
// a 1080p iGPU could not afford. Now the mask is the sim's light grid, blurred only when the grid (or a lamp's switch-on
// stutter) changes, and each light's colour pool is blurred once into its own sprite; flicker is only a draw alpha.
export class Lightmap {
  readonly polys = new LightPolyCache();
  private flips = new FlipClock();
  private mask: { map: object; floor: number; ppt: number; src: OffscreenSurface; out: OffscreenSurface; key: string } | null = null;
  private grid: { field: LightField; key: string; surf: OffscreenSurface; size: string } | null = null;
  private sprites = new Map<number, Sprite>();
  // Builds of the blurred mask and of light sprites, for tests and the perf check.
  maskBuilds = 0;
  spriteBuilds = 0;
  gridBuilds = 0;

  constructor(private readonly makeCanvas?: CanvasFactory) {}

  // Mask pixel per grid cell: ambient + maskTint x light, the same sum the polygon pools add up to.
  private gridImage(field: LightField, art: ArtPack): OffscreenSurface | undefined {
    const L = lightTokens(art.tokens);
    const key = `${L.ambient.join(",")}|${L.maskTint.join(",")}`;
    if (this.grid && this.grid.field === field && this.grid.key === key) return this.grid.surf;
    const n = field.sub ?? 1;
    const W = field.w * n;
    const H = field.h * n;
    const surf = this.grid && this.grid.size === `${W}x${H}` ? this.grid.surf : this.makeCanvas?.(W, H);
    if (!surf) return undefined;
    const img = surf.ctx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      const v = Math.min(1, Math.max(0, field.values[i] ?? 0));
      for (let c = 0; c < 3; c++) img.data[i * 4 + c] = Math.min(255, Math.round(L.ambient[c]! + L.maskTint[c]! * v));
      img.data[i * 4 + 3] = 255;
    }
    surf.ctx.putImageData(img, 0, 0);
    this.grid = { field, key, surf, size: `${W}x${H}` };
    this.gridBuilds++;
    return surf;
  }

  private sprite(c: CastLight, art: ArtPack, ppt: number, blur: number): Sprite | undefined {
    const { entity: e, light, poly } = c;
    const L = lightTokens(art.tokens);
    const key = `${light.color}|${light.radius}|${ppt}`;
    const old = this.sprites.get(e.id);
    if (old && old.poly === poly && old.key === key) return old;
    const r = light.radius;
    const pad = Math.ceil(blur * 2) / ppt;
    const size = 2 * (r + pad);
    const px = Math.max(2, Math.ceil(size * ppt));
    const surf = old && (old.surf.canvas as { width?: number }).width === px ? old.surf : this.makeCanvas?.(px, px);
    if (!surf) return undefined;
    const tmp = this.tmpSurface(px);
    if (!tmp) return undefined;
    const x = e.x - r - pad;
    const y = e.y - r - pad;
    const t = tmp.ctx;
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = "source-over";
    t.clearRect(0, 0, px, px);
    t.setTransform(ppt, 0, 0, ppt, -x * ppt, -y * ppt);
    const rgb = rgbOf(art.tokens.colors[light.color]).map((v, n) => Math.round(v * (1 - L.desat) + L.desatTo[n]! * L.desat));
    t.save();
    polyPath(t, poly);
    t.clip();
    const g = t.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
    for (const [u, f] of L.falloff) g.addColorStop(u, `rgba(${rgb.join(",")},${f})`);
    t.fillStyle = g;
    t.fillRect(e.x - r, e.y - r, 2 * r, 2 * r);
    t.restore();
    const d = surf.ctx;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.clearRect(0, 0, px, px);
    d.filter = blur > 0 ? `blur(${blur}px)` : "none";
    d.drawImage(tmp.canvas, 0, 0);
    d.filter = "none";
    const s: Sprite = { poly, key, surf, x, y, size: px / ppt };
    this.sprites.set(e.id, s);
    this.spriteBuilds++;
    return s;
  }

  private tmp: OffscreenSurface | undefined;
  private tmpPx = 0;
  private tmpSurface(px: number): OffscreenSurface | undefined {
    if (!this.tmp || this.tmpPx < px) {
      this.tmp = this.makeCanvas?.(px, px);
      this.tmpPx = px;
    }
    return this.tmp;
  }

  // steady: reduced motion is on, so no light flickers.
  render(view: WorldView, floor: Readonly<FloorData>, art: ArtPack, time: number, steady = false): LightFrame | undefined {
    if (!this.makeCanvas) return undefined;
    const lights = this.polys.lights(view, floor, art);
    const L = lightTokens(art.tokens);
    const steps = (art.tokens.fx as { lightOn?: { steps: [number, number][] } } | undefined)?.lightOn?.steps;
    const OFF = (L as unknown as { off?: OffTokens }).off;
    const { w, h } = view.map.size;
    const ppt = Math.max(1, Math.min(L.lightmapPxPerTile, Math.floor(MAX_TEXTURE_PX / Math.max(w, h))));
    // blurPx is in lightmap pixels at the token resolution; a capped map scales it so the edge softness in tiles holds.
    const blur = (L.blurPx * ppt) / L.lightmapPxPerTile;

    const offs: LightFrame["offs"] = [];
    const washes: WashPool[] = [];
    const onNow = new Set(lights.map((l) => l.entity.id));
    for (const e of view.entities) {
      if (!e.light || e.floor !== floor.id) continue;
      const f = this.flips.see(`l${e.id}`, e.light.on && onNow.has(e.id), time);
      // Critic A31: the room-goes-dark beat. The pool collapses toward its lamp over off.s while the sim light is
      // already gone, with a tick ring at the lamp. Reduced motion: only the ring.
      if (!f.on && OFF && time - f.at < OFF.s) {
        const u = (time - f.at) / OFF.s;
        offs.push({ x: e.x, y: e.y, u });
        const s = this.sprites.get(e.id);
        if (s && !steady) washes.push({ img: s.surf.canvas, x: s.x, y: s.y, size: s.size, alpha: L.wash * e.light.intensity * (1 - u), shrink: 1 - u });
      }
    }

    // The mask: the sim's grid when there is one (tall props shade the floor exactly where the sim stops light), else
    // ambient plus every pool at its steady strength. Lamps stuttering on are pulled back toward ambient in their pool.
    const grid = view.detect?.lightField ? this.gridImage(view.detect.lightField, art) : undefined;
    const stutter: { c: CastLight; on: number }[] = [];
    for (const c of lights) {
      const on = lightOnFactor(steps, this.flips.see(`l${c.entity.id}`, true, time), time, steady);
      if (on < 1) stutter.push({ c, on });
    }
    const key = `${grid ? this.gridBuilds : "nogrid:" + lights.map((l) => l.entity.id).join(",") + "|" + this.polys.builds}|${stutter.map((s) => `${s.c.entity.id}:${s.on}`).join(",")}`;
    const mask = this.maskSurface(view, floor, ppt);
    if (!mask) return undefined;
    if (mask.key !== key) {
      this.paintMask(mask.src, art, grid, lights, stutter, w * ppt, h * ppt, ppt);
      const d = mask.out.ctx;
      d.setTransform(1, 0, 0, 1, 0, 0);
      d.clearRect(0, 0, w * ppt, h * ppt);
      d.filter = blur > 0 ? `blur(${blur}px)` : "none";
      d.drawImage(mask.src.canvas, 0, 0);
      d.filter = "none";
      mask.key = key;
      this.maskBuilds++;
    }

    for (const c of lights) {
      const { entity: e, light } = c;
      const on = lightOnFactor(steps, this.flips.see(`l${e.id}`, true, time), time, steady);
      const k = (steady ? light.intensity : light.intensity * flickerAt(L.flicker[light.flicker], time, lightSeed(e.id))) * on;
      const s = this.sprite(c, art, ppt, blur);
      if (s && k > 0) washes.push({ img: s.surf.canvas, x: s.x, y: s.y, size: s.size, alpha: Math.min(1, k * L.wash) });
    }
    return { mask: mask.out.canvas, washes, w, h, lights, offs };
  }

  private maskSurface(view: WorldView, floor: Readonly<FloorData>, ppt: number) {
    const m = this.mask;
    if (m && m.map === view.map && m.floor === floor.id && m.ppt === ppt) return m;
    const { w, h } = view.map.size;
    const src = this.makeCanvas!(w * ppt, h * ppt);
    const out = this.makeCanvas!(w * ppt, h * ppt);
    if (!src || !out) return undefined;
    this.sprites.clear();
    this.mask = { map: view.map, floor: floor.id, ppt, src, out, key: "" };
    return this.mask;
  }

  private paintMask(src: OffscreenSurface, art: ArtPack, grid: OffscreenSurface | undefined, lights: readonly CastLight[], stutter: { c: CastLight; on: number }[], pw: number, ph: number, ppt: number): void {
    const L = lightTokens(art.tokens);
    const m = src.ctx;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = "source-over";
    if (grid) {
      m.imageSmoothingEnabled = true;
      m.drawImage(grid.canvas, 0, 0, pw, ph);
    } else {
      m.fillStyle = `rgb(${L.ambient.join(",")})`;
      m.fillRect(0, 0, pw, ph);
    }
    m.setTransform(ppt, 0, 0, ppt, 0, 0);
    const pool = (c: CastLight, rgba: (f: number) => string) => {
      const { entity: e, light, poly } = c;
      m.save();
      polyPath(m, poly);
      m.clip();
      const g = m.createRadialGradient(e.x, e.y, 0, e.x, e.y, light.radius);
      for (const [u, f] of L.falloff) g.addColorStop(u, rgba(f));
      m.fillStyle = g;
      m.fillRect(e.x - light.radius, e.y - light.radius, 2 * light.radius, 2 * light.radius);
      m.restore();
    };
    if (!grid) {
      m.globalCompositeOperation = "lighter";
      for (const c of lights) {
        const on = stutter.find((s) => s.c === c)?.on ?? 1;
        if (c.light.intensity * on > 0) pool(c, (f) => `rgba(${L.maskTint.join(",")},${c.light.intensity * on * f})`);
      }
    } else {
      for (const { c, on } of stutter) pool(c, (f) => `rgba(${L.ambient.join(",")},${(1 - on) * f})`);
    }
    m.globalCompositeOperation = "source-over";
  }
}
