import { tokenColor, type ArtPack, type EntityView, type LightField } from "@llmstealth/render-api";
import type { CanvasFactory, OffscreenSurface } from "./floor-texture.js";
import { rgbOf } from "./lightmap.js";

// ---- dark style (tokens.light.dark): how DARK floor (light below bands.dark) looks ----

export interface DarkStyle {
  layer?: "props" | "floor";
  color?: string;
  alpha?: number;
  softPx?: number;
  desat?: number;
}

export function darkStyleOf(art: ArtPack): DarkStyle | undefined {
  const D = (art.tokens.light as { dark?: { style: string; styles: Record<string, DarkStyle> } }).dark;
  const s = D?.styles[D.style];
  return s?.color && (s.alpha ?? 0) > 0 ? s : undefined;
}

const DARK_PPT = 8;

// The fill is cut out wherever the sim's light field is no longer DARK (alpha = light / bands.dark, clamped), so it
// marks exactly the hidden band; the field is per tile, blurred into a soft edge. Rebuilt only when the field changes.
export class DarkFog {
  private field: LightField | undefined;
  private key = "";
  private cut: OffscreenSurface | undefined;
  private fill: OffscreenSurface | undefined;
  private src: OffscreenSurface | undefined;
  private size = "";

  constructor(private readonly makeCanvas?: CanvasFactory) {}

  surface(field: LightField, art: ArtPack, style: DarkStyle): CanvasImageSource | undefined {
    const key = `${style.color}|${style.softPx}`;
    if (field === this.field && key === this.key && this.fill) return this.fill.canvas;
    if (!this.makeCanvas) return undefined;
    const { w, h } = field;
    if (!this.src || this.size !== `${w}x${h}`) {
      this.size = `${w}x${h}`;
      this.src = this.makeCanvas(w, h);
      this.cut = this.makeCanvas(w * DARK_PPT, h * DARK_PPT);
      this.fill = this.makeCanvas(w * DARK_PPT, h * DARK_PPT);
    }
    if (!this.src || !this.cut || !this.fill) return undefined;
    const darkBand = (art.tokens.light as { bands?: { dark?: number } }).bands?.dark ?? 0.15;
    const img = this.src.ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      img.data[i * 4 + 3] = Math.round(255 * Math.min(1, (field.values[i] ?? 0) / darkBand));
    }
    this.src.ctx.putImageData(img, 0, 0);
    const c = this.cut.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w * DARK_PPT, h * DARK_PPT);
    c.imageSmoothingEnabled = true;
    // softPx is in feel-mock lightmap pixels (16 per tile); scale it to this surface.
    c.filter = `blur(${((style.softPx ?? 0) * DARK_PPT) / 16}px)`;
    c.drawImage(this.src.canvas, 0, 0, w * DARK_PPT, h * DARK_PPT);
    c.filter = "none";
    const f = this.fill.ctx;
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.globalCompositeOperation = "source-over";
    f.clearRect(0, 0, w * DARK_PPT, h * DARK_PPT);
    f.fillStyle = tokenColor(art, style.color!);
    f.fillRect(0, 0, w * DARK_PPT, h * DARK_PPT);
    f.globalCompositeOperation = "destination-out";
    f.drawImage(this.cut.canvas, 0, 0);
    f.globalCompositeOperation = "source-over";
    this.field = field;
    this.key = key;
    return this.fill.canvas;
  }
}

// ---- interactables (tokens.interactive): halo, lift plate and ping on usable things, after the lightmap ----

interface Tier { id: string; tags: string[]; halo: number; haloAlpha: number; lift: boolean; ping: boolean }
interface InteractiveTokens {
  tag: string;
  tone: { default: string; byTag: Array<{ tag: string; color: string }> };
  tiers: Tier[];
  skipTags: string[];
  haloCore: number;
  breath: { periodS: number; amp: number };
  ping: { periodS: number; durS: number; grow: number; alpha: number; line: string };
  lift: { color: string; alpha: number; blur: number; pad: number };
  haloBlend: GlobalCompositeOperation;
}

// Same FNV-1a as ArtSymbol.hashId, so the phase per entity matches the feel mock.
export function hashId(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const rgba = (hex: string, a: number) => `rgba(${rgbOf(hex).join(",")},${Math.max(0, Math.min(1, a))})`;

export function drawInteractFx(ctx: CanvasRenderingContext2D, art: ArtPack, e: Readonly<EntityView>, time: number, reducedMotion: boolean, px: number): void {
  const I = art.tokens.interactive as InteractiveTokens | undefined;
  const entry = e.sprite ? art.entries.get(e.sprite) : undefined;
  if (!I || !entry || e.edge || I.skipTags.some((t) => entry.tags.includes(t))) return;
  const tier = I.tiers.find((r) => r.tags.some((t) => entry.tags.includes(t)));
  if (!tier) return;
  const tone = I.tone.byTag.find((b) => entry.tags.includes(b.tag));
  const col = tokenColor(art, tone ? tone.color : I.tone.default);
  const [w, h] = entry.size;
  const r0 = Math.hypot(w, h) / 2;
  const r = r0 + tier.halo;
  const ph = (hashId(String(e.id)) % 1000) / 1000;
  const br = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(2 * Math.PI * (time / I.breath.periodS + ph));
  const a = tier.haloAlpha * (1 - I.breath.amp * br);
  ctx.save();
  const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(I.haloCore, rgba(col, a * 0.8));
  g.addColorStop(1, rgba(col, 0));
  ctx.globalCompositeOperation = I.haloBlend;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(e.x, e.y, r, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
  if (tier.lift) {
    const L = I.lift;
    const bg = tokenColor(art, L.color);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate((e.rot * Math.PI) / 180);
    ctx.fillStyle = rgba(bg, L.alpha);
    ctx.shadowColor = bg;
    ctx.shadowBlur = L.blur / px;
    ctx.beginPath();
    ctx.roundRect(-w / 2 - L.pad, -h / 2 - L.pad, w + 2 * L.pad, h + 2 * L.pad, 0.05);
    ctx.fill();
    ctx.restore();
  }
  if (tier.ping && !reducedMotion) {
    const u = ((time + ph * I.ping.periodS) % I.ping.periodS) / I.ping.durS;
    if (u < 1) {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = art.tokens.lines[I.ping.line] ?? 0.02;
      ctx.globalAlpha = I.ping.alpha * (1 - u);
      ctx.beginPath();
      ctx.arc(e.x, e.y, r0 + 0.04 + I.ping.grow * (1 - (1 - u) * (1 - u)), 0, 2 * Math.PI);
      ctx.stroke();
      ctx.restore();
    }
  }
}
