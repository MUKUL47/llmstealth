import {
  arcDraw,
  blockerKey,
  conePolygon,
  detectTokens,
  offscreenArrows,
  sightSegments,
  stageLook,
  type ArtPack,
  type DetectView,
  type EntityView,
  type Segment,
  type WorldView,
} from "@llmstealth/render-api";
import type { FloorData } from "@llmstealth/schema";
import type { Canvas2DApi } from "./draw.js";
import { rgbOf } from "./lightmap.js";
import { MAX_TEXTURE_PX, type CanvasFactory, type OffscreenSurface } from "./floor-texture.js";

const TAU = Math.PI * 2;

export const hexA = (hex: string, a: number): string => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  return m ? `rgba(${parseInt(m[1]!, 16)},${parseInt(m[2]!, 16)},${parseInt(m[3]!, 16)},${a})` : hex;
};

// Sight blockers for cones, rebuilt only when a door or a tall solid changes; the spotted pulse clock per observer; two
// screen-sized scratch canvases for the soft cone pass.
export class DetectCache {
  private scope: { map: object; floor: number; key: string } | null = null;
  private segs: Segment[] = [];
  private scratch: { w: number; h: number; one: OffscreenSurface; all: OffscreenSurface; blur: OffscreenSurface } | null = null;
  builds = 0;
  readonly spottedAt = new Map<EntityView["id"], number>();

  constructor(private readonly makeCanvas?: CanvasFactory) {}

  segments(view: WorldView, floor: Readonly<FloorData>, art: ArtPack): readonly Segment[] {
    let key = blockerKey(view.entities, floor.id);
    for (const e of view.entities) if (e.sightBox && e.floor === floor.id) key += `b${e.sightBox.join(",")};`;
    const s = this.scope;
    if (!s || s.map !== view.map || s.floor !== floor.id || s.key !== key) {
      this.scope = { map: view.map, floor: floor.id, key };
      this.segs = sightSegments(view.map, floor, view.entities as Readonly<EntityView>[], art);
      this.builds++;
    }
    return this.segs;
  }

  surfaces(w: number, h: number): { one: OffscreenSurface; all: OffscreenSurface; blur: OffscreenSurface } | undefined {
    const s = this.scratch;
    if (s && s.w === w && s.h === h) return s;
    const [one, all, blur] = [this.makeCanvas?.(w, h), this.makeCanvas?.(w, h), this.makeCanvas?.(w, h)];
    if (!one || !all || !blur) return undefined;
    this.scratch = { w, h, one, all, blur };
    return this.scratch;
  }

}

const coneColor = (art: ArtPack, kind: string, stage: string): string => {
  const C = art.tokens.colors;
  return (stage === "spotted" ? C["cone.alert"] : C[`cone.${kind}`]) ?? C["cone.guard"] ?? "#ff00ff";
};

// tokens.cone: the art pack's soft-cone profile (feel mock coneLayer()).
interface ConeTokens {
  fadeIn: number;
  fadeStart: number;
  stops: number;
  edgeSoftDeg: number;
  lowShadow: number;
  pxPerTile: number;
  blurPx: number;
}

const ease = (x: number) => x * x * (3 - 2 * x);
// Same profiles as ArtSymbol.coneRadial / coneAngular, used when the pack's drawer does not provide them.
const radialOf = (C: ConeTokens, u: number) => (u <= 0 || u >= 1 ? 0 : u < C.fadeIn ? ease(u / C.fadeIn) : u > C.fadeStart ? ease((1 - u) / (1 - C.fadeStart)) : 1);
const angularOf = (C: ConeTokens, a: number, half: number) => {
  const x = (half - a) / Math.min(half, (C.edgeSoftDeg * Math.PI) / 180);
  return x <= 0 ? 0 : x >= 1 ? 1 : ease(x);
};

function path(c: CanvasRenderingContext2D, pts: readonly number[]): void {
  for (let i = 0; i < pts.length; i += 2) (i ? c.lineTo(pts[i]!, pts[i + 1]!) : c.moveTo(pts[i]!, pts[i + 1]!));
  c.closePath();
}

const boxSegments = ([x, y, w, h]: readonly [number, number, number, number]): Segment[] => [
  { x1: x, y1: y, x2: x + w, y2: y },
  { x1: x, y1: y + h, x2: x + w, y2: y + h },
  { x1: x, y1: y, x2: x, y2: y + h },
  { x1: x + w, y1: y, x2: x + w, y2: y + h },
];

