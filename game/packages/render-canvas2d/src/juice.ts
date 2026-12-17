// Feedback beats ported from the art mock (STYLE.md "Feedback beats", critic round 2 A6, A7, A16): the spotted
// vignette and camera shake, the takedown lunge and slump, the dragged body on its rope, throw arcs, landing puffs,
// pickup pops and the unlock flash. Render only: every beat is found by comparing one frame's view with the last, so no
// sim code knows about any of it.
import { hash01, tokenColor, type ArtPack, type EntityView, type ThrowView, type WorldView } from "@llmstealth/render-api";
import { rgbOf } from "./lightmap.js";

const TAU = Math.PI * 2;
const rad = (d: number) => (d * Math.PI) / 180;
const easeOut = (u: number) => 1 - (1 - u) * (1 - u);
const rgba = (hex: string, a: number) => `rgba(${rgbOf(hex).join(",")},${Math.max(0, Math.min(1, a))})`;

interface FxTokens {
  spotted?: { flashS: number; flashAlpha: number; vignetteS?: number };
  shake?: { spotted: number; s: number; hz: number };
  throw?: { apexPerTile: number; apexMax: number; liftY: number; scaleAtApex: number; shadow: string; shadowAlpha: number; shadowR: number };
  puff?: { n: number; s: number; r: number; dist: number; color: string; alpha: number };
  shards?: { color: string };
  pickup?: { s: number; grow: number; sparks: number; sparkLen: number; line: string };
  unlock?: { s: number; color: string; line: string; grow: number; flashAlpha: number };
  takedown?: { s: number; lunge: number; squash: number; puffN: number };
}

export const fxTokens = (art: ArtPack): FxTokens => (art.tokens.fx as FxTokens | undefined) ?? {};

interface Beat {
  k: "puff" | "pop" | "unlock";
  x: number;
  y: number;
  t0: number;
  color?: string;
  sprite?: string;
  rot?: number;
  id?: number;
  n?: number;
}

interface Snap {
  x: number;
  y: number;
  rot: number;
  floor: number;
  state?: string;
  locked?: boolean;
  sprite?: string;
  edge: boolean;
}

const GRAB_S = 0.15;
const STRUGGLE_TILES = 0.02;
const HIT_STOP_S = 0.08;

const DOWN = new Set(["ko", "dead"]);
const isDown = (s?: string) => !!s && DOWN.has(s);

export class FxState {
  private map: object | undefined;
  private prev = new Map<EntityView["id"], Snap>();
  private prevThrows = new Map<ThrowView["id"], ThrowView>();
  private spotted = new Set<number>();
  private lastSpotted = -Infinity;
  beats: Beat[] = [];
  // When each character went down, and the player's lunge toward the last one.
  readonly downAt = new Map<EntityView["id"], number>();
  lunge: { t0: number; dx: number; dy: number } | undefined;
  spotAt = -Infinity;
  // Rope end of each dragged body.
  private trail = new Map<EntityView["id"], { x: number; y: number }>();
  // The takedown hold under way (critic A3-6): who is held, how far along, and since when.
  hold: { target: EntityView["id"]; u: number; t0: number } | undefined;

