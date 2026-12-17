import {
  SCREEN_LAYERS,
  cameraTransform,
  fitZoom,
  interactClass,
  worldToScreen,
  hash01,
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
import { drawArcs, drawCones, drawEdgePings, drawHeard, drawHud, drawNoise, drawPeeks, heardPings } from "./detect-draw.js";
import { charPose, doorSwing, drawWearTrim, drawCharacterShadows, drawDoorLeaf, drawDownPose, drawFeet, drawShoulders, motionTokens } from "./polish.js";
import type { FloorTexture } from "./floor-texture.js";
import { lightSeed, type LightFrame } from "./lightmap.js";
import { darkStyleOf, drawBadge, drawInteractFx } from "./interactive.js";
import { edgeSolidRect, floorOf, type FloorGeometry, type GeometryCache } from "./scene.js";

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
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = tokenColor(art, body?.stroke ?? "furniture.line");
  ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

// Open is solid.active false; a locked door shows the pack's locked icon only while it is shut.
export function doorLook(e: Readonly<EntityView>, art: ArtPack): { icon: string; state?: "open" } {
  const D = art.tokens.structure.door;
  if (e.active === false) return { icon: e.sprite ?? D.icon, state: "open" };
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
  if (icon && art.drawer) {
    art.drawer.drawIcon(ctx, icon, art, { x: e.x, y: e.y, rot: rad(e.rot), alpha: e.alpha ?? 1, ...variantOpts(e), ...(look.state ? { state: look.state } : {}) });
    return;
  }
  doorFallback(api, e, edge, look.state === "open", !!e.locked);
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
    const alpha = (e.alpha ?? 1) * alphaScale;
    if (icon && art.drawer) {
      art.drawer.drawIcon(ctx, icon, art, { x: e.x, y: e.y, rot: rad(e.rot), alpha, ...variantOpts(e), ...(e.state ? { state: e.state } : {}) });
      continue;
    }
    placeholder(api, e, alpha);
  }
}

// How far the camera has zoomed out toward the whole-map fit: 0 at play zoom (scale.tilePx), 1 at the overview.
function overviewK(api: Canvas2DApi, geo: FloorGeometry): number {
  const play = api.art.tokens.scale.tilePx;
  const fit = fitZoom(geo.size, api.vp, 8);
  if (play <= fit) return 0;
  return Math.min(1, Math.max(0, (play - api.frame.camera.zoom) / (play - fit)));
}

// Peak alpha of a last-seen marker: tokens.ghost.peakAlpha once the art pack has it.
const GHOST_ALPHA = 0.35;

// A faint, dashed copy of the character where the player last saw him, facing as he was.
function drawGhosts(api: Canvas2DApi, floorId: number): void {
  const { ctx, art } = api;
  for (const g of api.frame.view.ghosts ?? []) {
    if (g.floor !== floorId || g.fade <= 0) continue;
    const icon = g.sprite ? art.icons.get(g.sprite) : undefined;
    if (!icon || !art.drawer) continue;
    art.drawer.drawIcon(ctx, g.sprite === "player.basic" ? playerIcon(icon) : icon, art, { x: g.x, y: g.y, rot: rad(g.rot), alpha: ((art.tokens.ghost as { peakAlpha?: number } | undefined)?.peakAlpha ?? GHOST_ALPHA) * g.fade, state: "hidden", entityId: g.id });
  }
}

const oneMark = new WeakMap<IconDef, IconDef>();

// Critic F11: the player glyph showed two heading marks (the triangle and the ring tick) that could disagree; the
// triangle stays, the tick outside the ring goes, in every state.
export function playerIcon(icon: IconDef): IconDef {
  let out = oneMark.get(icon);
  if (out) return out;
  const drop = (prims: unknown[]) => prims.filter((p) => (p as Prim).t !== "line");
  const states = icon.states ? Object.fromEntries(Object.entries(icon.states).map(([k, v]) => [k, Array.isArray(v) ? drop(v) : v])) : undefined;
  out = { ...icon, prims: drop(icon.prims), ...(icon.variants ? { variants: icon.variants.map((v) => ({ prims: drop(v.prims) })) } : {}), ...(states ? { states } : {}) };
  oneMark.set(icon, out);
  return out;
}

