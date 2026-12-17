// Art polish ported from packs/art/STYLE.md: contact shadows, floor-stencil labels, the character walk cycle with the
// head and body split, down poses, door swing and light flicker-on. Render only: nothing here feeds the sim.
import { blockerKey, lightAtField, tokenColor, type ArtPack, type EntityView, type LightField, type WorldView } from "@llmstealth/render-api";
import type { FloorData } from "@llmstealth/schema";
import { MAX_TEXTURE_PX, type CanvasFactory, type OffscreenSurface } from "./floor-texture.js";
import { edgeSolidRect, type FloorGeometry, type Rect } from "./scene.js";

const rad = (d: number) => (d * Math.PI) / 180;
const TAU = Math.PI * 2;

// ---------- contact shadows (tokens.shadow.contact) ----------

interface ShadowClass {
  alpha: number;
  spread: number;
  blur: number;
}

export interface ContactTokens {
  color: string;
  pxPerTile: number;
  heightTag: { tall: string; low: string; flat: string };
  byHeight: { flat: ShadowClass; low: ShadowClass; tall: ShadowClass };
  wallFoot: { alpha: number; width: number; blur: number; windows: boolean; doorGaps: string };
  character: { alpha: number; radius: number; core: number; drone: number };
  litReduce: number;
  maxAlpha: number;
}

export const contactTokens = (art: ArtPack): ContactTokens | undefined => (art.tokens.shadow as { contact?: ContactTokens } | undefined)?.contact;

export type HeightClass = "flat" | "low" | "tall";

// From the icon's tags; untagged props and characters get none.
export function heightClass(art: ArtPack, sprite: string | undefined): HeightClass | undefined {
  const C = contactTokens(art);
  const entry = sprite ? art.entries.get(sprite) : undefined;
  if (!C || !entry || entry.category === "character" || entry.category === "structure") return undefined;
  if (entry.tags.includes(C.heightTag.tall)) return "tall";
  if (entry.tags.includes(C.heightTag.low)) return "low";
  return entry.tags.includes(C.heightTag.flat) ? "flat" : undefined;
}

interface Shape {
  kind: "box";
  x: number;
  y: number;
  rot: number;
  w: number;
  h: number;
}

function shapesOf(view: WorldView, floor: number, art: ArtPack): Record<"low" | "tall", Shape[]> {
  const out: Record<"low" | "tall", Shape[]> = { low: [], tall: [] };
  for (const e of view.entities) {
    if (e.floor !== floor) continue;
    const cls = heightClass(art, e.sprite);
    if (cls !== "low" && cls !== "tall") continue;
    if (e.edge) {
      const [x, y, w, h] = edgeSolidRect(e.edge, art.tokens);
      out[cls].push({ kind: "box", x: x + w / 2, y: y + h / 2, rot: 0, w, h });
      continue;
    }
    const box = art.entries.get(e.sprite!)?.body?.box;
    if (!box) continue;
    out[cls].push({ kind: "box", x: e.x, y: e.y, rot: e.rot, w: box[0], h: box[1] });
  }
  return out;
}

// Door gaps keep plain floor: the clear span between the jambs, across the whole wall foot.
function doorGaps(view: WorldView, floor: number, art: ArtPack, across: number): Rect[] {
  const ext = art.tokens.scale.wall.endExtend;
  const out: Rect[] = [];
  for (const e of view.entities) {
    if (e.floor !== floor || !e.edge || art.entries.get(e.sprite ?? "")?.category !== "structure") continue;
    const g = e.edge;
    out.push(g.axis === "h" ? [g.x + ext, g.y - across, g.len - 2 * ext, 2 * across] : [g.x - across, g.y + ext, 2 * across, g.len - 2 * ext]);
  }
  return out;
}

// Baked once per map and floor at pxPerTile; the light reduction is rebaked only when the light grid or a blocker
// changes. Per frame it is one drawImage plus one radial gradient per character.
export class ContactShadows {
  builds = 0;
  private key = "";
  private surf: { map: object; floor: number; ppt: number; acc: OffscreenSurface; tmp: OffscreenSurface; out: OffscreenSurface } | null = null;

  constructor(private readonly makeCanvas?: CanvasFactory) {}

