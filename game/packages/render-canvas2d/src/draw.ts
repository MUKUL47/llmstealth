import {
  SCREEN_LAYERS,
  cameraTransform,
  fitZoom,
  interactClass,
  worldToScreen,
  zoomForViewport,
  hash01,
  lightAtField,
  spriteLayer,
  tokenColor,
  type ArtPack,
  type EdgeView,
  type EntityView,
  type Frame,
  type IconDef,
  type LayerId,
  type Overlay,
  type Viewport,
  type WallChain,
} from "@llmstealth/render-api";
import { drawArcs, drawCones, drawSeenBy, drawEdgePings, drawHeard, drawHud, drawNoise, drawPeeks, heardPings } from "./detect-draw.js";
import { charPose, doorSwing, drawArms, heightClass, drawCharacterShadows, drawDoorLeaf, drawDownFigure, drawWearTrim, motionTokens } from "./polish.js";
import { fxTokens } from "./juice.js";
import { drawGrip } from "./polish.js";
import type { FloorTexture } from "./floor-texture.js";
import { lightSeed, rgbOf, type LightFrame } from "./lightmap.js";
import { coinGlint, darkStyleOf, drawBadge, drawInteractFx } from "./interactive.js";
import { edgeSolidRect, floorOf, type FloorGeometry, type GeometryCache } from "./scene.js";
import { clockFxTokens, drawClockLights, drawExhaust, drawHeadlights, drawHeavyDoor, isVehicle, vehiclePose } from "./clockfx.js";

// What an overlay and every layer drawer get. ctx is already set to tile units (CSS px for screen layers).
export interface Canvas2DApi {
  ctx: CanvasRenderingContext2D;
  art: ArtPack;
  frame: Frame;
  vp: Viewport;
  // One CSS pixel in the current units, for hairlines that must not scale with zoom.
  px: number;
}

export type Canvas2DOverlay = Overlay<Canvas2DApi>;

interface LayerInput {
  api: Canvas2DApi;
  geo: FloorGeometry;
  tex: FloorTexture | undefined;
  sprites: ReadonlyMap<LayerId, Readonly<EntityView>[]>;
  // Entities on the drawn floor, editor-only ones included: a ceiling lamp is not drawn but its light and sign are.
  onFloor: readonly Readonly<EntityView>[];
  light: LightFrame | undefined;
  cache: GeometryCache;
}

type LayerDraw = (input: LayerInput) => void;

const rad = (deg: number) => (deg * Math.PI) / 180;

const EDITOR_ONLY = "editor-only";

interface Prim {
  t: string;
  fill?: string;
  a?: number;
  [k: string]: unknown;
}

// An icon's lit parts, found by colour token so no asset id is listed here: screen strips are filled with a light.*
// colour, LEDs with emissive.ledOn, a status blink with the exit colour.
export interface EmissivePrims {
  strips: Prim[];
  leds: Prim[];
  blinks: Prim[];
}

const emissiveCache = new WeakMap<object, EmissivePrims>();

// The prims an entity is drawn with: the variant the pack picks for it, else the base prims. Bodies stay on the base.
export function variantPrims(icon: IconDef, art: ArtPack, e?: Pick<EntityView, "id" | "variant">): unknown[] {
  const k = e && art.drawer?.pickVariant ? art.drawer.pickVariant(icon, e.variant, e.id) : 0;
  return (k > 0 ? icon.variants?.[k - 1]?.prims : undefined) ?? icon.prims;
}

const variantOpts = (e: Readonly<EntityView>) => ({ entityId: e.id, ...(e.variant !== undefined ? { variant: e.variant } : {}) });

export function emissivePrims(icon: IconDef, art: ArtPack, entity?: Pick<EntityView, "id" | "variant">): EmissivePrims {
  const src = variantPrims(icon, art, entity);
  let e = emissiveCache.get(src);
  if (e) return e;
  const E = art.tokens.emissive as { ledOn: string; exitSign: { color: string } };
  e = { strips: [], leds: [], blinks: [] };
  for (const p of src as Prim[]) {
    if (typeof p.fill !== "string") continue;
    // LEDs first: since art round 1 they share light.server with the screen strips.
    if (p.fill === E.ledOn && p.t === "circle") e.leds.push(p);
    else if (p.fill.startsWith("light.")) e.strips.push(p);
    else if (p.fill === E.exitSign.color) e.blinks.push(p);
  }
  emissiveCache.set(src, e);
  return e;
}

// Missing art stays visible on purpose, so a typo in a sprite id is seen at once.
function placeholder(api: Canvas2DApi, e: Readonly<EntityView>, alpha: number): void {
  const { ctx, art } = api;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = tokenColor(art, "interactive.locked");
  ctx.lineWidth = 2 * api.px;
  ctx.setLineDash([0.2, 0.2]);
  ctx.strokeRect(e.x - 0.5, e.y - 0.5, 1, 1);
  ctx.restore();
}

interface RectPrim {
  t: string;
  fill?: string;
  stroke?: string;
}

// An edge prop (partition) is drawn as its collision band in its icon's body colours: the icon's own length is art
// size, and drawn size must equal blocking size.
function drawEdgeProp(api: Canvas2DApi, e: Readonly<EntityView>, edge: EdgeView, alpha: number): void {
  const { ctx, art } = api;
  const icon = e.sprite ? art.icons.get(e.sprite) : undefined;
  const body = (icon?.prims as RectPrim[] | undefined)?.find((p) => p.t === "rect");
  const [x, y, w, h] = edgeSolidRect(edge, art.tokens);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = tokenColor(art, body?.fill ?? "furniture.fill");
  // Wire mesh (a cage wall): a see-through band with a cross-hatch, so it never reads as a solid partition.
  const mesh = !!(e.sprite && art.entries.get(e.sprite)?.tags.includes("mesh"));
  if (mesh) {
    drawMesh(ctx, art, x, y, w, h, alpha);
    ctx.restore();
    return;
  }
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = tokenColor(art, body?.stroke ?? "furniture.line");
  ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

// A wall that light and sight pass through (art critic A4-4): a band widened to read at 1x, a 2 px steel frame on both
// faces, a diamond weave at 35%, and posts at each end and every tile.
function drawMesh(ctx: CanvasRenderingContext2D, art: ArtPack, x: number, y: number, w: number, h: number, alpha: number): void {
  const along = w >= h;
  const T = 0.16;
  const bx = along ? x : x + w / 2 - T / 2;
  const by = along ? y + h / 2 - T / 2 : y;
  const bw = along ? w : T;
  const bh = along ? T : h;
  const steel = tokenColor(art, "mat.metal.edge");
  ctx.globalAlpha = alpha * 0.25;
  ctx.fillStyle = tokenColor(art, "mat.metal.dark");
  ctx.fillRect(bx, by, bw, bh);
  ctx.save();
  ctx.beginPath();
  ctx.rect(bx, by, bw, bh);
  ctx.clip();
  ctx.globalAlpha = alpha * 0.35;
  ctx.strokeStyle = steel;
  ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
  ctx.beginPath();
  const n = Math.max(bw, bh) + T;
  for (let k = -T; k < n; k += 0.11) {
    const ox = along ? bx + k : bx;
    const oy = along ? by : by + k;
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + T, oy + T);
    ctx.moveTo(ox + T, oy);
    ctx.lineTo(ox, oy + T);
  }
  ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = alpha * 0.9;
  ctx.strokeStyle = steel;
  ctx.lineWidth = art.tokens.lines.thin ?? 0.035;
  ctx.beginPath();
  if (along) {
    ctx.moveTo(bx, by), ctx.lineTo(bx + bw, by), ctx.moveTo(bx, by + bh), ctx.lineTo(bx + bw, by + bh);
  } else {
    ctx.moveTo(bx, by), ctx.lineTo(bx, by + bh), ctx.moveTo(bx + bw, by), ctx.lineTo(bx + bw, by + bh);
  }
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = tokenColor(art, "mat.metal.graphite");
  const len = along ? bw : bh;
  const P = 0.2;
  for (let k = 0; k <= Math.round(len); k++) {
    const t = Math.min(len, k) - (k === 0 ? 0 : k >= len ? P : P / 2);
    const px = along ? bx + t : bx + bw / 2 - P / 2;
    const py = along ? by + bh / 2 - P / 2 : by + t;
    ctx.fillRect(px, py, P, P);
    ctx.strokeRect(px, py, P, P);
  }
}