// STYLE.md "Characters": feet under the body, the icon at the head angle (rot, which the cone follows) scaled by the
// stride bob, then two shoulder arcs at the body angle. Without motion tokens or a drawer: the plain icon.
function drawCharacters(input: LayerInput): void {
  const { api, sprites, cache } = input;
  const { ctx, art, frame } = api;
  const M = motionTokens(art);
  if (!M || !art.drawer) return drawSprites(input, "characters");
  const reduced = !!frame.reducedMotion;
  const CS = (art.tokens.scale as { overview?: { charScale: number } }).overview?.charScale ?? 1;
  const charScale = 1 + (CS - 1) * overviewK(api, input.geo);
  drawGhosts(api, input.geo.floor.id);
  for (const e of sprites.get("characters") ?? []) {
    if (e.sprite && art.entries.get(e.sprite)?.tags.includes(EDITOR_ONLY)) continue;
    const raw = e.sprite ? art.icons.get(e.sprite) : undefined;
    const icon = raw && e.sprite === "player.basic" ? playerIcon(raw) : raw;
    if (!icon) {
      placeholder(api, e, e.alpha ?? 1);
      continue;
    }
    const s = cache.motion.step(e, frame.time, M);
    const pose0 = charPose(M, s, e.state, frame.time, e.id * 1.7, reduced);
    const pose = { ...pose0, scale: pose0.scale * charScale };
    drawFeet(ctx, art, M, e, s, pose);
    ctx.save();
    if (pose.lean) ctx.translate(Math.cos(rad(s.body)) * pose.lean, Math.sin(rad(s.body)) * pose.lean);
    ctx.translate(e.x, e.y);
    ctx.scale(pose.scale, pose.scale);
    ctx.translate(-e.x, -e.y);
    art.drawer.drawIcon(ctx, icon, art, { x: e.x, y: e.y, rot: rad(e.rot), alpha: e.alpha ?? 1, ...variantOpts(e), ...(e.state ? { state: e.state } : {}) });
    ctx.restore();
    drawShoulders(ctx, art, M, e, s, pose, e.state === "alert" ? tokenColor(art, "state.alert") : undefined);
  }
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

// An angled wall's band: its own width (the sim's capsule), grown by `grow` on each side. Round ends close the joint
// where it meets a grid wall or another angled wall at any angle.
function strokeWalls(ctx: CanvasRenderingContext2D, walls: readonly WallChain[], color: string, grow: number): void {
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const w of walls) {
    ctx.lineWidth = Math.max(0, w.width + 2 * grow);
    ctx.beginPath();
    polyline(ctx, w.pts);
    ctx.stroke();
  }
}