  update(view: WorldView, time: number, art: ArtPack): void {
    if (view.map !== this.map) {
      this.map = view.map;
      this.prev.clear();
      this.prevThrows.clear();
      this.spotted.clear();
      this.beats = [];
      this.downAt.clear();
      this.trail.clear();
      this.lunge = undefined;
      this.spotAt = -Infinity;
    }
    const F = fxTokens(art);
    const floor = view.floor ?? view.map.floors[0]?.id;
    const now = new Set<number>();
    for (const o of view.detect?.observers ?? []) {
      if (o.meter < 1 || o.down) continue;
      now.add(o.id);
      if (!this.spotted.has(o.id)) this.spotAt = time;
    }
    this.spotted = now;
    if (now.size) this.lastSpotted = time;
    const player = view.entities.find((e) => e.sprite?.startsWith("player") && !isDown(e.state));
    const h = player?.hold;
    if (!h) this.hold = undefined;
    else if (this.hold?.target !== h.target) this.hold = { target: h.target, u: h.u, t0: time };
    else this.hold.u = h.u;
    const seen = new Set<number>();
    for (const e of view.entities) {
      seen.add(e.id);
      const p = this.prev.get(e.id);
      if (p && p.floor === e.floor) {
        if (!isDown(p.state) && isDown(e.state) && art.entries.get(e.sprite ?? "")?.category === "character") {
          this.downAt.set(e.id, time);
          this.beats.push({ k: "puff", x: e.x, y: e.y, t0: time + HIT_STOP_S, n: F.takedown?.puffN ?? 6 });
          if (player && Math.hypot(player.x - e.x, player.y - e.y) < 1.6) {
            const d = Math.hypot(e.x - player.x, e.y - player.y) || 1;
            this.lunge = { t0: time + HIT_STOP_S, dx: (e.x - player.x) / d, dy: (e.y - player.y) / d };
          }
        }
        if (p.locked && e.locked === false) this.beats.push({ k: "unlock", x: e.x, y: e.y, t0: time });
      }
      this.prev.set(e.id, { x: e.x, y: e.y, rot: e.rot, floor: e.floor, ...(e.state !== undefined ? { state: e.state } : {}), ...(e.locked !== undefined ? { locked: e.locked } : {}), ...(e.sprite !== undefined ? { sprite: e.sprite } : {}), edge: !!e.edge });
    }
    // Taken items: an interactable that was on this floor near the player last frame and is gone now.
    for (const [id, p] of this.prev) {
      if (seen.has(id)) continue;
      this.prev.delete(id);
      const entry = p.sprite ? art.entries.get(p.sprite) : undefined;
      if (!entry || p.edge || p.floor !== floor || entry.category === "character" || entry.category === "structure") continue;
      if (!entry.tags.includes(art.tokens.draw.overLightTag)) continue;
      if (player && Math.hypot(player.x - p.x, player.y - p.y) > 2) continue;
      this.beats.push({ k: "pop", x: p.x, y: p.y, t0: time, sprite: p.sprite!, rot: p.rot, id });
    }
    const throws = new Map((view.throws ?? []).map((t) => [t.id, t]));
    for (const [id, t] of this.prevThrows) {
      if (throws.has(id)) continue;
      const breaks = art.entries.get(`${t.item}.basic`)?.tags.includes("breaks");
      this.beats.push({ k: "puff", x: t.x1, y: t.y1, t0: time, ...(breaks && F.shards ? { color: F.shards.color } : {}) });
    }
    this.prevThrows = throws;
    const life = Math.max(F.puff?.s ?? 0.4, F.pickup?.s ?? 0.3, F.unlock?.s ?? 0.45, 0.5);
    this.beats = this.beats.filter((b) => time - b.t0 < life);
    for (const id of this.downAt.keys()) if (!seen.has(id)) this.downAt.delete(id);
  }

  // 0..1 of the spotted edge tint: a short flash on each new spot settling to the steady level, held while any observer
  // has the player spotted, fading out after. Reduced motion: the steady tint only.
  vignette(art: ArtPack, time: number, reduced: boolean): number {
    const S = (art.tokens.detect as { spotted?: { vignetteAlpha?: number } } | undefined)?.spotted;
    const F = fxTokens(art).spotted;
    const steady = S?.vignetteAlpha ?? 0.18;
    const fade = 0.4;
    const held = this.spotted.size ? 1 : Math.max(0, 1 - (time - this.lastSpotted) / fade);
    const flash = !reduced && F ? F.flashAlpha * Math.max(0, 1 - (time - this.spotAt) / F.flashS) : 0;
    return Math.max(steady * held, flash);
  }

  // Camera shake in tiles: two off-ratio sines decaying over shake.s after a spot. Reduced motion: none.
  shake(art: ArtPack, time: number, reduced: boolean): { x: number; y: number } {
    const K = fxTokens(art).shake;
    const t = time - this.spotAt;
    if (!K || reduced || !(t >= 0 && t < K.s)) return { x: 0, y: 0 };
    const d = K.spotted * (1 - t / K.s);
    return { x: d * Math.sin(TAU * K.hz * t), y: d * Math.cos(TAU * K.hz * 1.37 * t) };
  }

