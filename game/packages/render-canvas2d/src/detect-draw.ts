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
import type { CanvasFactory } from "./floor-texture.js";

const TAU = Math.PI * 2;

export const hexA = (hex: string, a: number): string => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  return m ? `rgba(${parseInt(m[1]!, 16)},${parseInt(m[2]!, 16)},${parseInt(m[3]!, 16)},${a})` : hex;
};

// Sight blockers for cones, rebuilt only when a door or a tall solid changes, and the spotted pulse clock per observer.
export class DetectCache {
  private scope: { map: object; floor: number; key: string } | null = null;
  private segs: Segment[] = [];
  builds = 0;
  readonly spottedAt = new Map<EntityView["id"], number>();

  // Kept so callers that pass a canvas factory still compile; cones are drawn straight onto the frame now.
  constructor(_makeCanvas?: CanvasFactory) {}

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
}

const coneColor = (art: ArtPack, kind: string, stage: string): string => {
  const C = art.tokens.colors;
  return (stage === "spotted" ? C["cone.alert"] : C[`cone.${kind}`]) ?? C["cone.guard"] ?? "#ff00ff";
};

// tokens.cone: the art pack's soft-cone profile (feel mock coneLayer()). Only the radial profile is used now.
interface ConeTokens {
  fadeIn: number;
  fadeStart: number;
  stops: number;
}

const ease = (x: number) => x * x * (3 - 2 * x);
// Same profile as ArtSymbol.coneRadial, used when the pack's drawer does not provide it.
const radialOf = (C: ConeTokens, u: number) => (u <= 0 || u >= 1 ? 0 : u < C.fadeIn ? ease(u / C.fadeIn) : u > C.fadeStart ? ease((1 - u) / (1 - C.fadeStart)) : 1);

function path(c: CanvasRenderingContext2D, pts: readonly number[]): void {
  for (let i = 0; i < pts.length; i += 2) (i ? c.lineTo(pts[i]!, pts[i + 1]!) : c.moveTo(pts[i]!, pts[i + 1]!));
  c.closePath();
}

// Two crisp sight polygons per observer, both cast against the same sight blockers the sim uses (walls, closed doors,
// tall props), straight onto the frame at full resolution, so no blur or low-res layer can carry a cone through a wall:
// - the far cone: where it sees a lit player (cut back by the light rule), radial fade from tokens.cone, thin outline;
// - the near band: rangeFloor of the range, where it sees even in full dark, filled a little stronger.
export function drawCones(api: Canvas2DApi, detect: DetectView, floorId: number, segs: readonly Segment[], _cache: DetectCache): void {
  const { ctx, art } = api;
  const K = art.tokens.cone as ConeTokens | undefined;
  const cones = detect.observers.filter((o) => o.active && o.floor === floorId);
  if (!K || !cones.length) return;
  const radial = (u: number) => art.drawer?.coneRadial?.(K, u) ?? radialOf(K, u);
  const strength = (art.tokens.light as unknown as { cone?: number }).cone ?? 0.5;
  const hair = art.tokens.lines["hair"] ?? 0.02;
  ctx.save();
  for (const o of cones) {
    const rgb = rgbOf(coneColor(art, o.kind, o.stage)).join(",");
    const far = conePolygon(o, segs, detect.lightField);
    const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.range);
    // The fade-in at the eye is skipped: a cone that starts invisible reads as detached from its guard.
    for (let i = 0; i <= K.stops; i++) {
      const u = i / K.stops;
      g.addColorStop(u, `rgba(${rgb},${strength * (u < K.fadeIn ? 1 : radial(u))})`);
    }
    ctx.beginPath();
    path(ctx, far);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = `rgba(${rgb},${Math.min(1, strength * 1.4)})`;
    ctx.lineWidth = hair;
    ctx.lineJoin = "round";
    ctx.stroke();
    if (o.rangeFloor > 0 && o.rangeFloor < 1) {
      const near = conePolygon({ ...o, range: o.range * o.rangeFloor }, segs);
      ctx.beginPath();
      path(ctx, near);
      ctx.fillStyle = `rgba(${rgb},${strength * 0.45})`;
      ctx.fill();
    }
  }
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
// Accessibility review (team/qa/ACCESSIBILITY.md): HUD text at least this size at 1080p.
const HUD_TEXT_PX = 18;

export function drawHud(api: Canvas2DApi, detect: DetectView): void {
  const { ctx, art, frame, vp } = api;
  const C = art.tokens.colors;
  const H = (art.tokens.hud as { lightMeter?: LightMeterTokens } | undefined)?.lightMeter;
  const hud = detect.hud;
  if (H && hud) {
    // Readable from the couch: the whole panel scales so its text is HUD_TEXT_PX at a 1080 px tall window, and never
    // drops below the pack's own size on small windows.
    const k = Math.max(1, (HUD_TEXT_PX / H.textSize) * (vp.h / 1080));
    ctx.save();
    ctx.translate(0, vp.h);
    ctx.scale(k, k);
    const step = H.segW + H.segGap;
    const rowH = Math.max(H.segH, H.textSize) + 12;
    // The panel's left padding is 10, so the margin must cover it or the panel starts off-screen.
    const x = Math.max(H.margin, 10) + 6;
    const yLight = -H.margin - rowH / 2;
    const yDet = yLight - rowH;
    ctx.font = art.tokens.font.replace("{size}", String(H.textSize));
    const words = Math.max(...["LIGHT  DARK", "LIGHT  DIM", "LIGHT  LIT", "SUSPICIOUS  ", "ALERTING  "].map((w) => ctx.measureText(w)?.width || 150));
    const panelW = H.segments * step + 10 + words + 16;
    ctx.fillStyle = hexA(C[H.panel] ?? "#000000", H.panelAlpha);
    ctx.fillRect(x - 10, yDet - rowH / 2, panelW + 20, rowH * 2);
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const lit = Math.ceil(hud.light * H.segments - 0.01);
    for (let i = 0; i < H.segments; i++) {
      ctx.fillStyle = C[i < lit ? H.on : H.off] ?? "#ff00ff";
      ctx.fillRect(x + i * step, yLight - H.segH / 2, H.segW, H.segH);
    }
    ctx.fillStyle = C[hud.band === "dark" ? H.textHidden : H.text] ?? "#ff00ff";
    ctx.fillText(`LIGHT  ${H.labels[hud.band] ?? hud.band.toUpperCase()}`, x + H.segments * step + 10, yLight);

    // Never colour alone: glyph + word + pip count all carry the stage.
    const look = stageLook(art, detect.stages, hud.stage, hud.meter);
    const col = look?.color ?? C[H.text] ?? "#ff00ff";
    const pip = H.segH;
    for (let i = 0; i < hud.maxPips; i++) {
      const px = x + i * (pip + H.segGap);
      ctx.lineWidth = 1.5;
      // Empty pips in the HUD's dim text colour: the pack's line colour is under 3:1 on the panel.
      ctx.strokeStyle = i < hud.pips ? col : (C["hud.textDim"] ?? C["text.dim"] ?? "#ff00ff");
      ctx.strokeRect(px + 0.75, yDet - pip / 2 + 0.75, pip - 1.5, pip - 1.5);
      if (i < hud.pips) {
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
    ctx.restore();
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