// Glass ("move" walls) after tokens.structure.window: a see-through tinted band with a hair line down its middle, so
// the floor and light behind it still show.
function drawGlass({ ctx, art }: Canvas2DApi, walls: readonly WallChain[]): void {
  const W = (art.tokens.structure as { window?: { fill: string; line: string; lineWidth: string; alpha?: number } }).window;
  const glass = walls.filter((w) => w.blocks === "move");
  if (!glass.length) return;
  ctx.save();
  ctx.globalAlpha = W?.alpha ?? 0.45;
  strokeWalls(ctx, glass, tokenColor(art, W?.fill ?? "glass"), 0);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = tokenColor(art, W?.line ?? "glass.line");
  ctx.lineWidth = art.tokens.lines[W?.lineWidth ?? "hair"] ?? 0.02;
  ctx.lineCap = "butt";
  for (const w of glass) {
    ctx.beginPath();
    polyline(ctx, w.pts);
    ctx.stroke();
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
    if (layer) api.ctx.drawImage(layer.canvas, 0, 0, layer.w, layer.h);
    drawCharacterShadows(api.ctx, api.art, sprites.get("characters") ?? [], api.frame.view.detect?.lightField);
  },

  // Down poses (knocked out, dead) lie under the standing characters.
  bodies({ api, sprites }) {
    const M = motionTokens(api.art);
    for (const e of sprites.get("bodies") ?? []) {
      if (M) drawDownPose(api.ctx, api.art, M, e);
      else {
        const icon = e.sprite ? api.art.icons.get(e.sprite) : undefined;
        if (icon && api.art.drawer) api.art.drawer.drawIcon(api.ctx, icon, api.art, { x: e.x, y: e.y, rot: rad(e.rot), alpha: e.alpha ?? 1, ...(e.state ? { state: e.state } : {}) });
      }
    }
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
    api.ctx.globalCompositeOperation = "screen";
    api.ctx.drawImage(light.wash, 0, 0, light.w, light.h);
    api.ctx.globalCompositeOperation = "source-over";
    drawDark(api, cache, "props");
  },

  emissive({ api, onFloor }) {
    const { ctx, art, frame } = api;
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
          prims.push({ ...p, fill: target ? "interactive.objective" : on ? E.ledOn : E.ledOff, a: on ? E.ledOnAlpha : E.ledOffAlpha });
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
        ctx.fillStyle = tokenColor(art, E.exitSign.color);
        ctx.fillText(E.exitSign.text, e.x, e.y);
      }
    }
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
    for (const { rect: [x, y, w, h] } of geo.edgeBands) ctx.fillRect(x - b, y - b, w + 2 * b, h + 2 * b);
    strokeWalls(ctx, solidWalls, tokenColor(art, E.fill), b);
    drawGlass(api, geo.walls);
    ctx.fillStyle = tokenColor(art, E.core);
    ctx.globalAlpha = E.coreAlpha;
    for (const { rect: [x, y, w, h], blocks } of geo.edgeBands) if (blocks === "both") ctx.fillRect(x + k, y + k, w - 2 * k, h - 2 * k);
    strokeWalls(ctx, solidWalls.filter((w) => w.blocks === "both"), tokenColor(art, E.core), -k);
    // Windows ("move") and screens ("sight"): hollow band with a hair line along the grid line, dashed for "sight".
    ctx.strokeStyle = tokenColor(art, E.core);
    ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
    for (const { rect: [x, y, w, h], blocks, axis } of geo.edgeBands) {
      if (blocks === "both") continue;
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
    for (const e of [...items, ...extra]) drawBadge(ctx, art, e, mission, badgeScale);
  },

  cones({ api, geo, cache }) {
    const { view } = api.frame;
    if (view.detect) drawCones(api, view.detect, geo.floor.id, cache.detect.segments(view, geo.floor, api.art), cache.detect);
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

  "detect.arcs"({ api, geo, cache }) {
    if (api.frame.view.detect) drawArcs(api, api.frame.view.detect, geo.floor.id, cache.detect);
  },

  hud({ api, cache }) {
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
  if (u >= 1) {
    ctx.font = art.tokens.font.replace("{size}", String(K.textPx));
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = tokenColor(art, K.ring);
    ctx.fillText(K.text, p.x, p.y + end + 8);
  }
  ctx.restore();
}

export function layerHasDrawer(layer: LayerId): boolean {
  return layer in LAYERS;
}

// DOM-free on purpose: tests drive it with a recording context, the renderer with a real canvas.
export function drawFrame(ctx: CanvasRenderingContext2D, art: ArtPack, frame: Frame, vp: Viewport, cache: GeometryCache): void {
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
  cache.motion.prune(new Set(onFloor.map((e) => e.id)));

  const t = cameraTransform(frame.camera, vp);
  const api: Canvas2DApi = { ctx, art, frame, vp, px: 1 / frame.camera.zoom };
  const screenApi: Canvas2DApi = { ...api, px: 1 };
  const overlays = frame.overlays ?? [];
  for (const layer of art.order) {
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