// Open is solid.active false; a locked door shows the pack's locked icon only while it is shut, unless its own icon
// has a "locked" look (the vault keeps its dial).
export function doorLook(e: Readonly<EntityView>, art: ArtPack): { icon: string; state?: "open" | "locked" } {
  const D = art.tokens.structure.door;
  if (e.active === false) return { icon: e.sprite ?? D.icon, state: "open" };
  if (e.locked && e.sprite && art.icons.get(e.sprite)?.states?.locked) return { icon: e.sprite, state: "locked" };
  return { icon: e.locked ? D.lockedIcon : (e.sprite ?? D.icon) };
}

// Without the pack's drawer: the collision box as a slab, plus the leaf and swing arc from structure.door when open.
function doorFallback(api: Canvas2DApi, e: Readonly<EntityView>, edge: EdgeView, open: boolean, locked: boolean): void {
  const { ctx, art } = api;
  const D = art.tokens.structure.door;
  const [x, y, w, h] = edgeSolidRect(edge, art.tokens);
  ctx.save();
  ctx.globalAlpha = e.alpha ?? 1;
  ctx.strokeStyle = tokenColor(art, locked && !open ? "interactive.locked" : "interactive.use");
  ctx.lineWidth = art.tokens.lines.thin ?? 0.035;
  if (!open) {
    ctx.fillStyle = tokenColor(art, "door.fill");
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  } else {
    ctx.translate(e.x, e.y);
    ctx.rotate(rad(e.rot));
    ctx.lineWidth = art.tokens.lines[D.leafLine] ?? 0.08;
    ctx.beginPath();
    ctx.moveTo(-0.5, 0);
    ctx.lineTo(-0.5, -D.leafLength);
    ctx.stroke();
    ctx.globalAlpha *= D.arcAlpha;
    ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
    ctx.setLineDash(D.arcDash);
    ctx.beginPath();
    ctx.arc(-0.5, 0, D.leafLength, -Math.PI / 2, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDoor(api: Canvas2DApi, e: Readonly<EntityView>, edge: EdgeView, cache?: GeometryCache): void {
  const { ctx, art, frame } = api;
  if (cache && drawHeavyDoor(api, e, cache.doors)) {
    if (e.locked && e.active !== false) padlock(ctx, art, e.x, e.y);
    return;
  }
  // Gameplay flips at once; the leaf turns about the hinge over fx.door.swingS (ease out). Reduced motion: no swing.
  if (cache) {
    const swingS = (art.tokens.fx as { door?: { swingS: number } } | undefined)?.door?.swingS ?? 0.22;
    const u = doorSwing(cache.doors.see(`d${e.id}`, e.active === false, frame.time), frame.time, swingS, !!frame.reducedMotion);
    if (u !== undefined) {
      drawDoorLeaf(ctx, art, e, u);
      return;
    }
  }
  const look = doorLook(e, art);
  const icon = art.icons.get(look.icon);
  if (icon && art.drawer) art.drawer.drawIcon(ctx, icon, art, { x: e.x, y: e.y, rot: rad(e.rot), alpha: e.alpha ?? 1, ...variantOpts(e), ...(look.state ? { state: look.state } : {}) });
  else doorFallback(api, e, edge, look.state === "open", !!e.locked);
  if (e.locked && e.active !== false) padlock(ctx, art, e.x, e.y);
}

// Critic AI-8: a locked door carries a padlock in its gap, so "locked" reads without the magenta (greyscale, any
// colour vision). Upright whatever the door's axis.
function padlock(ctx: CanvasRenderingContext2D, art: ArtPack, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = tokenColor(art, "interactive.locked");
  ctx.strokeStyle = tokenColor(art, "char.fill");
  ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
  ctx.beginPath();
  ctx.arc(0, -0.04, 0.06, Math.PI, 0);
  ctx.lineWidth = 0.035;
  ctx.strokeStyle = tokenColor(art, "interactive.locked");
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-0.09, -0.04, 0.18, 0.13, 0.025);
  ctx.fill();
  ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
  ctx.strokeStyle = tokenColor(art, "char.fill");
  ctx.stroke();
  ctx.fillStyle = tokenColor(art, "char.fill");
  ctx.beginPath();
  ctx.arc(0, 0.02, 0.022, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Critic U18: floor labels sit under the light and read faint; the room holding the current objective is redrawn
// above the light at full strength, so the briefing's "records room" can be found on the floor.
function drawObjectiveLabel(input: LayerInput): void {
  const { api, geo, onFloor, cache } = input;
  const cur = new Set(api.frame.view.mission?.current ?? []);
  if (!cur.size) return;
  const { ctx, art } = api;
  const targets = onFloor.filter((e) => cur.has(e.id));
  const names = new Set<string>();
  for (const r of geo.floor.rooms) {
    const { x, y, w, h } = r.rect;
    if (targets.some((e) => e.x >= x && e.x <= x + w && e.y >= y && e.y <= y + h)) names.add(r.label.replace(/\s*\([^)]*\)\s*$/, "").trim().toUpperCase());
  }
  for (const z of geo.floor.zones ?? []) {
    if (z.rects.some(({ x, y, w, h }) => targets.some((e) => e.x >= x && e.x <= x + w && e.y >= y && e.y <= y + h))) names.add(z.name.replace(/\s*\([^)]*\)\s*$/, "").trim().toUpperCase());
  }
  if (!names.size) return;
  const L = art.tokens.label;
  ctx.font = art.tokens.font.replace("{size}", String(L.size));
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = tokenColor(art, "hud.text");
  ctx.globalAlpha = 0.85;
  for (const l of cache.labels(api.frame.view.map, geo.floor, onFloor, art)) if (names.has(l.text)) ctx.fillText(l.text, l.x, l.y);
  ctx.globalAlpha = 1;
}

// Critic U23: how long a knocked-out body stays down, as a ring that drains clockwise from 12 o'clock.
function wakeRing(ctx: CanvasRenderingContext2D, art: ArtPack, at: { x: number; y: number }, wake: number): void {
  const R = 0.62;
  ctx.save();
  ctx.lineWidth = art.tokens.lines["thin"] ?? 0.035;
  ctx.strokeStyle = tokenColor(art, "state.ko");
  ctx.globalAlpha = 0.18;
  ctx.beginPath();
  ctx.arc(at.x, at.y, R, 0, Math.PI * 2);
  ctx.stroke();
  // Turns to the alert colour in the last fifth, so a waking guard is never a surprise.
  ctx.strokeStyle = tokenColor(art, wake < 0.2 ? "state.alert" : "state.ko");
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.arc(at.x, at.y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, wake)));
  ctx.stroke();
  ctx.restore();
}

// Critic A26: a tall prop (rack, shelf) gets a darker south face under its top, so height reads in a flat plan.
function sideFace(api: Canvas2DApi, e: Readonly<EntityView>, alpha: number): void {
  const { ctx, art } = api;
  const P = art.tokens.props3d as { side: number; sideShade: number } | undefined;
  const entry = e.sprite ? art.entries.get(e.sprite) : undefined;
  if (!P || !entry) return;
  const [bw, bh] = entry.body?.box ?? entry.size;
  const swap = Math.abs(e.rot % 180) === 90;
  const w = swap ? bh : bw;
  const h = swap ? bw : bh;
  ctx.save();
  ctx.globalAlpha = alpha * P.sideShade;
  ctx.fillStyle = tokenColor(art, "shadow.ink");
  ctx.fillRect(e.x - w / 2 + 0.02, e.y - h / 2 + P.side, w - 0.04, h);
  ctx.restore();
}