  // Offset of the player figure toward the body it just took down: out and back over takedown.s.
  lungeOffset(art: ArtPack, time: number, reduced: boolean): { x: number; y: number } {
    const T = fxTokens(art).takedown;
    const L = this.lunge;
    if (!T || !L || reduced) return { x: 0, y: 0 };
    const u = (time - L.t0) / T.s;
    if (!(u >= 0 && u < 1)) return { x: 0, y: 0 };
    const k = T.lunge * Math.sin(Math.PI * u);
    return { x: L.dx * k, y: L.dy * k };
  }

  // 0..1 of the grab pose: the arms reach round the target over grabS once a takedown hold starts.
  grabU(time: number): number | undefined {
    if (!this.hold) return undefined;
    return Math.min(1, (time - this.hold.t0) / GRAB_S);
  }

  // The held target's shake, growing with the hold. Reduced motion: none.
  struggle(id: EntityView["id"], time: number, reduced: boolean): { x: number; y: number } {
    const H = this.hold;
    if (!H || H.target !== id || reduced) return { x: 0, y: 0 };
    const a = STRUGGLE_TILES * (0.3 + 0.7 * H.u);
    return { x: a * Math.sin(TAU * 17 * time), y: a * Math.cos(TAU * 13 * time) };
  }

  // 0..1 of the slump after going down, undefined once over (or with reduced motion). The first HIT_STOP_S hold the
  // standing pose still (u < 0), so the hit lands before the drop.
  slump(art: ArtPack, id: EntityView["id"], time: number, reduced: boolean): number | undefined {
    const T = fxTokens(art).takedown;
    const t0 = this.downAt.get(id);
    if (!T || t0 === undefined || reduced) return undefined;
    const t = time - t0 - HIT_STOP_S;
    if (t < 0 && t >= -HIT_STOP_S) return t / HIT_STOP_S;
    const u = t / T.s;
    return u >= 0 && u < 1 ? u : undefined;
  }

  // Where a dragged body lies: on a rope `len` behind its carrier, pulled after it, head toward the carrier.
  ropeEnd(e: Readonly<EntityView>, len: number): { x: number; y: number; rot: number } {
    const c = e.carrier!;
    let p = this.trail.get(e.id);
    if (!p) {
      p = { x: c.x - Math.cos(rad(c.rot)) * len, y: c.y - Math.sin(rad(c.rot)) * len };
      this.trail.set(e.id, p);
    }
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d = Math.hypot(dx, dy) || 1;
    p.x = c.x + (dx / d) * len;
    p.y = c.y + (dy / d) * len;
    return { x: p.x, y: p.y, rot: (Math.atan2(c.y - p.y, c.x - p.x) * 180) / Math.PI };
  }

  dropRope(id: EntityView["id"]): void {
    this.trail.delete(id);
  }