// The art pack's coneLayer(): per observer, a radial profile inside the sight polygon and a conic angular mask, on a
// low-res layer over the whole floor, then one blur. Ground observers sum two passes with 'lighter': cut by sight
// blockers at lowShadow and by sight blockers plus low props at 1 - lowShadow, so open floor reaches 1 and floor behind
// a desk keeps lowShadow. Overhead observers draw one pass. On top of the pack's rule, every polygon is also cut back by
// the light rule. Without offscreen canvases (geometry-only tests) nothing is drawn.
export function drawCones(api: Canvas2DApi, detect: DetectView, floorId: number, segs: readonly Segment[], cache: DetectCache): void {
  const { ctx, art, frame } = api;
  const K = art.tokens.cone as ConeTokens | undefined;
  const cones = detect.observers.filter((o) => o.active && o.floor === floorId);
  if (!K || !cones.length) return;
  const drawer = art.drawer;
  const radial = (u: number) => drawer?.coneRadial?.(K, u) ?? radialOf(K, u);
  const angular = (a: number, half: number) => drawer?.coneAngular?.(K, a, half) ?? angularOf(K, a, half);
  const { w: MW, h: MH } = frame.view.map.size;
  const CP = Math.max(1, Math.min(K.pxPerTile, Math.floor(MAX_TEXTURE_PX / Math.max(MW, MH))));
  const W = MW * CP;
  const H = MH * CP;
  const sc = cache.surfaces(W, H);
  if (!sc) return;
  let lows: Segment[] | undefined;
  const lowSegs = () => (lows ??= frame.view.entities.filter((e) => e.coverBox && e.floor === floorId).flatMap((e) => boxSegments(e.coverBox!)));
  const all = sc.all.ctx;
  all.setTransform(1, 0, 0, 1, 0, 0);
  all.globalCompositeOperation = "source-over";
  all.clearRect(0, 0, W, H);
  const o1 = sc.one.ctx;
  for (const o of cones) {
    o1.setTransform(1, 0, 0, 1, 0, 0);
    o1.globalCompositeOperation = "source-over";
    o1.globalAlpha = 1;
    o1.clearRect(0, 0, W, H);
    o1.setTransform(CP, 0, 0, CP, 0, 0);
    const rgb = rgbOf(coneColor(art, o.kind, o.stage)).join(",");
    const g = o1.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.range);
    for (let i = 0; i <= K.stops; i++) g.addColorStop(i / K.stops, `rgba(${rgb},${radial(i / K.stops)})`);
    const passes: Array<[readonly Segment[], number]> = o.overhead ? [[segs, 1]] : [[segs, K.lowShadow], [[...segs, ...lowSegs()], 1 - K.lowShadow]];
    o1.globalCompositeOperation = "lighter";
    for (const [bl, wgt] of passes) {
      o1.save();
      o1.beginPath();
      path(o1, conePolygon(o, bl, detect.lightField));
      o1.clip();
      o1.globalAlpha = wgt;
      o1.fillStyle = g;
      o1.fillRect(o.x - o.range, o.y - o.range, 2 * o.range, 2 * o.range);
      o1.restore();
    }
    const half = Math.acos(Math.min(1, Math.max(-1, o.cosHalf)));
    const dir = (o.rot * Math.PI) / 180;
    const span = half / Math.PI;
    const q = o1.createConicGradient(dir - half, o.x, o.y);
    for (let i = 0; i <= K.stops; i++) q.addColorStop((span * i) / K.stops, `rgba(0,0,0,${angular(Math.abs(-half + (2 * half * i) / K.stops), half)})`);
    q.addColorStop(Math.min(1, span + 1e-4), "rgba(0,0,0,0)");
    q.addColorStop(1, "rgba(0,0,0,0)");
    o1.globalAlpha = 1;
    o1.globalCompositeOperation = "destination-in";
    o1.fillStyle = q;
    o1.fillRect(0, 0, MW, MH);
    all.drawImage(sc.one.canvas, 0, 0);
  }
  const d = sc.blur.ctx;
  d.setTransform(1, 0, 0, 1, 0, 0);
  d.filter = "none";
  d.clearRect(0, 0, W, H);
  // blurPx is in layer pixels at the token resolution; a capped layer scales it so the softness in tiles holds.
  d.filter = `blur(${(K.blurPx * CP) / K.pxPerTile}px)`;
  d.drawImage(sc.all.canvas, 0, 0);
  d.filter = "none";
  ctx.save();
  ctx.globalAlpha = (art.tokens.light as unknown as { cone: number }).cone;
  ctx.drawImage(sc.blur.canvas, 0, 0, MW, MH);
  ctx.restore();
}