function drawSprites({ api, sprites, cache }: LayerInput, layer: LayerId, alphaScale = 1): void {
  const { ctx, art } = api;
  for (const e of sprites.get(layer) ?? []) {
    if (e.sprite && art.entries.get(e.sprite)?.tags.includes(EDITOR_ONLY)) continue;
    if (e.edge) {
      // Doors are the edge pieces of the doors layer; any other edge solid is a thin prop such as a partition.
      if (layer === "doors") drawDoor(api, e, e.edge, cache);
      else drawEdgeProp(api, e, e.edge, (e.alpha ?? 1) * alphaScale);
      continue;
    }
    const icon = e.sprite ? art.icons.get(e.sprite) : undefined;
    // A stair is a walk-through solid (inactive), which the host dims like a used device; the way out never dims.
    const alpha = (isExitSprite(e.sprite) && !e.disabled ? 1 : (e.alpha ?? 1)) * alphaScale;
    const CF = cache && icon && isVehicle(art, e.sprite) ? clockFxTokens(art) : undefined;
    if (CF && cache && icon && art.drawer) {
      const pose = vehiclePose(CF, cache.doors, e, api.frame.time, !!api.frame.reducedMotion);
      if (!pose) continue;
      const moved = { ...e, x: e.x + pose.dx, y: e.y + pose.dy };
      if (layer === "props.under") sideFace(api, moved, pose.alpha * alphaScale);
      art.drawer.drawIcon(ctx, icon, art, { x: moved.x, y: moved.y, rot: rad(e.rot), alpha: pose.alpha * alphaScale, ...variantOpts(e) });
      drawExhaust(ctx, art, CF, icon, e, pose, api.frame.time, !!api.frame.reducedMotion);
      drawHeadlights(ctx, art, icon, e, pose);
      continue;
    }
    if (layer === "props.under" && heightClass(art, e.sprite) === "tall") sideFace(api, e, alpha);
    if (icon && art.drawer) {
      art.drawer.drawIcon(ctx, icon, art, { x: e.x, y: e.y, rot: rad(e.rot), alpha, ...variantOpts(e), ...(e.state ? { state: e.state } : {}) });
      continue;
    }
    placeholder(api, e, alpha);
  }
}

// How far the camera has zoomed out toward the whole-map fit: 0 at play zoom (scale.tilePx), 1 at the overview.
function overviewK(api: Canvas2DApi, geo: FloorGeometry): number {
  const C = (api.art.tokens as unknown as { camera?: { tilesTall?: number; minTilePx?: number } }).camera;
  const play = C?.tilesTall ? zoomForViewport(api.vp, C.tilesTall, C.minTilePx) : api.art.tokens.scale.tilePx;
  const fit = fitZoom(geo.size, api.vp, 8);
  if (play <= fit) return 0;
  return Math.min(1, Math.max(0, (play - api.frame.camera.zoom) / (play - fit)));
}

// Peak alpha of a last-seen marker: tokens.ghost.peakAlpha once the art pack has it.
const GHOST_ALPHA = 0.35;

