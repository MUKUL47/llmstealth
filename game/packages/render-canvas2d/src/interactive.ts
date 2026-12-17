import { interactClass, tokenColor, type ArtPack, type EntityView, type IconDef, type LightField, type MissionView } from "@llmstealth/render-api";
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
// marks exactly the hidden band; the field is per grid cell, blurred into a soft edge. Rebuilt only when the field changes.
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
    const n = field.sub ?? 1;
    if (!this.src || this.size !== `${w}x${h}x${n}`) {
      this.size = `${w}x${h}x${n}`;
      this.src = this.makeCanvas(w * n, h * n);
      this.cut = this.makeCanvas(w * DARK_PPT, h * DARK_PPT);
      this.fill = this.makeCanvas(w * DARK_PPT, h * DARK_PPT);
    }
    if (!this.src || !this.cut || !this.fill) return undefined;
    const darkBand = (art.tokens.light as { bands?: { dark?: number } }).bands?.dark ?? 0.15;
    const img = this.src.ctx.createImageData(w * n, h * n);
    for (let i = 0; i < w * n * h * n; i++) {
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

interface InteractiveTokens {
  tag: string;
  tone: { default: string; byTag: Array<{ tag: string; color: string }> };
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

// Halo, lift plate and ping by the item's class emphasis (critic F20): only `current` breathes and pings, so one call to
// action is on screen; `quiet` items (notes) get no halo; `fixture` a faint one. `scale` is the overview item scale.
export function drawInteractFx(ctx: CanvasRenderingContext2D, art: ArtPack, e: Readonly<EntityView>, time: number, reducedMotion: boolean, px: number, mission?: MissionView, scale = 1): void {
  const I = art.tokens.interactive as InteractiveTokens | undefined;
  const entry = e.sprite ? art.entries.get(e.sprite) : undefined;
  if (!I || !entry) return;
  const cls = interactClass(art, entry, e.id, mission);
  if (!cls) return;
  const E = cls.emphasis;
  const col = tokenColor(art, cls.color);
  const [w, h] = entry.size;
  const r0 = (Math.hypot(w, h) / 2) * scale;
  const ph = (hashId(String(e.id)) % 1000) / 1000;
  if (E.halo > 0 && E.haloAlpha > 0) {
    const r = r0 + E.halo;
    const br = !E.breath || reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(2 * Math.PI * (time / I.breath.periodS + ph));
    const a = E.haloAlpha * (1 - I.breath.amp * br);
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
  }
  if (E.lift && !e.edge) {
    const L = I.lift;
    const bg = tokenColor(art, L.color);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate((e.rot * Math.PI) / 180);
    ctx.scale(scale, scale);
    // A second, larger plate at a third of the alpha stands in for the soft edge; shadowBlur on every item each frame
    // kept 1440p under 60 fps (critic A3-18).
    const k = L.blur;
    ctx.fillStyle = rgba(bg, L.alpha / 3);
    ctx.beginPath();
    ctx.roundRect(-w / 2 - L.pad - k, -h / 2 - L.pad - k, w + 2 * (L.pad + k), h + 2 * (L.pad + k), 0.05 + k);
    ctx.fill();
    ctx.fillStyle = rgba(bg, L.alpha);
    ctx.beginPath();
    ctx.roundRect(-w / 2 - L.pad, -h / 2 - L.pad, w + 2 * L.pad, h + 2 * L.pad, 0.05);
    ctx.fill();
    ctx.restore();
  }
  if (E.ping && !reducedMotion) {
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

interface BadgeTokens {
  r: number;
  offset: [number, number];
  plate: string;
  plateAlpha: number;
  shapes: Record<string, unknown[]>;
}

const badgeIcons = new Map<string, IconDef>();

// The class badge: upright, on a plate disc beside the item (offset grows with the item's radius), "$c" in the
// class colour. Drawn after the icon so it is never under it.
export function drawBadge(ctx: CanvasRenderingContext2D, art: ArtPack, e: Readonly<EntityView>, mission?: MissionView, scale = 1): void {
  const B = (art.tokens.interactive as { badge?: BadgeTokens } | undefined)?.badge;
  const entry = e.sprite ? art.entries.get(e.sprite) : undefined;
  const cls = entry || mission ? interactClass(art, entry, e.id, mission) : undefined;
  if (!B || !cls?.badge || !art.drawer || cls.emphasis.badgeAlpha <= 0) return;
  // Critic A3-11: a landed coin with the sound-wave badge read as a tiny person talking; it glints instead (coinGlint).
  if (entry?.tags.includes("throwable")) return;
  // Critic A20: the current objective already carries the host's pin diamond; a second diamond badge on it doubled up.
  if (cls.badge === "objective" && mission?.current?.includes(e.id)) return;
  const shape = B.shapes[cls.badge];
  if (!shape) return;
  const key = `${cls.badge}|${cls.color}`;
  let icon = badgeIcons.get(key);
  if (!icon) {
    const sub = (v: unknown): unknown => (v === "$c" ? cls.color : Array.isArray(v) ? v.map(sub) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sub(x)])) : v);
    icon = { id: `badge.${cls.badge}`, label: "", category: "fx", tags: [], size: [0.3, 0.3], prims: shape.map(sub) };
    badgeIcons.set(key, icon);
  }
  const [w, h] = entry?.size ?? [0.6, 0.6];
  const k = Math.max(1, Math.hypot(w, h) / 2 / 0.35) * scale;
  const bx = e.x + B.offset[0] * k;
  const by = e.y + B.offset[1] * k;
  ctx.save();
  ctx.globalAlpha = cls.emphasis.badgeAlpha;
  ctx.translate(bx, by);
  ctx.scale(scale, scale);
  ctx.fillStyle = rgba(tokenColor(art, B.plate), B.plateAlpha);
  ctx.beginPath();
  ctx.arc(0, 0, B.r, 0, 2 * Math.PI);
  ctx.fill();
  art.drawer.drawIcon(ctx, icon, art, { x: 0, y: 0, rot: 0 });
  ctx.restore();
}

// A throwable on the floor (coin, can): one pale four-point glint every GLINT_S while the player is within GLINT_REACH
// tiles, quiet otherwise (critic AI-7). Reduced motion: a steady small glint in reach.
const GLINT_S = 1.2;
const GLINT_REACH = 3;
export function coinGlint(ctx: CanvasRenderingContext2D, art: ArtPack, e: Readonly<EntityView>, player: { x: number; y: number } | undefined, time: number, reduced: boolean): void {
  if (!player || Math.hypot(player.x - e.x, player.y - e.y) > GLINT_REACH) return;
  const u = ((time + ((hashId(String(e.id)) % 1000) / 1000) * GLINT_S) % GLINT_S) / GLINT_S;
  const k = reduced ? 0.6 : Math.max(0, Math.sin(Math.PI * Math.min(1, u / 0.35)));
  if (k <= 0.01) return;
  const r = 0.16 * k;
  ctx.save();
  ctx.translate(e.x + 0.05, e.y - 0.05);
  ctx.fillStyle = tokenColor(art, "interactive.objective");
  ctx.globalAlpha = 0.9 * k;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.22, -r * 0.22);
  ctx.lineTo(r, 0);
  ctx.lineTo(r * 0.22, r * 0.22);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.22, r * 0.22);
  ctx.lineTo(-r, 0);
  ctx.lineTo(-r * 0.22, -r * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
