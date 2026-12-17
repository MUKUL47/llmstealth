import { LightPolyCache, flickerAt, lightTokens, type ArtPack, type CastLight, type WorldView } from "@llmstealth/render-api";
import type { FloorData } from "@llmstealth/schema";
import { MAX_TEXTURE_PX, type CanvasFactory, type OffscreenSurface } from "./floor-texture.js";

// The blurred maps of one frame, each covering the whole floor: drawn at (0, 0) with size w x h in tiles.
export interface LightFrame {
  mask: CanvasImageSource;
  wash: CanvasImageSource;
  w: number;
  h: number;
  lights: CastLight[];
}

interface Surfaces {
  map: object;
  floor: number;
  ppt: number;
  mask: OffscreenSurface;
  wash: OffscreenSurface;
  maskBlur: OffscreenSurface;
  washBlur: OffscreenSurface;
}

export function rgbOf(hex: string | undefined): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex ?? "");
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : [255, 0, 255];
}

// A light's flicker seed: its id, so two screens side by side never blink in step, and the same frame draws the same.
export const lightSeed = (id: number): number => id * 3.1;

// Per light: a mask pool (near-white, multiplied: how dark a place is) and a wash pool (its colour desaturated,
// screened: the only colour light adds), both clipped to its visibility polygon, then the two maps are blurred once.
export class Lightmap {
  readonly polys = new LightPolyCache();
  private surf: Surfaces | null = null;

  constructor(private readonly makeCanvas?: CanvasFactory) {}

  private surfaces(view: WorldView, floor: Readonly<FloorData>, art: ArtPack): Surfaces | undefined {
    const s = this.surf;
    if (s && s.map === view.map && s.floor === floor.id) return s;
    if (!this.makeCanvas) return undefined;
    const { w, h } = view.map.size;
    const LM = lightTokens(art.tokens).lightmapPxPerTile;
    const ppt = Math.max(1, Math.min(LM, Math.floor(MAX_TEXTURE_PX / Math.max(w, h))));
    const mk = () => this.makeCanvas!(w * ppt, h * ppt);
    const [mask, wash, maskBlur, washBlur] = [mk(), mk(), mk(), mk()];
    if (!mask || !wash || !maskBlur || !washBlur) return undefined;
    this.surf = { map: view.map, floor: floor.id, ppt, mask, wash, maskBlur, washBlur };
    return this.surf;
  }

  // steady: reduced motion is on, so no light flickers.
  render(view: WorldView, floor: Readonly<FloorData>, art: ArtPack, time: number, steady = false): LightFrame | undefined {
    const lights = this.polys.lights(view, floor, art);
    const s = this.surfaces(view, floor, art);
    if (!s) return undefined;
    const L = lightTokens(art.tokens);
    const { w, h } = view.map.size;
    const pw = w * s.ppt;
    const ph = h * s.ppt;
    const m = s.mask.ctx;
    const wc = s.wash.ctx;
    for (const c of [m, wc]) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = "source-over";
    }
    m.fillStyle = `rgb(${L.ambient.join(",")})`;
    m.fillRect(0, 0, pw, ph);
    wc.fillStyle = "#000";
    wc.fillRect(0, 0, pw, ph);
    for (const c of [m, wc]) {
      c.setTransform(s.ppt, 0, 0, s.ppt, 0, 0);
      c.globalCompositeOperation = "lighter";
    }
    const washTint = (hex: string | undefined) => rgbOf(hex).map((v, n) => Math.round(v * (1 - L.desat) + L.desatTo[n]! * L.desat));
    for (const { entity: e, light, poly } of lights) {
      const k = steady ? light.intensity : light.intensity * flickerAt(L.flicker[light.flicker], time, lightSeed(e.id));
      if (k <= 0) continue;
      const pools: Array<[CanvasRenderingContext2D, readonly number[], number]> = [
        [m, L.maskTint, k],
        [wc, washTint(art.tokens.colors[light.color]), k * L.wash],
      ];
      for (const [c, rgb, a] of pools) {
        c.save();
        c.beginPath();
        for (let i = 0; i < poly.length; i += 2) (i ? c.lineTo(poly[i]!, poly[i + 1]!) : c.moveTo(poly[i]!, poly[i + 1]!));
        c.closePath();
        c.clip();
        const g = c.createRadialGradient(e.x, e.y, 0, e.x, e.y, light.radius);
        for (const [u, f] of L.falloff) g.addColorStop(u, `rgba(${rgb.join(",")},${a * f})`);
        c.fillStyle = g;
        c.fillRect(e.x - light.radius, e.y - light.radius, 2 * light.radius, 2 * light.radius);
        c.restore();
      }
    }
    // blurPx is in lightmap pixels at the token resolution; a capped map scales it so the edge softness in tiles holds.
    const blur = (L.blurPx * s.ppt) / L.lightmapPxPerTile;
    for (const [src, dst] of [[s.mask, s.maskBlur], [s.wash, s.washBlur]] as const) {
      const d = dst.ctx;
      d.setTransform(1, 0, 0, 1, 0, 0);
      d.filter = "none";
      d.clearRect(0, 0, pw, ph);
      d.filter = `blur(${blur}px)`;
      d.drawImage(src.canvas, 0, 0);
      d.filter = "none";
    }
    return { mask: s.maskBlur.canvas, wash: s.washBlur.canvas, w, h, lights };
  }
}