// Where the player last saw him (critic A30, A3-5, owner r3 Q3): a dashed outline of his figure facing as he was, a ring
// that drains as the memory ages, and his last cone as a dashed wedge (range and angle remembered from when he was
// seen), so the guard himself stays unseen but you know where he was looking.
function drawGhosts(api: Canvas2DApi, floorId: number, cones: GeometryCache["lastCones"]): void {
  const { ctx, art, px } = api;
  const peak = (art.tokens.ghost as { peakAlpha?: number } | undefined)?.peakAlpha ?? GHOST_ALPHA;
  for (const g of api.frame.view.ghosts ?? []) {
    if (g.floor !== floorId || g.fade <= 0) continue;
    const icon = g.sprite ? art.icons.get(g.sprite) : undefined;
    if (!icon || !art.drawer) continue;
    const role = tokenColor(art, icon.role ?? "state.calm");
    const c = cones.get(g.id);
    const rot = rad(g.rot);
    ctx.save();
    ctx.lineWidth = Math.max(art.tokens.lines.hair ?? 0.02, 1.2 * px);
    if (c) {
      const half = Math.acos(Math.max(-1, Math.min(1, c.cosHalf)));
      const R = c.range * 0.75;
      ctx.strokeStyle = tokenColor(art, `cone.${c.kind}` in art.tokens.colors ? `cone.${c.kind}` : "cone.guard");
      ctx.globalAlpha = 0.45 * g.fade;
      ctx.setLineDash([0.14, 0.12]);
      ctx.beginPath();
      ctx.moveTo(g.x + Math.cos(rot - half) * 0.4, g.y + Math.sin(rot - half) * 0.4);
      ctx.lineTo(g.x + Math.cos(rot - half) * R, g.y + Math.sin(rot - half) * R);
      ctx.arc(g.x, g.y, R, rot - half, rot + half);
      ctx.lineTo(g.x + Math.cos(rot + half) * 0.4, g.y + Math.sin(rot + half) * 0.4);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = role;
    ctx.globalAlpha = 0.7 * Math.min(1, g.fade * 1.5);
    ctx.lineWidth = Math.max(art.tokens.lines.thin ?? 0.035, 2 * px);
    ctx.beginPath();
    ctx.arc(g.x, g.y, 0.44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.fade);
    ctx.stroke();
    ctx.restore();
    art.drawer.drawIcon(ctx, icon, art, { x: g.x, y: g.y, rot, alpha: peak * Math.min(1, g.fade * 1.5), state: "ghost", entityId: g.id });
  }
}

// Figures (owner Q1, critic round 2 A4/A5): arms under the torso, then the figure with its torso at the body angle (which
// eases after the walk direction) and its head at rot (which the cone follows), scaled by the stride bob. A crouched
// player in the dark is an outline only, a hidden standing one a dark, desaturated figure (A3). Without motion tokens or
// a drawer: the plain icon.
function drawCharacters(input: LayerInput): void {
  const { api, sprites, cache } = input;
  const { ctx, art, frame } = api;
  const M = motionTokens(art);
  if (!M || !art.drawer) return drawSprites(input, "characters");
  const reduced = !!frame.reducedMotion;
  const CS = (art.tokens.scale as { overview?: { charScale: number } }).overview?.charScale ?? 1;
  const charScale = 1 + (CS - 1) * overviewK(api, input.geo);
  drawGhosts(api, input.geo.floor.id, cache.lastCones);
  for (const e of sprites.get("characters") ?? []) {
    if (e.sprite && art.entries.get(e.sprite)?.tags.includes(EDITOR_ONLY)) continue;
    const icon = e.sprite ? art.icons.get(e.sprite) : undefined;
    if (!icon) {
      placeholder(api, e, e.alpha ?? 1);
      continue;
    }
    const s = cache.motion.step(e, frame.time, M);
    const crouch = e.state === "crouch" || e.state === "hiddenCrouch";
    const pose0 = charPose(M, s, crouch ? "crouch" : e.state, frame.time, e.id * 1.7, reduced);
    const scale = pose0.scale * charScale;
    const body = s.body + pose0.sway;
    const L = e.sprite?.startsWith("player") ? cache.fx.lungeOffset(art, frame.time, reduced) : { x: 0, y: 0 };
    const x = e.x + Math.cos(rad(body)) * pose0.lean + L.x;
    const y = e.y + Math.sin(rad(body)) * pose0.lean + L.y;
    const alpha = e.alpha ?? 1;
    const at = { ...e, x, y };
    const grab = e.sprite?.startsWith("player") ? cache.fx.grabU(frame.time) : undefined;
    // Crouched, the arms are tucked under the body (critic A3-1: the sleeves made the crouch as wide as standing).
    if (!crouch || grab) drawArms(ctx, art, at, body, pose0, scale, alpha * (e.state === "hidden" ? 0.8 : 1), crouch, grab);
    // The guard holding the player in a takedown shakes harder as the hold fills (critic A3-6).
    const sh = cache.fx.struggle(e.id, frame.time, reduced);
    ctx.save();
    ctx.translate(x + sh.x, y + sh.y);
    ctx.scale(scale, scale);
    ctx.translate(-x, -y);
    art.drawer.drawIcon(ctx, icon, art, { x, y, rot: rad(body), headRot: rad(e.rot), alpha, ...variantOpts(e), ...(e.state ? { state: e.state } : {}) });
    ctx.restore();
    if (TORCH_ROLES.some((r) => e.sprite?.startsWith(r))) drawTorch(ctx, art, { x: x + sh.x, y: y + sh.y }, rad(e.rot), scale, alpha);
  }
}

const TORCH_ROLES = ["guard", "captain"];

// Owner r3 Q2: a guard carries a torch where his cone starts, so the danger belongs to a body and never reads as lamp
// light. Visual only: the cone and sight stay at the guard's centre.
export function torchTip(at: { x: number; y: number }, head: number, scale = 1): { x: number; y: number } {
  return { x: at.x + (Math.cos(head) * 0.34 - Math.sin(head) * 0.1) * scale, y: at.y + (Math.sin(head) * 0.34 + Math.cos(head) * 0.1) * scale };
}

function drawTorch(ctx: CanvasRenderingContext2D, art: ArtPack, at: { x: number; y: number }, head: number, scale: number, alpha: number): void {
  const tip = torchTip(at, head, scale);
  const hand = { x: at.x + (Math.cos(head) * 0.16 - Math.sin(head) * 0.15) * scale, y: at.y + (Math.sin(head) * 0.16 + Math.cos(head) * 0.15) * scale };
  const col = tokenColor(art, art.tokens.colors["torch"] ? "torch" : "hud.text");
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  ctx.strokeStyle = tokenColor(art, "char.fill");
  ctx.lineWidth = 0.075 * scale;
  ctx.beginPath();
  ctx.moveTo(hand.x, hand.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();
  const g = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 0.22 * scale);
  const rgb = rgbOf(col).join(",");
  g.addColorStop(0, `rgba(${rgb},0.55)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 0.22 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 0.045 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Sinks DARK floor (and the low props on it, for the "props" layer) under the art pack's dark style; without the sim's
// light field there is nothing to mark.
function drawDark(api: Canvas2DApi, cache: GeometryCache, layer: "props" | "floor"): void {
  const style = darkStyleOf(api.art);
  const field = api.frame.view.detect?.lightField;
  if (!style || !field || (style.layer ?? "props") !== layer) return;
  const img = cache.dark.surface(field, api.art, style);
  if (!img) return;
  api.ctx.globalAlpha = style.alpha ?? 1;
  api.ctx.drawImage(img, 0, 0, field.w, field.h);
  api.ctx.globalAlpha = 1;
}

function polyline(ctx: CanvasRenderingContext2D, pts: readonly number[]): void {
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
}

// Critic A11: an arc wall is many short pieces and its facets showed. A chain of gentle bends is drawn through the piece
// midpoints with each corner as the curve's control point; the curve stays within a few hundredths of a tile of the
// collision line. Sharp corners (any bend over SMOOTH_MAX_DEG) keep the straight polyline.
const SMOOTH_MAX_DEG = 25;
function smoothPolyline(ctx: CanvasRenderingContext2D, pts: readonly number[]): void {
  const n = pts.length / 2;
  let gentle = n >= 5;
  for (let i = 1; gentle && i < n - 1; i++) {
    const a = Math.atan2(pts[2 * i + 1]! - pts[2 * i - 1]!, pts[2 * i]! - pts[2 * i - 2]!);
    const b = Math.atan2(pts[2 * i + 3]! - pts[2 * i + 1]!, pts[2 * i + 2]! - pts[2 * i]!);
    const d = Math.abs(((((b - a) * 180) / Math.PI + 540) % 360) - 180);
    if (d > SMOOTH_MAX_DEG) gentle = false;
  }
  if (!gentle) return polyline(ctx, pts);
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(pts[2 * i]!, pts[2 * i + 1]!, (pts[2 * i]! + pts[2 * i + 2]!) / 2, (pts[2 * i + 1]! + pts[2 * i + 3]!) / 2);
  ctx.lineTo(pts[2 * n - 2]!, pts[2 * n - 1]!);
}

// An angled wall's band: its own width (the sim's capsule), grown by `grow` on each side. Round ends close the joint
// where it meets a grid wall or another angled wall at any angle.
function strokeWalls(ctx: CanvasRenderingContext2D, walls: readonly WallChain[], color: string, grow: number): void {
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const w of walls) {
    ctx.lineWidth = Math.max(0, w.width + 2 * grow);
    ctx.beginPath();
    smoothPolyline(ctx, w.pts);
    ctx.stroke();
  }
}

interface WindowTokens {
  fill: string;
  line: string;
  lineWidth: string;
  alpha?: number;
  glint?: string;
  glintAlpha?: number;
  tint?: string;
  tintAlpha?: number;
}

// Critic A13: glass is a solid cool band (not a hollow double hairline), a hair line down its middle and two short
// diagonal glints per run, so it never reads as a thin wall. `pts` runs along the band; w is its width.
function glassRun(ctx: CanvasRenderingContext2D, art: ArtPack, W: WindowTokens | undefined, pts: readonly number[], w: number): void {
  const G = W?.glint ? tokenColor(art, W.glint) : undefined;
  if (!G) return;
  ctx.save();
  ctx.strokeStyle = G;
  ctx.globalAlpha = W?.glintAlpha ?? 0.5;
  ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const [x1, y1, x2, y2] = [pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 0.6) continue;
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    const nx = -uy;
    const ny = ux;
    for (const f of [0.3, 0.38]) {
      const cx = x1 + ux * len * f;
      const cy = y1 + uy * len * f;
      const k = w * 0.42;
      ctx.moveTo(cx - ux * k - nx * k, cy - uy * k - ny * k);
      ctx.lineTo(cx + ux * k + nx * k, cy + uy * k + ny * k);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawGlass({ ctx, art }: Canvas2DApi, walls: readonly WallChain[], bands: FloorGeometry["edgeBands"]): void {
  const W = (art.tokens.structure as { window?: WindowTokens }).window;
  const glass = walls.filter((w) => w.blocks === "move");
  const grid = bands.filter((b) => b.blocks === "move");
  if (!glass.length && !grid.length) return;
  ctx.save();
  ctx.globalAlpha = W?.alpha ?? 0.8;
  strokeWalls(ctx, glass, tokenColor(art, W?.fill ?? "glass"), 0);
  ctx.fillStyle = tokenColor(art, W?.fill ?? "glass");
  for (const { rect } of grid) ctx.fillRect(...rect);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = tokenColor(art, W?.line ?? "glass.line");
  ctx.lineWidth = art.tokens.lines[W?.lineWidth ?? "hair"] ?? 0.02;
  ctx.lineCap = "butt";
  for (const w of glass) {
    ctx.beginPath();
    polyline(ctx, w.pts);
    ctx.stroke();
  }
  for (const { rect: [x, y, w, h], axis } of grid) {
    ctx.beginPath();
    if (axis === "h") {
      ctx.moveTo(x, y + h / 2);
      ctx.lineTo(x + w, y + h / 2);
    } else {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w / 2, y + h);
    }
    ctx.stroke();
  }
  ctx.restore();
  for (const w of glass) glassRun(ctx, art, W, w.pts, w.width);
  for (const { rect: [x, y, w, h], axis } of grid) glassRun(ctx, art, W, axis === "h" ? [x, y + h / 2, x + w, y + h / 2] : [x + w / 2, y, x + w / 2, y + h], axis === "h" ? h : w);
}

// Round-1 A11: light under a shut door. Where one side of a closed door is lit and the other is not, a thin warm strip
// spills into the dark side, so a lit room reads from the corridor before the door opens.
function drawDoorLeaks(api: Canvas2DApi, onFloor: readonly Readonly<EntityView>[]): void {
  const field = api.frame.view.detect?.lightField;
  if (!field) return;
  const { ctx, art } = api;
  const B = (art.tokens.light as { bands?: { dark: number; lit: number } }).bands ?? { dark: 0.15, lit: 0.4 };
  const col = rgbOf(tokenColor(art, "light.office")).join(",");
  for (const e of onFloor) {
    if (!e.edge || e.active === false || art.entries.get(e.sprite ?? "")?.category !== "structure") continue;
    const g = e.edge;
    const [nx, ny] = g.axis === "h" ? [0, 1] : [1, 0];
    const a = lightAtField(field, e.x - nx * 0.45, e.y - ny * 0.45);
    const b = lightAtField(field, e.x + nx * 0.45, e.y + ny * 0.45);
    if (Math.max(a, b) < B.lit || Math.min(a, b) > B.dark) continue;
    const sgn = a > b ? 1 : -1;
    const half = g.len / 2 - 0.12;
    const depth = 0.28;
    const x0 = e.x + nx * sgn * 0.07;
    const y0 = e.y + ny * sgn * 0.07;
    const grad = ctx.createLinearGradient(x0, y0, x0 + nx * sgn * depth, y0 + ny * sgn * depth);
    grad.addColorStop(0, `rgba(${col},0.32)`);
    grad.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = grad;
    if (g.axis === "h") ctx.fillRect(e.x - half, Math.min(y0, y0 + sgn * depth), 2 * half, depth);
    else ctx.fillRect(Math.min(x0, x0 + sgn * depth), e.y - half, depth, 2 * half);
  }
}

// Owner r3 Q3 (critic AI-12c): a hidden guard's torch shows as light moving in the gap under a closed door, on the side
// away from him, sliding along the door as he walks. He is never drawn; only the light that would really leak is.
const TORCH_REACH = 2.6;
function drawDoorTorches(api: Canvas2DApi, onFloor: readonly Readonly<EntityView>[]): void {
  const torches = api.frame.view.torches;
  if (!torches?.length) return;
  const { ctx, art } = api;
  const rgb = rgbOf(tokenColor(art, art.tokens.colors["torch"] ? "torch" : "light.office")).join(",");
  const floor = api.frame.view.floor ?? api.frame.view.map.floors[0]?.id;
  ctx.save();
  for (const e of onFloor) {
    if (!e.edge || e.active === false || art.entries.get(e.sprite ?? "")?.category !== "structure") continue;
    const g = e.edge;
    const [nx, ny] = g.axis === "h" ? [0, 1] : [1, 0];
    const [ax, ay] = g.axis === "h" ? [1, 0] : [0, 1];
    const half = g.len / 2 - 0.1;
    for (const t of torches) {
      if (t.floor !== floor) continue;
      const dx = t.x - e.x;
      const dy = t.y - e.y;
      const d = Math.hypot(dx, dy);
      const side = dx * nx + dy * ny;
      if (d > TORCH_REACH || Math.abs(side) < 0.15) continue;
      const sgn = side > 0 ? -1 : 1;
      // Brighter when he faces the door.
      const r = (t.rot * Math.PI) / 180;
      const facing = Math.max(0, -(Math.cos(r) * dx + Math.sin(r) * dy) / (d || 1));
      const k = (1 - d / TORCH_REACH) * (0.35 + 0.65 * facing);
      const along = Math.max(-half, Math.min(half, dx * ax + dy * ay));
      const cx = e.x + ax * along + nx * sgn * 0.08;
      const cy = e.y + ay * along + ny * sgn * 0.08;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(g.axis === "h" ? 1 : 0.4, g.axis === "h" ? 0.4 : 1);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.6);
      grad.addColorStop(0, `rgba(${rgb},${0.7 * k})`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

// Critic A8, AI-20: the way out is the brightest non-character thing on the map: a soft exit-green pool on the floor
// round the stair, and chevrons drifting up its treads every EXIT_CYCLE_S. Reduced motion: one still chevron.
const EXIT_CYCLE_S = 1.5;
const isExitSprite = (s: string | undefined) => !!s && (s.startsWith("stairs") || s.startsWith("exit."));
function exitPool(ctx: CanvasRenderingContext2D, art: ArtPack, e: Readonly<EntityView>): void {
  const size = art.entries.get(e.sprite ?? "")?.size ?? [2, 3];
  const R = Math.max(size[0], size[1]) * 0.8;
  const rgb = rgbOf(tokenColor(art, "exit")).join(",");
  const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, R);
  g.addColorStop(0, `rgba(${rgb},0.22)`);
  g.addColorStop(0.6, `rgba(${rgb},0.1)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = g;
  ctx.fillRect(e.x - R, e.y - R, 2 * R, 2 * R);
  ctx.restore();
}

function exitChevrons(ctx: CanvasRenderingContext2D, art: ArtPack, e: Readonly<EntityView>, time: number, reduced: boolean): void {
  const size = art.entries.get(e.sprite ?? "")?.size ?? [2, 3];
  // A street exit leads out sideways (+x, across the kerb), not up a flight.
  const street = !!e.sprite?.startsWith("exit.");
  const H = (street ? size[0] : size[1]) / 2 - 0.15;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(rad(e.rot) + (street ? Math.PI / 2 : 0));
  ctx.strokeStyle = tokenColor(art, "exit");
  ctx.lineWidth = art.tokens.lines.normal ?? 0.05;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const n = reduced ? 1 : 2;
  for (let i = 0; i < n; i++) {
    const u = reduced ? 0.5 : (time / EXIT_CYCLE_S + i / n) % 1;
    const y = H - 2 * H * u;
    ctx.globalAlpha = reduced ? 0.8 : Math.sin(Math.PI * u) * 0.9;
    ctx.beginPath();
    ctx.moveTo(-0.38, y + 0.22);
    ctx.lineTo(0, y - 0.1);
    ctx.lineTo(0.38, y + 0.22);
    ctx.stroke();
  }
  ctx.restore();
}

interface AmbientTokens {
  motes: number;
  moteR: number;
  moteAlpha: number;
  moteSpeed: number;
  color: string;
  exitBlinkHz: number;
}

// Critic A25, A3-19: a few dust motes in each ceiling lamp's pool, seeded per lamp, rising slowly up the screen through the
// light and fading in and out with a little twinkle; a soft halo round a bright core so they read as lit dust, not dirt
// on the floor. Mood only: nothing here feeds the sim's light.
function drawMotes(ctx: CanvasRenderingContext2D, art: ArtPack, lights: LightFrame["lights"], t: number, A: AmbientTokens): void {
  ctx.save();
  ctx.fillStyle = tokenColor(art, A.color);
  const R = Math.max(A.moteR * 1.6, 0.04);
  for (const { entity: e, light } of lights) {
    if (light.radius < 2 || light.intensity < 0.3) continue;
    const seed = lightSeed(e.id);
    const span = light.radius * 1.1;
    for (let i = 0; i < A.motes; i++) {
      const h = hash01(seed + i * 7.3);
      const u = (t * A.moteSpeed * (0.7 + 0.6 * hash01(seed + i)) + h) % 1;
      const x = e.x + (hash01(seed + i * 3.1) - 0.5) * span + Math.sin(t * 0.6 + i * 1.7) * 0.08;
      const y = e.y + (0.5 - u) * span;
      const tw = 0.75 + 0.25 * Math.sin(t * (1.3 + h) + i * 2.1);
      const a = A.moteAlpha * Math.sin(Math.PI * u) * tw;
      ctx.globalAlpha = a * 0.35;
      ctx.beginPath();
      ctx.arc(x, y, R * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(x, y, R * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Wall, floor and light looks follow tokens.structure, tokens.floors and tokens.light (the approved feel target). Empty
// entries are filled in later lessons.
const LAYERS: Partial<Record<LayerId, LayerDraw>> = {
  bg({ api }) {
    const { ctx, vp } = api;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = tokenColor(api.art, "bg");
    ctx.fillRect(0, 0, Math.round(vp.w * vp.dpr), Math.round(vp.h * vp.dpr));
  },

  "floor.tint"({ api, geo }) {
    const { ctx } = api;
    for (const a of geo.areas) {
      ctx.fillStyle = a.tint;
      ctx.fillRect(...a.rect);
    }
  },

  "floor.texture"({ api, tex, cache, geo, onFloor }) {
    if (tex) api.ctx.drawImage(tex.canvas, 0, 0, tex.w, tex.h);
    drawWearTrim(api.ctx, api.art, geo, onFloor);
    drawDark(api, cache, "floor");
  },

  // Baked prop and wall-foot shadows, then one soft disc under each standing character (STYLE.md Shadows).
  "shadow.contact"({ api, geo, sprites, cache }) {
    const layer = cache.shadows.layer(api.frame.view, geo, api.art);
    // Nudged down-screen, so the shadow reads as cast and not as a halo (critic A26).
    const drop = (api.art.tokens.props3d as { shadowDrop?: number } | undefined)?.shadowDrop ?? 0;
    if (layer) api.ctx.drawImage(layer.canvas, 0, drop, layer.w, layer.h);
    drawCharacterShadows(api.ctx, api.art, sprites.get("characters") ?? [], api.frame.view.detect?.lightField);
  },

  // Down bodies lie under the standing characters (critic round 2 A6, A7): a lying figure, the slump into it right after
  // the takedown, and a dragged body trailing its carrier on a rope with two grip lines.
  bodies({ api, sprites, cache }) {
    const { ctx, art, frame } = api;
    const M = motionTokens(art);
    const reduced = !!frame.reducedMotion;
    for (const e of sprites.get("bodies") ?? []) {
      if (!M) {
        const icon = e.sprite ? art.icons.get(e.sprite) : undefined;
        if (icon && art.drawer) art.drawer.drawIcon(ctx, icon, art, { x: e.x, y: e.y, rot: rad(e.rot), alpha: e.alpha ?? 1, ...(e.state ? { state: e.state } : {}) });
        continue;
      }
      let at = { x: e.x, y: e.y, rot: e.rot };
      if (e.carrier) {
        const D = (M as unknown as { drag?: { trail: number; gripAlpha: number; gripLine: string } }).drag;
        at = cache.fx.ropeEnd(e, D?.trail ?? 0.95);
        drawGrip(ctx, art, e.carrier, at, D?.gripAlpha ?? 0.7, art.tokens.lines[D?.gripLine ?? "hair"] ?? 0.02);
      } else cache.fx.dropRope(e.id);
      const u = cache.fx.slump(art, e.id, frame.time, reduced);
      if (e.wake !== undefined && !e.carrier && (u === undefined || u >= 1)) wakeRing(ctx, art, at, e.wake);
      const icon = e.sprite ? art.icons.get(e.sprite) : undefined;
      if (u === undefined || !icon || !art.drawer) {
        drawDownFigure(ctx, art, e, at);
        continue;
      }
      // First the standing figure squashes down, then the lying one fades in, turning the last few degrees.
      const T = fxTokens(art).takedown;
      if (u < 0) {
        // Hit-stop: the standing figure held still for a beat, a pale flash ring on it (critic A3-6).
        art.drawer.drawIcon(ctx, icon, art, { x: at.x, y: at.y, rot: rad(at.rot), alpha: e.alpha ?? 1 });
        ctx.save();
        ctx.strokeStyle = tokenColor(art, "hud.text");
        ctx.globalAlpha = 0.8 * -u;
        ctx.lineWidth = art.tokens.lines.normal ?? 0.05;
        ctx.beginPath();
        ctx.arc(at.x, at.y, 0.36 + 0.1 * (1 + u), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (u < 0.4) {
        const k = Math.sin((Math.PI / 2) * (u / 0.4));
        ctx.save();
        ctx.translate(at.x, at.y);
        ctx.rotate(rad(at.rot));
        ctx.scale(1 + (T?.squash ?? 0.18) * k * 0.5, 1 - (T?.squash ?? 0.18) * k);
        ctx.rotate(-rad(at.rot));
        art.drawer.drawIcon(ctx, icon, art, { x: 0, y: 0, rot: rad(at.rot), alpha: (e.alpha ?? 1) * (1 - 0.6 * k) });
        ctx.restore();
      } else {
        const v = (u - 0.4) / 0.6;
        const ev = 1 - (1 - v) * (1 - v);
        drawDownFigure(ctx, art, e, { ...at, rot: at.rot + 35 * (1 - ev) }, 0.75 + 0.25 * ev, 0.35 + 0.65 * ev);
      }
    }
  },

  "fx.ground"({ api, cache }) {
    cache.fx.drawGround(api.ctx, api.art, api.frame.time, !!api.frame.reducedMotion);
  },

  "fx.air"({ api, cache }) {
    cache.fx.drawAir(api.ctx, api.art, api.frame.view, api.frame.time, !!api.frame.reducedMotion);
  },

  "props.under": (input) => drawSprites(input, "props.under"),

  // Pools of light out of the dark: the mask multiplies, the wash adds the only colour.
  "light.multiply"({ api, light }) {
    if (!light) return;
    api.ctx.globalCompositeOperation = "multiply";
    api.ctx.drawImage(light.mask, 0, 0, light.w, light.h);
  },

  "light.screen"({ api, light, cache }) {
    if (!light) return;
    const { ctx } = api;
    ctx.globalCompositeOperation = "screen";
    for (const p of light.washes) {
      ctx.globalAlpha = p.alpha;
      const k = p.shrink ?? 1;
      const c = p.size / 2;
      ctx.drawImage(p.img, p.x + c * (1 - k), p.y + c * (1 - k), p.size * k, p.size * k);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    drawDark(api, cache, "props");
    drawOffTicks(api, light.offs);
  },

  emissive({ api, onFloor, light }) {
    const { ctx, art, frame } = api;
    const AMB = art.tokens.ambient as AmbientTokens | undefined;
    const E = art.tokens.emissive as {
      monitorAlpha: number; monitorFlickerRate: number; monitorMin: number; ledOnAlpha: number; ledOffAlpha: number; ledOn: string; ledOff: string;
      exitSign: { color: string; size: number; text: string };
    };
    const t = frame.time;
    for (const e of onFloor) {
      const icon = e.sprite ? art.icons.get(e.sprite) : undefined;
      if (icon && art.drawer && !art.entries.get(icon.id)?.tags.includes(EDITOR_ONLY)) {
        const P = emissivePrims(icon, art, e);
        const seed = lightSeed(e.id);
        const prims: Prim[] = [];
        if (e.light?.on !== false) {
          const f = E.monitorMin + (1 - E.monitorMin) * hash01(Math.floor(t * E.monitorFlickerRate + seed));
          for (const p of P.strips) prims.push({ ...p, a: E.monitorAlpha * f });
        }
        // Critic F24: the rack that is the current objective shows its LEDs steady in the objective colour.
        const target = !!frame.view.mission?.current?.includes(e.id);
        P.leds.forEach((p, k) => {
          const on = target || hash01(Math.floor(t * (2 + k)) + seed + k) > 0.35;
          // Critic A21: the briefing's "rack with the violet light": the objective rack's LEDs burn steady violet.
          prims.push({ ...p, fill: target ? (art.tokens.colors["light.target"] ? "light.target" : "interactive.objective") : on ? E.ledOn : E.ledOff, a: on ? E.ledOnAlpha : E.ledOffAlpha });
        });
        const blinkOn = Math.sin(t * 2) > 0;
        for (const p of P.blinks) prims.push({ ...p, a: blinkOn ? E.ledOnAlpha : E.ledOffAlpha });
        // variants dropped: the prims are already the picked variant's lit parts.
        if (prims.length) art.drawer.drawIcon(ctx, { ...icon, prims, variants: [], states: {} }, art, { x: e.x, y: e.y, rot: rad(e.rot), alpha: e.alpha ?? 1 });
      }
      // A light in the exit colour is an exit sign: its text is part of the light, so moving the lamp moves the sign.
      if (e.light?.on && e.light.color === E.exitSign.color) {
        ctx.font = art.tokens.font.replace("{size}", String(E.exitSign.size));
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        // The sign belongs to the nearest stair; a locked or switched-off one must not read as a green way out.
        const exit = nearestExit(onFloor, e);
        const shut = !!exit && (exit.disabled === true || exit.locked === true);
        ctx.fillStyle = tokenColor(art, shut ? "interactive.locked" : E.exitSign.color);
        ctx.globalAlpha = frame.reducedMotion ? 1 : 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * (AMB?.exitBlinkHz ?? 0.8)));
        ctx.fillText(E.exitSign.text, e.x, e.y);
        ctx.globalAlpha = 1;
      }
    }
    if (light && AMB && !frame.reducedMotion) drawMotes(ctx, art, light.lights, t, AMB);
    drawTubeRows(ctx, art, onFloor);
    drawClockLights(api, onFloor, frame.view.clockLights);
    drawDoorLeaks(api, onFloor);
    drawDoorTorches(api, onFloor);
  },

  blocks({ api, geo }) {
    const { ctx, art } = api;
    const B = art.tokens.structure.block;
    // Blocks and the void outside shaped rooms are solid mass in the background tone; only the wall band (the rims
    // and the edge walls) outlines them, so no bright slab fills the frame.
    const VT = (art.tokens.structure as { void?: { fill: string } }).void;
    const mass = VT && art.tokens.colors[VT.fill] ? art.tokens.colors[VT.fill]! : tokenColor(art, "bg");
    ctx.fillStyle = mass;
    for (const r of geo.blocks) ctx.fillRect(...r);
    const V = geo.voids;
    if (V.runs.length) {
      // One path: abutting rects filled one by one leave hairline seams between them.
      ctx.beginPath();
      for (const r of V.runs) ctx.rect(...r);
      ctx.fill();
    }
    if (V.strips.length) {
      ctx.save();
      ctx.beginPath();
      for (const r of V.clip) ctx.rect(...r);
      ctx.clip();
      ctx.beginPath();
      for (const p of V.strips) {
        ctx.moveTo(p[0]!, p[1]!);
        for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
        ctx.closePath();
      }
      ctx.fill();
      ctx.restore();
    }
    // Critic A9: mass reads as solid building (a hatched poche near the floor tone), never as a black hole.
    const H = (VT as { hatch?: { color: string; spacing: number; alpha: number; line: string } } | undefined)?.hatch;
    if (H && (geo.blocks.length || V.runs.length)) {
      ctx.save();
      ctx.beginPath();
      for (const r of geo.blocks) ctx.rect(...r);
      for (const r of V.runs) ctx.rect(...r);
      ctx.clip();
      ctx.strokeStyle = tokenColor(art, H.color);
      ctx.globalAlpha = H.alpha;
      ctx.lineWidth = art.tokens.lines[H.line] ?? 0.02;
      const { w, h } = geo.size;
      ctx.beginPath();
      for (let k = -h; k < w; k += H.spacing) {
        ctx.moveTo(k, h);
        ctx.lineTo(k + h, 0);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = B.rimAlpha;
    ctx.fillStyle = tokenColor(art, B.fill);
    for (const r of geo.rims) ctx.fillRect(...r);
    ctx.globalAlpha = 1;
  },

  edges({ api, geo }) {
    const { ctx, art } = api;
    const E = art.tokens.structure.edge;
    const b = E.bleed;
    const k = E.coreInset;
    // Every fill first, then every core, so where two runs overlap at a corner no fill covers a core. Angled walls
    // join in the same two passes, so where one meets a grid wall or another the bands merge with no seam.
    const solidWalls = geo.walls.filter((w) => w.blocks !== "move");
    ctx.fillStyle = tokenColor(art, E.fill);
    for (const { rect: [x, y, w, h], blocks } of geo.edgeBands) if (blocks !== "move") ctx.fillRect(x - b, y - b, w + 2 * b, h + 2 * b);
    strokeWalls(ctx, solidWalls, tokenColor(art, E.fill), b);
    drawGlass(api, geo.walls, geo.edgeBands);
    ctx.fillStyle = tokenColor(art, E.core);
    ctx.globalAlpha = E.coreAlpha;
    for (const { rect: [x, y, w, h], blocks } of geo.edgeBands) if (blocks === "both") ctx.fillRect(x + k, y + k, w - 2 * k, h - 2 * k);
    strokeWalls(ctx, solidWalls.filter((w) => w.blocks === "both"), tokenColor(art, E.core), -k);
    // Screens ("sight"): hollow band with a dashed hair line along the grid line. Windows are drawGlass's.
    ctx.strokeStyle = tokenColor(art, E.core);
    ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
    for (const { rect: [x, y, w, h], blocks, axis } of geo.edgeBands) {
      if (blocks !== "sight") continue;
      ctx.setLineDash(blocks === "sight" ? [0.12, 0.08] : []);
      ctx.beginPath();
      if (axis === "h") {
        ctx.moveTo(x, y + h / 2);
        ctx.lineTo(x + w, y + h / 2);
      } else {
        ctx.moveTo(x + w / 2, y);
        ctx.lineTo(x + w / 2, y + h);
      }
      ctx.stroke();
    }
    for (const w of solidWalls) {
      if (w.blocks !== "sight") continue;
      ctx.setLineDash([0.12, 0.08]);
      ctx.beginPath();
      polyline(ctx, w.pts);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  },

  doors: (input) => drawSprites(input, "doors"),

  "props.over": (input) => {
    drawObjectiveLabel(input);
    const { api, sprites, onFloor } = input;
    const { ctx, art } = api;
    const f = api.frame;
    const mission = f.view.mission;
    const k = overviewK(api, input.geo);
    const S = (art.tokens.scale as { overview?: { itemScale: number; badgeScale: number } }).overview;
    const itemScale = 1 + ((S?.itemScale ?? 1) - 1) * k;
    const badgeScale = 1 + ((S?.badgeScale ?? 1) - 1) * k;
    const items = sprites.get("props.over") ?? [];
    // Exits and mission targets drawn in other layers (stairs, doors) still get their class halo and badge.
    const marked = new Set([...(mission?.current ?? []), ...(mission?.optional ?? []), ...(mission?.exits ?? [])]);
    const extra = onFloor.filter((e) => marked.has(e.id) && !items.includes(e));
    const exits = onFloor.filter((e) => isExitSprite(e.sprite) && !e.disabled && !e.locked && (!mission?.exits || mission.exits.includes(e.id)));
    for (const e of exits) exitPool(ctx, art, e);
    // Halos go under every usable icon at once, so one item's halo never covers a neighbour's icon.
    for (const e of [...items, ...extra]) drawInteractFx(ctx, art, e, f.time, !!f.reducedMotion, api.px, mission, itemScale);
    for (const e of items) {
      if (e.sprite && art.entries.get(e.sprite)?.tags.includes(EDITOR_ONLY)) continue;
      const icon = e.sprite ? art.icons.get(e.sprite) : undefined;
      const cls = interactClass(art, e.sprite ? art.entries.get(e.sprite) : undefined, e.id, mission);
      const alpha = (e.alpha ?? 1) * art.tokens.draw.overLightAlpha * (cls?.emphasis.iconAlpha ?? 1);
      if (!icon || !art.drawer) {
        placeholder(api, e, alpha);
        continue;
      }
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.scale(itemScale, itemScale);
      ctx.translate(-e.x, -e.y);
      art.drawer.drawIcon(ctx, icon, art, { x: e.x, y: e.y, rot: rad(e.rot), alpha, ...variantOpts(e), ...(e.state ? { state: e.state } : {}) });
      ctx.restore();
    }
    for (const e of exits) exitChevrons(ctx, art, e, f.time, !!f.reducedMotion);
    const me = (sprites.get("characters") ?? []).find((c) => c.sprite?.startsWith("player"));
    for (const e of items) if (e.sprite && art.entries.get(e.sprite)?.tags.includes("throwable")) coinGlint(ctx, art, e, me, f.time, !!f.reducedMotion);
    for (const e of [...items, ...extra]) drawBadge(ctx, art, e, mission, badgeScale);
  },

  cones({ api, geo, cache, sprites }) {
    const { view } = api.frame;
    const p = (sprites.get("characters") ?? []).find((e) => e.sprite?.startsWith("player"));
    if (view.detect) drawCones(api, view.detect, geo.floor.id, cache.detect.segments(view, geo.floor, api.art), cache.detect, 1, p);
    if (view.peek?.length) drawPeeks(api, view, geo.floor, cache.detect, view.peek);
  },

  noise({ api, cache, geo }) {
    if (api.frame.view.detect) drawNoise(api, api.frame.view.detect);
    cache.sounds.draw(api);
    drawHeard(api, geo.floor.id);
  },

  characters: drawCharacters,

  // Floor stencils (STYLE.md Labels): one name per zone at a free spot, under every prop and under the lightmap.
  labels({ api, geo, onFloor, cache }) {
    const { ctx, art } = api;
    const L = art.tokens.label as typeof art.tokens.label & { stencil?: { alpha: number } };
    ctx.font = art.tokens.font.replace("{size}", String(L.size));
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = tokenColor(art, L.color);
    ctx.globalAlpha = L.stencil?.alpha ?? 1;
    for (const l of cache.labels(api.frame.view.map, geo.floor, onFloor, art)) ctx.fillText(l.text, l.x, l.y);
    ctx.globalAlpha = 1;
  },

  "detect.arcs"({ api, geo, cache, sprites }) {
    const p = (sprites.get("characters") ?? []).find((e) => e.sprite?.startsWith("player"));
    if (api.frame.view.detect) drawSeenBy(api, api.frame.view.detect, geo.floor.id, p);
    if (api.frame.view.detect) drawArcs(api, api.frame.view.detect, geo.floor.id, cache.detect);
  },

  hud({ api, cache }) {
    drawVignette(api, cache.fx.vignette(api.art, api.frame.time, !!api.frame.reducedMotion));
    if (api.frame.view.detect) drawHud(api, api.frame.view.detect);
    cache.sounds.drawPings(api);
    drawEdgePings(api, heardPings(api.art, api.frame.view.heard ?? []));
    drawCaught(api);
  },
};

interface CaughtTokens {
  freezeS: number;
  closeS: number;
  irisEnd: number;
  color: string;
  alpha: number;
  ring: string;
  ringLine: string;
  text: string;
  textPx: number;
}

// CSS px: after freezeS an iris of `color` closes on the caught point over closeS (ease in-out) to irisEnd tiles,
// with a ring in `ring`, then the word. Reduced motion: the iris is at its end size at once.
function drawCaught(api: Canvas2DApi): void {
  const { ctx, art, frame, vp } = api;
  const c = frame.caught;
  const K = (art.tokens.fx as { caught?: CaughtTokens } | undefined)?.caught;
  if (!c || !K || c.age < K.freezeS) return;
  const u = frame.reducedMotion ? 1 : Math.min(1, (c.age - K.freezeS) / K.closeS);
  const e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
  const p = worldToScreen(frame.camera, vp, c);
  const end = K.irisEnd * frame.camera.zoom;
  const start = Math.hypot(vp.w, vp.h);
  const r = start + (end - start) * e;
  ctx.save();
  ctx.globalAlpha = K.alpha;
  ctx.fillStyle = tokenColor(art, K.color);
  ctx.beginPath();
  ctx.rect(0, 0, vp.w, vp.h);
  ctx.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2, true);
  ctx.fill("evenodd");
  ctx.globalAlpha = 1;
  ctx.strokeStyle = tokenColor(art, K.ring);
  ctx.lineWidth = (art.tokens.lines[K.ringLine] ?? 0.035) * frame.camera.zoom;
  ctx.beginPath();
  ctx.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2);
  ctx.stroke();
  // The word CAUGHT is the card's (DOM) alone now: two titles collided (critic A17).
  ctx.restore();
}

// CSS px: the spotted edge tint (STYLE "Feedback beats"). Edges only (critic A3-17): the middle 60% of the screen stays
// clear, so the map keeps its contrast at the moment the player most needs to read it; the tint ramps in at the rim.
function drawVignette(api: Canvas2DApi, a: number): void {
  if (a <= 0.002) return;
  const { ctx, art, vp } = api;
  const S = (art.tokens.detect as { spotted?: { color?: string } } | undefined)?.spotted;
  const col = rgbOf(tokenColor(art, S?.color ?? "state.alert")).join(",");
  // An ellipse to the screen's shape: scaled so the clear middle covers 60% of both width and height.
  ctx.save();
  ctx.translate(vp.w / 2, vp.h / 2);
  ctx.scale(vp.w / 2, vp.h / 2);
  const g = ctx.createRadialGradient(0, 0, 0.6, 0, 0, Math.SQRT2);
  g.addColorStop(0, `rgba(${col},0)`);
  g.addColorStop(0.45, `rgba(${col},${a * 0.8})`);
  g.addColorStop(1, `rgba(${col},${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// A soft tick ring at each lamp that just went dark (critic A31), growing to light.off.tickR as it fades.
function drawOffTicks(api: Canvas2DApi, offs: readonly { x: number; y: number; u: number }[]): void {
  const O = (api.art.tokens.light as unknown as { off?: { tickR: number; tickLine: string; tickAlpha: number; tickColor: string } }).off;
  if (!O || !offs.length) return;
  const { ctx, art, frame } = api;
  ctx.save();
  ctx.strokeStyle = tokenColor(art, O.tickColor);
  ctx.lineWidth = art.tokens.lines[O.tickLine] ?? 0.035;
  for (const o of offs) {
    ctx.globalAlpha = O.tickAlpha * (1 - o.u);
    ctx.beginPath();
    ctx.arc(o.x, o.y, O.tickR * (frame.reducedMotion ? 1 : 0.3 + 0.7 * (1 - (1 - o.u) * (1 - o.u))), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function layerHasDrawer(layer: LayerId): boolean {
  return layer in LAYERS;
}

// DOM-free on purpose: tests drive it with a recording context, the renderer with a real canvas.
export function drawFrame(ctx: CanvasRenderingContext2D, art: ArtPack, frame: Frame, vp: Viewport, cache: GeometryCache): void {
  // frame is rebound below when the shake or the caught beat moves the camera.
  const { view } = frame;
  const floor = floorOf(view.map, view.floor);
  if (!floor) return;
  const geo = cache.get(view.map, floor, art.tokens);
  const tex = cache.texture(view.map, floor, art.tokens);

  const sprites = new Map<LayerId, Readonly<EntityView>[]>();
  const onFloor: Readonly<EntityView>[] = [];
  for (const e of view.entities) {
    if (e.floor !== floor.id) continue;
    onFloor.push(e);
    let layer = spriteLayer(e.sprite ? art.entries.get(e.sprite) : undefined, art.tokens.draw.overLightTag);
    if (layer === "characters" && (e.state === "ko" || e.state === "dead")) layer = "bodies";
    let list = sprites.get(layer);
    if (!list) sprites.set(layer, (list = []));
    list.push(e);
  }

  const light = cache.light.render(view, floor, art, frame.time, !!frame.reducedMotion);
  for (const o of view.detect?.observers ?? []) cache.lastCones.set(o.id, { range: o.range, cosHalf: o.cosHalf, kind: o.kind });
  cache.motion.prune(new Set(onFloor.map((e) => e.id)));
  cache.fx.update(view, frame.time, art);

  // Spotted shake (reduced motion: none), and during the caught beat the camera eases the catch point up to a third of
  // the screen height, so the iris sits in the top two thirds above the caught card (critic A17).
  const shake = cache.fx.shake(art, frame.time, !!frame.reducedMotion);
  let cam = frame.camera;
  if (frame.caught) {
    const K = (art.tokens.fx as { caught?: CaughtTokens } | undefined)?.caught;
    const u = K && !frame.reducedMotion ? Math.min(1, frame.caught.age / Math.max(1e-3, K.freezeS + K.closeS)) : 1;
    const e = u * u * (3 - 2 * u);
    const want = { x: frame.caught.x, y: frame.caught.y + vp.h / 6 / cam.zoom };
    cam = { ...cam, x: cam.x + (want.x - cam.x) * e, y: cam.y + (want.y - cam.y) * e };
  }
  if (shake.x || shake.y) cam = { ...cam, x: cam.x + shake.x, y: cam.y + shake.y };
  if (cam !== frame.camera) frame = { ...frame, camera: cam };

  const t = cameraTransform(frame.camera, vp);
  const api: Canvas2DApi = { ctx, art, frame, vp, px: 1 / frame.camera.zoom };
  const screenApi: Canvas2DApi = { ...api, px: 1 };
  const overlays = frame.overlays ?? [];
  for (const layer of art.order) {
    if (frame.photo && (layer === "hud" || layer === "detect.arcs")) continue;
    const screen = SCREEN_LAYERS.has(layer);
    const a = screen ? screenApi : api;
    const setUnits = () => (screen ? ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0) : ctx.setTransform(t.scale, 0, 0, t.scale, t.ox, t.oy));
    const draw = LAYERS[layer];
    if (draw) {
      ctx.save();
      setUnits();
      draw({ api: a, geo, tex, sprites, onFloor, light, cache });
      ctx.restore();
    }
    for (const o of overlays) {
      if (o.layer !== layer) continue;
      ctx.save();
      setUnits();
      (o as Canvas2DOverlay).draw(a, view);
      ctx.restore();
    }
  }
}

// Three or more lamps in one row on one switch group are a run of fluorescent fixtures over an aisle (art critic A4-13):
// each draws as a long tube along the row, so the line reads as one lit band. Fixtures only: the light stays the sim's.
function drawTubeRows(ctx: CanvasRenderingContext2D, art: ArtPack, onFloor: readonly Readonly<EntityView>[]): void {
  const rows = new Map<string, Readonly<EntityView>[]>();
  for (const e of onFloor) {
    if (!e.light?.on || !e.light.group) continue;
    const k = `${e.light.group}|${Math.round(e.y * 4)}`;
    const r = rows.get(k);
    if (r) r.push(e);
    else rows.set(k, [e]);
  }
  ctx.save();
  ctx.lineCap = "round";
  for (const r of rows.values()) {
    if (r.length < 3) continue;
    for (const e of r) {
      const col = tokenColor(art, e.light!.color);
      ctx.globalCompositeOperation = "screen";
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.35 * e.light!.intensity;
      ctx.lineWidth = 0.22;
      ctx.beginPath();
      ctx.moveTo(e.x - 0.8, e.y);
      ctx.lineTo(e.x + 0.8, e.y);
      ctx.stroke();
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = tokenColor(art, "hud.text");
      ctx.lineWidth = art.tokens.lines.normal ?? 0.05;
      ctx.beginPath();
      ctx.moveTo(e.x - 0.75, e.y);
      ctx.lineTo(e.x + 0.75, e.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Exits are the stairs and street exits; a sign more than 4 tiles from any is decoration (a yard sign hangs on the gate,
// a few tiles from the street beyond it).
function nearestExit(onFloor: readonly EntityView[], sign: EntityView): EntityView | undefined {
  let best: EntityView | undefined;
  let bestD = 16;
  for (const x of onFloor) {
    if (!isExitSprite(x.sprite)) continue;
    const d = (x.x - sign.x) ** 2 + (x.y - sign.y) ** 2;
    if (d < bestD) (best = x), (bestD = d);
  }
  return best;
}