  layer(view: WorldView, geo: FloorGeometry, art: ArtPack): { canvas: CanvasImageSource; w: number; h: number } | undefined {
    const C = contactTokens(art);
    if (!C || !this.makeCanvas) return undefined;
    const floor = geo.floor.id;
    const { w, h } = geo.size;
    const field = view.detect?.lightField;
    let key = `${blockerKey(view.entities, floor)}|${field ? (this.fieldIds.get(field) ?? this.idFor(field)) : 0}|`;
    for (const e of view.entities) if (e.floor === floor && !e.edge && heightClass(art, e.sprite)) key += `${e.id}:${e.x},${e.y},${e.rot};`;
    const s0 = this.surf;
    if (s0 && s0.map === view.map && s0.floor === floor && key === this.key) return { canvas: s0.out.canvas, w, h };
    const ppt = Math.max(1, Math.min(C.pxPerTile, Math.floor(MAX_TEXTURE_PX / Math.max(w, h))));
    let s = s0;
    if (!s || s.map !== view.map || s.floor !== floor || s.ppt !== ppt) {
      const mk = (readback = false) => this.makeCanvas!(w * ppt, h * ppt, readback ? { readback } : undefined);
      const [acc, tmp, out] = [mk(true), mk(), mk()];
      if (!acc || !tmp || !out) return undefined;
      s = this.surf = { map: view.map, floor, ppt, acc, tmp, out };
    }
    this.bake(s, view, geo, art, C, field);
    this.key = key;
    this.builds++;
    return { canvas: s.out.canvas, w, h };
  }

  private fieldIds = new WeakMap<LightField, number>();
  private nextId = 1;
  private idFor(f: LightField): number {
    const id = this.nextId++;
    this.fieldIds.set(f, id);
    return id;
  }

  // Each class is one grey path (touching desks never double up), blurred, then merged with "lighten" so classes take
  // the per-pixel maximum; the grey becomes the ink's alpha in the last pass.
  private bake(s: NonNullable<ContactShadows["surf"]>, view: WorldView, geo: FloorGeometry, art: ArtPack, C: ContactTokens, field: LightField | undefined): void {
    const { w, h } = geo.size;
    const pw = w * s.ppt;
    const ph = h * s.ppt;
    const A = s.acc.ctx;
    A.setTransform(1, 0, 0, 1, 0, 0);
    A.globalCompositeOperation = "source-over";
    A.fillStyle = "#000";
    A.fillRect(0, 0, pw, ph);
    const grey = (a: number) => {
      const v = Math.round(255 * Math.min(1, a));
      return `rgb(${v},${v},${v})`;
    };
    const pass = (blur: number, alpha: number, draw: (c: CanvasRenderingContext2D) => void) => {
      if (alpha <= 0) return;
      const T = s.tmp.ctx;
      T.setTransform(1, 0, 0, 1, 0, 0);
      T.filter = "none";
      T.fillStyle = "#000";
      T.fillRect(0, 0, pw, ph);
      T.setTransform(s.ppt, 0, 0, s.ppt, 0, 0);
      T.fillStyle = grey(alpha);
      T.strokeStyle = grey(alpha);
      draw(T);
      A.globalCompositeOperation = "lighten";
      // The canvas blur is a gaussian sigma in px: blur (tiles) x pxPerTile, as STYLE.md specifies.
      A.filter = blur > 0 ? `blur(${blur * s.ppt}px)` : "none";
      A.drawImage(s.tmp.canvas, 0, 0);
      A.filter = "none";
      A.globalCompositeOperation = "source-over";
    };
    const shapes = shapesOf(view, geo.floor.id, art);
    for (const cls of ["low", "tall"] as const) {
      const K = C.byHeight[cls];
      pass(K.blur, K.alpha, (c) => {
        c.beginPath();
        for (const b of shapes[cls]) {
          const cos = Math.cos(rad(b.rot));
          const sin = Math.sin(rad(b.rot));
          const hw = b.w / 2 + K.spread;
          const hh = b.h / 2 + K.spread;
          const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [b.x + x! * cos - y! * sin, b.y + x! * sin + y! * cos]);
          pts.forEach(([x, y], i) => (i ? c.lineTo(x!, y!) : c.moveTo(x!, y!)));
          c.closePath();
        }
        c.fill();
      });
    }
    const F = C.wallFoot;
    pass(F.blur, F.alpha, (c) => {
      c.beginPath();
      for (const { rect: [x, y, bw, bh], axis, blocks } of geo.edgeBands) {
        if (blocks === "move" && !F.windows) continue;
        if (axis === "h") c.rect(x, y - F.width, bw, bh + 2 * F.width);
        else c.rect(x - F.width, y, bw + 2 * F.width, bh);
      }
      for (const [x, y, bw, bh] of geo.blocks) c.rect(x - F.width, y - F.width, bw + 2 * F.width, bh + 2 * F.width);
      c.fill();
      c.lineCap = "round";
      for (const wl of geo.walls) {
        c.lineWidth = wl.width + 2 * F.width;
        c.beginPath();
        for (let i = 0; i < wl.pts.length; i += 2) (i ? c.lineTo(wl.pts[i]!, wl.pts[i + 1]!) : c.moveTo(wl.pts[i]!, wl.pts[i + 1]!));
        c.stroke();
      }
    });
    A.setTransform(s.ppt, 0, 0, s.ppt, 0, 0);
    A.fillStyle = "#000";
    for (const r of doorGaps(view, geo.floor.id, art, F.width + art.tokens.scale.wall.thickness)) A.fillRect(...r);
    A.setTransform(1, 0, 0, 1, 0, 0);
    // A context without pixel access (the recording test context) bakes nothing.
    const img = typeof A.getImageData === "function" ? A.getImageData(0, 0, pw, ph) : undefined;
    if (!img?.data) return;
    const [ir, ig, ib] = rgbHex(tokenColor(art, C.color));
    const d = img.data;
    for (let py = 0; py < ph; py++) {
      for (let px = 0; px < pw; px++) {
        const i = (py * pw + px) * 4;
        const v = d[i]! / 255;
        if (v <= 0) {
          d[i + 3] = 0;
          continue;
        }
        const light = field ? lightAtField(field, (px + 0.5) / s.ppt, (py + 0.5) / s.ppt) : 0;
        const a = Math.min(C.maxAlpha, v * (1 - C.litReduce * light));
        d[i] = ir;
        d[i + 1] = ig;
        d[i + 2] = ib;
        d[i + 3] = Math.round(255 * a);
      }
    }
    s.out.ctx.putImageData(img, 0, 0);
  }
}