// Stub until the hearing slice emits noises: draws whatever rings the view carries.
export function drawNoise(api: Canvas2DApi, detect: DetectView): void {
  const { ctx, art } = api;
  const N = (art.tokens.noise as { ring?: { color: string; line: string; alpha: number; r0: number; growth: number; life: number } } | undefined)?.ring;
  if (!N || !detect.noise?.length) return;
  ctx.strokeStyle = art.tokens.colors[N.color] ?? "#ff00ff";
  ctx.lineWidth = art.tokens.lines[N.line] ?? 0.02;
  for (const r of detect.noise) {
    if (r.age < 0 || r.age >= N.life) continue;
    ctx.globalAlpha = N.alpha * (1 - r.age / N.life);
    ctx.beginPath();
    ctx.arc(r.x, r.y, N.r0 + r.age * N.growth, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function glyph(ctx: CanvasRenderingContext2D, font: string, size: number, text: string, x: number, y: number, color: string, solid: boolean, lw: number): void {
  ctx.font = font.replace("{size}", String(size));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (solid) {
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineJoin = "round";
    ctx.strokeText(text, x, y);
  }
}

export function drawArcs(api: Canvas2DApi, detect: DetectView, floorId: number, cache: DetectCache): void {
  const { ctx, art, frame, vp } = api;
  const D = detectTokens(art.tokens);
  if (!D) return;
  const A = D.arc;
  const a0 = (A.startDeg * Math.PI) / 180;
  const G = art.tokens.glow;
  // shadowBlur is in device px whatever the transform, so the glow size in tiles is scaled by the zoom here.
  const blur = G.maxBlur * G.global * (G.levels[A.glow] ?? 0) * frame.camera.zoom * vp.dpr;
  for (const o of detect.observers) {
    if (o.meter < 1) cache.spottedAt.delete(o.id);
    else if (!cache.spottedAt.has(o.id)) cache.spottedAt.set(o.id, frame.time);
    if (o.floor !== floorId) continue;
    const arc = arcDraw(art, detect.stages, o);
    if (!arc) continue;
    const r = A.radius;
    ctx.save();
    ctx.lineCap = "butt";
    ctx.lineWidth = A.width;
    ctx.strokeStyle = arc.track;
    ctx.globalAlpha = A.trackAlpha;
    ctx.setLineDash(arc.dashed ? A.trackDash : []);
    ctx.beginPath();
    ctx.arc(o.x, o.y, r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = A.tickAlpha;
    ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
    ctx.strokeStyle = art.tokens.colors["text.label"] ?? "#ff00ff";
    for (const u of arc.ticks) {
      const a = a0 + TAU * u;
      const c = Math.cos(a);
      const s = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(o.x + c * (r - A.tickLen / 2), o.y + s * (r - A.tickLen / 2));
      ctx.lineTo(o.x + c * (r + A.tickLen / 2), o.y + s * (r + A.tickLen / 2));
      ctx.stroke();
    }
    ctx.globalAlpha = arc.alpha;
    ctx.lineWidth = A.width;
    ctx.strokeStyle = arc.look.color;
    ctx.lineCap = "round";
    ctx.shadowColor = arc.look.color;
    ctx.shadowBlur = blur < 0.5 ? 0 : blur;
    ctx.beginPath();
    ctx.arc(o.x, o.y, r, a0, a0 + TAU * arc.fill);
    ctx.stroke();
    const t0 = cache.spottedAt.get(o.id);
    if (o.meter >= 1 && t0 !== undefined && !frame.reducedMotion) {
      const u = (frame.time - t0) / A.pulseS;
      if (u >= 0 && u < 1) {
        ctx.globalAlpha = 1 - u;
        ctx.beginPath();
        ctx.arc(o.x, o.y, r * (1 + A.pulseGrow * u), 0, TAU);
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    glyph(ctx, art.tokens.font, D.glyph.size, arc.look.glyph, o.x, o.y - r - D.glyph.gap, arc.look.color, arc.look.solid, art.tokens.lines[D.glyph.outline] ?? 0.02);
    ctx.restore();
  }
}

interface LightMeterTokens {
  segments: number;
  segW: number;
  segH: number;
  segGap: number;
  on: string;
  off: string;
  textSize: number;
  text: string;
  textHidden: string;
  panel: string;
  panelAlpha: number;
  margin: number;
  labels: Record<string, string>;
}

// CSS px. Bottom-left: the light meter row, the detection row (glyph, stage word, 3 pips) above it; off-screen arrows.
export function drawHud(api: Canvas2DApi, detect: DetectView): void {
  const { ctx, art, frame, vp } = api;
  const C = art.tokens.colors;
  const H = (art.tokens.hud as { lightMeter?: LightMeterTokens } | undefined)?.lightMeter;
  const hud = detect.hud;
  if (H && hud) {
    const step = H.segW + H.segGap;
    const rowH = Math.max(H.segH, H.textSize) + 12;
    const x = H.margin;
    const yLight = vp.h - H.margin - rowH / 2;
    const yDet = yLight - rowH;
    const panelW = H.segments * step + 10 + 150;
    ctx.fillStyle = hexA(C[H.panel] ?? "#000000", H.panelAlpha);
    ctx.fillRect(x - 10, yDet - rowH / 2, panelW + 20, rowH * 2);
    ctx.font = art.tokens.font.replace("{size}", String(H.textSize));
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const lit = Math.ceil(hud.light * H.segments - 0.01);
    for (let k = 0; k < H.segments; k++) {
      ctx.fillStyle = C[k < lit ? H.on : H.off] ?? "#ff00ff";
      ctx.fillRect(x + k * step, yLight - H.segH / 2, H.segW, H.segH);
    }
    ctx.fillStyle = C[hud.band === "dark" ? H.textHidden : H.text] ?? "#ff00ff";
    ctx.fillText(`LIGHT  ${H.labels[hud.band] ?? hud.band.toUpperCase()}`, x + H.segments * step + 10, yLight);

    // Never colour alone: glyph + word + pip count all carry the stage.
    const look = stageLook(art, detect.stages, hud.stage, hud.meter);
    const col = look?.color ?? C[H.text] ?? "#ff00ff";
    const pip = H.segH;
    for (let k = 0; k < hud.maxPips; k++) {
      const px = x + k * (pip + H.segGap);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = k < hud.pips ? col : (C["text.dim"] ?? "#ff00ff");
      ctx.strokeRect(px + 0.75, yDet - pip / 2 + 0.75, pip - 1.5, pip - 1.5);
      if (k < hud.pips) {
        ctx.fillStyle = col;
        ctx.fillRect(px, yDet - pip / 2, pip, pip);
      }
    }
    const tx = x + H.segments * step + 10;
    if (look) glyph(ctx, art.tokens.font, H.textSize + 2, look.glyph, tx + 5, yDet, col, look.solid, 1.5);
    ctx.font = art.tokens.font.replace("{size}", String(H.textSize));
    ctx.textAlign = "left";
    ctx.fillStyle = look ? col : (C[H.text] ?? "#ff00ff");
    ctx.fillText(hud.stage === "unaware" ? "UNSEEN" : hud.stage.toUpperCase(), tx + (look ? 16 : 0), yDet);
  }

  const D = detectTokens(art.tokens);
  if (!D) return;
  const O = D.offscreen;
  const a0 = (D.arc.startDeg * Math.PI) / 180;
  for (const { observer: o, x, y, angle } of offscreenArrows(detect.observers, frame.camera, vp, O.max, O.insetPx)) {
    const arc = arcDraw(art, detect.stages, o);
    if (!arc) continue;
    const R = O.ringPx;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = hexA(C[O.panel] ?? "#000000", O.panelAlpha);
    ctx.beginPath();
    ctx.arc(0, 0, R + 4, 0, TAU);
    ctx.fill();
    ctx.lineWidth = O.ringWidthPx;
    ctx.strokeStyle = arc.track;
    ctx.globalAlpha = D.arc.trackAlpha;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = arc.alpha;
    ctx.strokeStyle = arc.look.color;
    ctx.beginPath();
    ctx.arc(0, 0, R, a0, a0 + TAU * arc.fill);
    ctx.stroke();
    ctx.globalAlpha = 1;
    glyph(ctx, art.tokens.font, O.glyphPx, arc.look.glyph, 0, 1, arc.look.color, arc.look.solid, 1.5);
    ctx.rotate(angle);
    ctx.fillStyle = arc.look.color;
    ctx.beginPath();
    ctx.moveTo(R + 6 + O.sizePx, 0);
    ctx.lineTo(R + 6, -O.sizePx * 0.6);
    ctx.lineTo(R + 6, O.sizePx * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