  // Ground layer: landing and takedown puffs, motes pushed out from the point.
  drawGround(ctx: CanvasRenderingContext2D, art: ArtPack, time: number, reduced: boolean): void {
    const P = fxTokens(art).puff;
    if (!P) return;
    ctx.save();
    for (const b of this.beats) {
      if (b.k !== "puff") continue;
      const u = (time - b.t0) / P.s;
      if (!(u >= 0 && u < 1)) continue;
      ctx.fillStyle = rgba(tokenColor(art, b.color ?? P.color), P.alpha * (1 - u));
      const n = b.n ?? P.n;
      for (let i = 0; i < n; i++) {
        const r = hash01(b.x * 97 + b.y * 31 + i);
        const a = (TAU * (i + r * 0.6)) / n;
        const d = reduced ? P.dist * 0.6 : P.dist * easeOut(u) * (0.6 + 0.4 * r);
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, P.r * (1 - 0.5 * u), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Air layer: thrown items on their arc over a floor shadow, pickup pops and unlock flashes.
  drawAir(ctx: CanvasRenderingContext2D, art: ArtPack, view: WorldView, time: number, reduced: boolean): void {
    const F = fxTokens(art);
    const floor = view.floor ?? view.map.floors[0]?.id;
    const H = F.throw;
    for (const w of view.throws ?? []) {
      if (!H || w.floor !== floor) continue;
      const u = Math.max(0, Math.min(1, w.u));
      const x = w.x0 + (w.x1 - w.x0) * u;
      const y = w.y0 + (w.y1 - w.y0) * u;
      const dist = Math.hypot(w.x1 - w.x0, w.y1 - w.y0);
      const h = Math.min(H.apexMax, H.apexPerTile * dist) * 4 * u * (1 - u);
      ctx.save();
      ctx.fillStyle = rgba(tokenColor(art, H.shadow), H.shadowAlpha * (1 - h));
      ctx.beginPath();
      ctx.ellipse(x, y, H.shadowR * (1 - 0.4 * h), H.shadowR * 0.6 * (1 - 0.4 * h), 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      const icon = art.icons.get(`${w.item}.basic`);
      if (!icon || !art.drawer) continue;
      ctx.save();
      ctx.translate(x, y - h * H.liftY);
      ctx.scale(1 + h * H.scaleAtApex, 1 + h * H.scaleAtApex);
      art.drawer.drawIcon(ctx, icon, art, { x: 0, y: 0, rot: reduced ? Math.atan2(w.y1 - w.y0, w.x1 - w.x0) : u * 4 * Math.PI });
      ctx.restore();
    }
    for (const b of this.beats) {
      if (b.k === "pop" && F.pickup) {
        const P = F.pickup;
        const u = (time - b.t0) / P.s;
        if (!(u >= 0 && u < 1)) continue;
        const icon = b.sprite ? art.icons.get(b.sprite) : undefined;
        const entry = b.sprite ? art.entries.get(b.sprite) : undefined;
        const r0 = entry ? Math.hypot(entry.size[0], entry.size[1]) / 2 : 0.2;
        const gr = reduced ? 1 : 1 + P.grow * easeOut(u);
        if (icon && art.drawer) {
          ctx.save();
          ctx.translate(b.x, b.y - (reduced ? 0 : 0.15 * easeOut(u)));
          ctx.scale(gr, gr);
          art.drawer.drawIcon(ctx, icon, art, { x: 0, y: 0, rot: rad(b.rot ?? 0), alpha: 1 - u });
          ctx.restore();
        }
        if (reduced) continue;
        ctx.save();
        ctx.strokeStyle = tokenColor(art, "interactive.objective");
        ctx.lineWidth = art.tokens.lines[P.line] ?? 0.035;
        ctx.globalAlpha = 1 - u;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r0 + P.grow * easeOut(u), 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        for (let i = 0; i < P.sparks; i++) {
          const a = (TAU * i) / P.sparks + 0.3;
          const d0 = r0 + 0.1 + 0.3 * easeOut(u);
          ctx.moveTo(b.x + Math.cos(a) * d0, b.y + Math.sin(a) * d0);
          ctx.lineTo(b.x + Math.cos(a) * (d0 + P.sparkLen * (1 - u)), b.y + Math.sin(a) * (d0 + P.sparkLen * (1 - u)));
        }
        ctx.stroke();
        ctx.restore();
      } else if (b.k === "unlock" && F.unlock) {
        const U = F.unlock;
        const u = (time - b.t0) / U.s;
        if (!(u >= 0 && u < 1)) continue;
        const col = tokenColor(art, U.color);
        ctx.save();
        ctx.fillStyle = col;
        ctx.strokeStyle = col;
        ctx.lineWidth = art.tokens.lines[U.line] ?? 0.05;
        ctx.globalAlpha = U.flashAlpha * Math.max(0, 1 - u * 3);
        ctx.beginPath();
        ctx.arc(b.x, b.y, 0.3, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1 - u;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 0.2 + U.grow * (reduced ? 0.5 : easeOut(u)), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}