function rgbHex(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : [0, 0, 0];
}

// A soft round shadow under each standing character, weaker where the sim's light is.
export function drawCharacterShadows(ctx: CanvasRenderingContext2D, art: ArtPack, chars: readonly Readonly<EntityView>[], field: LightField | undefined): void {
  const C = contactTokens(art);
  if (!C) return;
  const ink = rgbHex(tokenColor(art, C.color)).join(",");
  for (const e of chars) {
    if (e.state === "ko" || e.state === "dead") continue;
    const R = markerRadius(art, e) * C.character.radius * (e.state === "crouch" || e.state === "hiddenCrouch" ? 0.75 : 1);
    const light = field ? lightAtField(field, e.x, e.y) : 0;
    const drone = e.sprite?.startsWith("drone") ? C.character.drone : 1;
    const a = Math.min(C.maxAlpha, C.character.alpha * drone * (1 - C.litReduce * light));
    const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, R);
    g.addColorStop(0, `rgba(${ink},${a})`);
    g.addColorStop(C.character.core, `rgba(${ink},${a})`);
    g.addColorStop(1, `rgba(${ink},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(e.x, e.y, R, 0, TAU);
    ctx.fill();
  }
}

export function markerRadius(art: ArtPack, e: Pick<EntityView, "sprite">): number {
  const S = art.tokens.scale as unknown as { player: { markerRadius?: number; collisionRadius: number }; npc: { markerRadius?: number; collisionRadius: number } };
  const k = e.sprite?.startsWith("player") ? S.player : S.npc;
  return k.markerRadius ?? k.collisionRadius;
}

// ---------- floor-stencil labels (tokens.label) ----------

export interface LabelSpot {
  text: string;
  // Bottom-left of the text, tiles.
  x: number;
  y: number;
}

interface LabelTokens {
  size: number;
  color: string;
  case: "upper" | "asis";
  inset: [number, number];
  stencil?: { alpha: number; pad: number; clear: number; step: number };
}

// Monospace-ish width estimate: placement runs before any canvas measures text.
const CHAR_W = 0.62;
const DOOR_CLEAR = 0.9;

// One name per zone (pieces of an L-room share it, " (n)" dropped): the free spot nearest the bottom-left inset of the
// biggest piece first, off blocks and void, on a `step` grid, at least `pad` from the room edge, clear of every prop's icon box grown by
// `clear`, of door gaps and of the spawn. No free spot: no name.
export function placeLabels(floor: Readonly<FloorData>, entities: readonly Readonly<EntityView>[], art: ArtPack, solid: readonly Rect[] = []): LabelSpot[] {
  const L = art.tokens.label as unknown as LabelTokens;
  const S = L.stencil ?? { alpha: 1, pad: 0.3, clear: 0.12, step: 0.25 };
  const groups = new Map<string, Rect[]>();
  const add = (name: string, r: { x: number; y: number; w: number; h: number }) => {
    // " (2)" numbers pieces of one zone; any other "(...)" is an editor note such as "(OVAL)" (critic A11).
    const n = name.replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (!n) return;
    let g = groups.get(n);
    if (!g) groups.set(n, (g = []));
    g.push([r.x, r.y, r.w, r.h]);
  };
  if (floor.zones?.length) for (const z of floor.zones) for (const r of z.rects) add(z.name ?? z.id, r);
  else for (const r of floor.rooms) if (r.label) add(r.label, r.rect);
  // Blocks and void cells inside a zone's bounding rects (shaped rooms) are mass, not floor.
  const boxes: Rect[] = [...solid];
  const holes: { x: number; y: number; r: number }[] = [];
  for (const e of entities) {
    if (e.floor !== floor.id) continue;
    const entry = e.sprite ? art.entries.get(e.sprite) : undefined;
    if (e.edge) {
      if (entry?.category === "structure") holes.push({ x: e.x, y: e.y, r: DOOR_CLEAR });
      continue;
    }
    if (entry?.id === "player.spawn" || entry?.category === "character") {
      holes.push({ x: e.x, y: e.y, r: 0.6 });
      if (entry?.category === "character") continue;
    }
    const [sw, sh] = entry?.size ?? [1, 1];
    const swap = Math.abs(e.rot % 180) === 90;
    const w = (swap ? sh : sw) / 2 + S.clear;
    const h = (swap ? sw : sh) / 2 + S.clear;
    boxes.push([e.x - w, e.y - h, 2 * w, 2 * h]);
  }
  const hit = (x: number, y: number, w: number, h: number) =>
    boxes.some(([bx, by, bw, bh]) => x < bx + bw && x + w > bx && y < by + bh && y + h > by) ||
    holes.some((c) => Math.hypot(Math.max(x - c.x, 0, c.x - (x + w)), Math.max(y - c.y, 0, c.y - (y + h))) < c.r);
  const out: LabelSpot[] = [];
  for (const [name, rects] of groups) {
    const text = L.case === "upper" ? name.toUpperCase() : name;
    const tw = text.length * L.size * CHAR_W;
    const th = L.size;
    const sorted = [...rects].sort((a, b) => b[2] * b[3] - a[2] * a[3]);
    let spot: LabelSpot | undefined;
    for (const [rx, ry, rw, rh] of sorted) {
      const want = { x: rx + L.inset[0], y: ry + rh - L.inset[1] + th };
      const cands: { x: number; y: number; d: number }[] = [];
      for (let x = rx + S.pad; x + tw <= rx + rw - S.pad + 1e-9; x += S.step) {
        for (let y = ry + S.pad + th; y <= ry + rh - S.pad + 1e-9; y += S.step) cands.push({ x, y, d: Math.hypot(x - want.x, y - want.y) });
      }
      cands.sort((a, b) => a.d - b.d);
      const c = cands.find((p) => !hit(p.x, p.y - th, tw, th));
      if (c) {
        spot = { text, x: c.x, y: c.y };
        break;
      }
    }
    if (spot) out.push(spot);
  }
  return out;
}

// ---------- characters: stride walk cycle, head and body split, down poses ----------

export interface MotionTokens {
  turn: { npcMaxDegS: number; npcRate: number; playerMaxDegS: number; playerRate: number; headMaxDeg: number };
  gait: { walkTilesS: number; runTilesS: number; speedRate: number; crouchTilesS: number };
  stride: { tiles: number };
  walk: { bob: number; swayDeg: number; footAlong: number; footAcross: number; footR: number; footAlpha: number };
  run: { bob: number; swayDeg: number; lean: number; stretch: number };
  crouch: { bob: number; swayDeg: number; footAlong: number };
  idle: { breathHz: number; breathAmp: number };
  shoulders: { spanDeg: number; line: string; alpha: number; offsetDeg: number; r: number };
  alert: { scale: number; offsetDeg: number };
  down: { torso: [number, number]; torsoX: number; headR: number; headX: number; line: string; markLine: string; markAlpha: number };
}

export const motionTokens = (art: ArtPack): MotionTokens | undefined => art.tokens.motion as MotionTokens | undefined;

export interface CharMotion {
  x: number;
  y: number;
  t: number;
  // Radians of stride; one footfall per pi.
  phase: number;
  speed: number;
  // Body (torso) angle, degrees; the head is EntityView.rot.
  body: number;
}

const wrap180 = (d: number) => ((((d % 360) + 540) % 360) - 180);

// Per character, advanced by distance actually moved so feet never skate; body turns toward the walk direction,
// eased and capped, and never more than headMaxDeg from the head, so the cone (head) leads and the torso follows.
export class MotionCache {
  private m = new Map<EntityView["id"], CharMotion>();

  step(e: Readonly<EntityView>, time: number, M: MotionTokens): CharMotion {
    let s = this.m.get(e.id);
    if (!s || time < s.t || time - s.t > 1) {
      s = { x: e.x, y: e.y, t: time, phase: 0, speed: 0, body: e.rot };
      this.m.set(e.id, s);
      return s;
    }
    const dt = time - s.t;
    const dx = e.x - s.x;
    const dy = e.y - s.y;
    const dist = Math.hypot(dx, dy);
    const k = 1 - Math.exp(-M.gait.speedRate * dt);
    s.speed += ((dt > 0 ? dist / dt : 0) - s.speed) * k;
    s.phase += (dist / M.stride.tiles) * Math.PI;
    const player = e.sprite?.startsWith("player");
    const rate = player ? M.turn.playerRate : M.turn.npcRate;
    const maxS = player ? M.turn.playerMaxDegS : M.turn.npcMaxDegS;
    const target = dist > 1e-4 ? (Math.atan2(dy, dx) * 180) / Math.PI : e.rot;
    const diff = wrap180(target - s.body);
    const turn = Math.max(-maxS * dt, Math.min(maxS * dt, diff * (1 - Math.exp(-rate * dt))));
    s.body = wrap180(s.body + turn);
    const lag = wrap180(s.body - e.rot);
    if (Math.abs(lag) > M.turn.headMaxDeg) s.body = wrap180(e.rot + Math.sign(lag) * M.turn.headMaxDeg);
    s.x = e.x;
    s.y = e.y;
    s.t = time;
    return s;
  }

  prune(alive: ReadonlySet<EntityView["id"]>): void {
    for (const id of this.m.keys()) if (!alive.has(id)) this.m.delete(id);
  }
}

export interface CharPose {
  scale: number;
  // Shoulder arc centres either side of the body, degrees from the body angle.
  shoulderDeg: number;
  sway: number;
  feet: { along: number; across: number }[] | null;
  lean: number;
}

// Gait weight w = speed / walk speed; reduced motion keeps only the shoulders (information), no bob, sway or feet.
export function charPose(M: MotionTokens, s: CharMotion, state: string | undefined, time: number, seed: number, reduced: boolean): CharPose {
  const crouch = state === "crouch";
  const walkS = crouch ? M.gait.crouchTilesS : M.gait.walkTilesS;
  const w = Math.min(1.8, s.speed / walkS);
  const r = Math.max(0, Math.min(1, (s.speed - M.gait.walkTilesS) / Math.max(1e-6, M.gait.runTilesS - M.gait.walkTilesS)));
  const alert = state === "alert";
  const shoulderDeg = alert ? M.alert.offsetDeg : M.shoulders.offsetDeg;
  const base = alert ? M.alert.scale : 1;
  if (reduced) return { scale: base, shoulderDeg, sway: 0, feet: null, lean: 0 };
  const bob = crouch ? M.crouch.bob : M.walk.bob + (M.run.bob - M.walk.bob) * r;
  const swayDeg = crouch ? M.crouch.swayDeg : M.walk.swayDeg + (M.run.swayDeg - M.walk.swayDeg) * r;
  const sp = Math.sin(s.phase);
  const breath = w < 0.05 ? M.idle.breathAmp * Math.sin(TAU * M.idle.breathHz * time + seed) : 0;
  const along = (crouch ? M.crouch.footAlong : M.walk.footAlong) * w * sp;
  return {
    scale: base * (1 + bob * Math.min(1, w) * Math.abs(sp) + breath),
    shoulderDeg,
    sway: swayDeg * Math.min(1, w) * sp,
    feet: w > 0.05 ? [{ along, across: M.walk.footAcross }, { along: -along, across: -M.walk.footAcross }] : null,
    lean: crouch ? 0 : M.run.lean * r,
  };
}

const ROLE_BY_SPRITE: [string, string][] = [
  ["player", "role.player"],
  ["guard", "role.guard"],
  ["captain", "role.captain"],
  ["civilian", "role.civilian"],
  ["drone", "role.drone"],
];

export function roleColor(art: ArtPack, e: Pick<EntityView, "sprite">): string {
  const icon = e.sprite ? art.icons.get(e.sprite) : undefined;
  const key = icon?.role ?? ROLE_BY_SPRITE.find(([k]) => e.sprite?.includes(k))?.[1] ?? "role.guard";
  return tokenColor(art, key);
}

// ---------- door swing and light flicker-on ----------

export interface Flip {
  on: boolean;
  at: number;
}

// When an on/off (or open/closed) flag last changed, by render clock; the first sighting counts as long ago.
export class FlipClock {
  private m = new Map<string, Flip>();

  see(key: string, on: boolean, time: number): Flip {
    const f = this.m.get(key);
    if (!f) {
      const n = { on, at: -Infinity };
      this.m.set(key, n);
      return n;
    }
    if (f.on !== on) {
      f.on = on;
      f.at = time;
    }
    return f;
  }
}

const easeOut = (u: number) => 1 - (1 - u) * (1 - u);

// 0 closed (leaf along the gap) .. 1 open (leaf across the floor); undefined once the swing is over.
export function doorSwing(f: Flip, time: number, swingS: number, reduced: boolean): number | undefined {
  if (reduced) return undefined;
  const u = (time - f.at) / swingS;
  if (!(u >= 0 && u < 1)) return undefined;
  return f.on ? easeOut(u) : 1 - easeOut(u);
}

// The leaf turning about the hinge, length 1 to the open leaf length, the dashed arc fading in with it.
export function drawDoorLeaf(ctx: CanvasRenderingContext2D, art: ArtPack, e: Readonly<EntityView>, open: number): void {
  const D = art.tokens.structure.door;
  const len = 1 + (D.leafLength - 1) * open;
  const a = -Math.PI / 2 * open;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(rad(e.rot));
  // The same colour as the door icon's open leaf.
  ctx.strokeStyle = tokenColor(art, "interactive.use");
  ctx.lineWidth = art.tokens.lines[D.leafLine] ?? 0.08;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-0.5, 0);
  ctx.lineTo(-0.5 + Math.cos(a) * len, Math.sin(a) * len);
  ctx.stroke();
  ctx.globalAlpha = D.arcAlpha * open;
  ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
  ctx.setLineDash(D.arcDash);
  ctx.beginPath();
  ctx.arc(-0.5, 0, len, a, 0);
  ctx.stroke();
  ctx.restore();
}

// Light switch on: the lamp stutters through fx.lightOn.steps (time, level) then holds 1; switching off is instant.
export function lightOnFactor(steps: readonly [number, number][] | undefined, f: Flip, time: number, reduced: boolean): number {
  if (!steps?.length || reduced || !f.on) return 1;
  const t = time - f.at;
  if (!(t >= 0)) return 1;
  let v = 1;
  for (const [at, level] of steps) if (t >= at) v = level;
  return t >= steps[steps.length - 1]![0] ? 1 : v;
}

// ---------- floor wear and wall trim (tokens.floors.wear, floors.trim; critic F21) ----------

interface WearTokens {
  color: string;
  alpha: number;
  doorR: number;
  pathAlpha: number;
}

interface TrimTokens {
  color: string;
  width: number;
  alpha: number;
  line: string;
  lineColor: string;
  lineAlpha: number;
}

const hexAlpha = (hex: string, a: number) => {
  const [r, g, b] = rgbHex(hex);
  return `rgba(${r},${g},${b},${a})`;
};

// Darker floor where feet go: a radial patch at every door gap and a soft lane down each corridor; then a skirting
// trim along both faces of every wall run. Drawn with the floor, under the props and the lightmap.
export function drawWearTrim(ctx: CanvasRenderingContext2D, art: ArtPack, geo: FloorGeometry, onFloor: readonly Readonly<EntityView>[]): void {
  const F = art.tokens.floors as unknown as { wear?: WearTokens; trim?: TrimTokens };
  const W = F.wear;
  if (W) {
    const wc = tokenColor(art, W.color);
    for (const e of onFloor) {
      if (!e.edge || art.entries.get(e.sprite ?? "")?.category !== "structure") continue;
      const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, W.doorR);
      g.addColorStop(0, hexAlpha(wc, W.alpha));
      g.addColorStop(1, hexAlpha(wc, 0));
      ctx.fillStyle = g;
      ctx.fillRect(e.x - W.doorR, e.y - W.doorR, 2 * W.doorR, 2 * W.doorR);
    }
    for (const a of geo.areas) {
      if (a.kind !== "corridor") continue;
      const [x, y, w, h] = a.rect;
      const hz = w >= h;
      const m = hz ? y + h / 2 : x + w / 2;
      const hw = (hz ? h : w) * 0.3;
      const g = hz ? ctx.createLinearGradient(0, m - hw, 0, m + hw) : ctx.createLinearGradient(m - hw, 0, m + hw, 0);
      g.addColorStop(0, hexAlpha(wc, 0));
      g.addColorStop(0.5, hexAlpha(wc, W.pathAlpha));
      g.addColorStop(1, hexAlpha(wc, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
    }
  }
  const T = F.trim;
  if (T) {
    const k = T.width;
    const rects = geo.edgeBands.filter((b) => b.blocks !== "move").map((b) => b.rect);
    ctx.save();
    // Critic A10: trim only on floor, never on the void side of a wall (it left light stubs in the void wedges).
    ctx.beginPath();
    for (const a of geo.areas) ctx.rect(...a.rect);
    ctx.clip();
    if (geo.voids.clip.length) {
      ctx.beginPath();
      ctx.rect(0, 0, geo.size.w, geo.size.h);
      for (const r of geo.voids.runs) ctx.rect(r[0] + r[2], r[1], -r[2], r[3]);
      ctx.clip("nonzero");
    }
    ctx.globalAlpha = T.alpha;
    ctx.fillStyle = tokenColor(art, T.color);
    for (const [x, y, w, h] of rects) ctx.fillRect(x - k, y - k, w + 2 * k, h + 2 * k);
    ctx.globalAlpha = T.lineAlpha;
    ctx.strokeStyle = tokenColor(art, T.lineColor);
    ctx.lineWidth = art.tokens.lines[T.line] ?? 0.02;
    for (const [x, y, w, h] of rects) ctx.strokeRect(x - k, y - k, w + 2 * k, h + 2 * k);
    ctx.restore();
  }
}

// ---------- figures (critic round 2 A4, A5, A6; owner Q1): arms, the lying body ----------

// A hand at each shoulder end on a short arm, swinging fore and aft with the stride (the two in opposition), drawn
// under the torso so the shoulder joint is hidden. At rest the hands hang just forward of the shoulders.
// grab (0..1): a takedown hold; the arms reach forward and close round the target's shoulders.
export function drawArms(ctx: CanvasRenderingContext2D, art: ArtPack, e: Readonly<EntityView>, body: number, pose: CharPose, scale: number, alpha: number, crouch: boolean, grab?: number): void {
  const R = markerRadius(art, e) * scale;
  const b = rad(body);
  const c = Math.cos(b);
  const n = Math.sin(b);
  const col = e.state === "hidden" ? tokenColor(art, "role.player.hidden") : roleColor(art, e);
  const ink = tokenColor(art, "char.fill");
  const rest = crouch ? 0.32 : 0.12;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  for (const [i, side] of [[0, 1], [1, -1]] as const) {
    const g = grab ?? 0;
    const swing = pose.feet && !g ? pose.feet[i]!.along * 0.55 : 0;
    const across = side * R * (crouch ? 0.72 : 0.86) * (1 - 0.35 * g);
    const along = R * (rest + swing + 1.05 * g);
    const sx = e.x - across * n;
    const sy = e.y + across * c;
    const hx = e.x + along * c - across * n;
    const hy = e.y + along * n + across * c;
    // Sleeve: an ink core under a role-tinted rim, so the arm joins the torso; the hand is a solid role dot.
    ctx.strokeStyle = col;
    ctx.globalAlpha = alpha * 0.55;
    ctx.lineWidth = R * 0.36;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = ink;
    ctx.lineWidth = R * 0.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx, hy, R * 0.16, 0, TAU);
    ctx.fillStyle = col;
    ctx.fill();
  }
  ctx.restore();
}

// Knocked out or dead, seen from above lying flat, in the standing figures' language (critic A3-7): dark fills with a
// rim in the state colour, torso capsule, legs, arms out and the head at +x; the true role as one hair across the
// shoulders (and a guard's pale cap brim), the state's cross on the head.
export function drawDownFigure(ctx: CanvasRenderingContext2D, art: ArtPack, e: Readonly<EntityView>, at: { x: number; y: number; rot: number }, scale = 1, alpha = 1): void {
  const dead = e.state === "dead";
  const role = roleColor(art, e);
  const ink = tokenColor(art, "char.fill");
  const rim = tokenColor(art, dead ? "state.dead" : "state.ko");
  const lw = art.tokens.lines.normal ?? 0.05;
  const a0 = alpha * (e.alpha ?? 1);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(rad(at.rot));
  ctx.scale(scale, scale);
  ctx.globalAlpha = a0;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const capsule = (x1: number, y1: number, x2: number, y2: number, w: number) => {
    ctx.lineWidth = w;
    ctx.strokeStyle = rim;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.lineWidth = w - 2 * lw;
    ctx.strokeStyle = ink;
    ctx.stroke();
  };
  capsule(-0.2, -0.08, -0.47, -0.13, 0.16);
  capsule(-0.2, 0.08, -0.45, 0.16, 0.16);
  capsule(0.1, -0.2, 0.0, -0.38, 0.13);
  capsule(0.1, 0.2, 0.26, 0.34, 0.13);
  ctx.fillStyle = ink;
  ctx.strokeStyle = rim;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.roundRect(-0.22, -0.25, 0.38, 0.5, 0.14);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = role;
  ctx.globalAlpha = a0 * 0.6;
  ctx.lineWidth = art.tokens.lines.thin ?? 0.035;
  ctx.beginPath();
  ctx.moveTo(0.08, -0.2);
  ctx.lineTo(0.08, 0.2);
  ctx.stroke();
  ctx.globalAlpha = a0;
  ctx.fillStyle = ink;
  ctx.strokeStyle = rim;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(0.3, 0, 0.12, 0, TAU);
  ctx.fill();
  ctx.stroke();
  if (e.sprite?.startsWith("guard") || e.sprite?.startsWith("captain")) {
    ctx.fillStyle = tokenColor(art, art.tokens.colors["char.brim"] ? "char.brim" : "state.ko");
    ctx.globalAlpha = a0 * 0.55;
    ctx.beginPath();
    ctx.roundRect(0.39, -0.1, 0.08, 0.2, 0.035);
    ctx.fill();
    ctx.globalAlpha = a0;
  }
  ctx.rotate(-rad(at.rot));
  ctx.strokeStyle = tokenColor(art, dead ? "state.alert" : "state.ko");
  ctx.lineWidth = art.tokens.lines.thin ?? 0.035;
  const hx = Math.cos(rad(at.rot)) * 0.3;
  const hy = Math.sin(rad(at.rot)) * 0.3;
  ctx.beginPath();
  ctx.moveTo(hx - 0.06, hy - 0.06);
  ctx.lineTo(hx + 0.06, hy + 0.06);
  ctx.moveTo(hx - 0.06, hy + 0.06);
  ctx.lineTo(hx + 0.06, hy - 0.06);
  ctx.stroke();
  ctx.restore();
}

// Dragging: two hair lines from the carrier's hands to the body's shoulders (STYLE motion.drag).
export function drawGrip(ctx: CanvasRenderingContext2D, art: ArtPack, carrier: { x: number; y: number; rot: number }, body: { x: number; y: number; rot: number }, alpha: number, lw: number): void {
  const R = (art.tokens.scale as unknown as { player: { markerRadius: number } }).player.markerRadius;
  const b = rad(body.rot);
  ctx.save();
  ctx.strokeStyle = tokenColor(art, "role.player");
  ctx.globalAlpha = alpha;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (const s of [1, -1]) {
    const ha = rad(carrier.rot + s * 125);
    const sx = body.x + Math.cos(b) * 0.1 - Math.sin(b) * s * 0.15;
    const sy = body.y + Math.sin(b) * 0.1 + Math.cos(b) * s * 0.15;
    ctx.moveTo(carrier.x + Math.cos(ha) * R, carrier.y + Math.sin(ha) * R);
    ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.restore();
}
