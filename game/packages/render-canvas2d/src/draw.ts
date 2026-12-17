import {
  SCREEN_LAYERS,
  cameraTransform,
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
} from "@llmstealth/render-api";
import { drawArcs, drawCones, drawHud, drawNoise } from "./detect-draw.js";
import type { FloorTexture } from "./floor-texture.js";
import { lightSeed, type LightFrame } from "./lightmap.js";
import { darkStyleOf, drawInteractFx } from "./interactive.js";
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
    if (p.fill.startsWith("light.")) e.strips.push(p);
    else if (p.fill === E.ledOn && p.t === "circle") e.leds.push(p);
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

function drawDoor(api: Canvas2DApi, e: Readonly<EntityView>, edge: EdgeView): void {
  const { ctx, art } = api;
  const look = doorLook(e, art);
  const icon = art.icons.get(look.icon);
  if (icon && art.drawer) {
    art.drawer.drawIcon(ctx, icon, art, { x: e.x, y: e.y, rot: rad(e.rot), alpha: e.alpha ?? 1, ...variantOpts(e), ...(look.state ? { state: look.state } : {}) });
    return;
  }
  doorFallback(api, e, edge, look.state === "open", !!e.locked);
}

function drawSprites({ api, sprites }: LayerInput, layer: LayerId, alphaScale = 1): void {
  const { ctx, art } = api;
  for (const e of sprites.get(layer) ?? []) {
    if (e.sprite && art.entries.get(e.sprite)?.tags.includes(EDITOR_ONLY)) continue;
    if (e.edge) {
      // Doors are the edge pieces of the doors layer; any other edge solid is a thin prop such as a partition.
      if (layer === "doors") drawDoor(api, e, e.edge);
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

  "floor.texture"({ api, tex }) {
    if (!tex) return;
    api.ctx.drawImage(tex.canvas, 0, 0, tex.w, tex.h);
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
        P.leds.forEach((p, k) => {
          const on = hash01(Math.floor(t * (2 + k)) + seed + k) > 0.35;
          prims.push({ ...p, fill: on ? E.ledOn : E.ledOff, a: on ? E.ledOnAlpha : E.ledOffAlpha });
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
    ctx.fillStyle = tokenColor(art, B.fill);
    for (const r of geo.blocks) ctx.fillRect(...r);
    ctx.globalAlpha = B.rimAlpha;
    ctx.fillStyle = tokenColor(art, B.rim);
    for (const r of geo.rims) ctx.fillRect(...r);
    ctx.globalAlpha = 1;
  },

  edges({ api, geo }) {
    const { ctx, art } = api;
    const E = art.tokens.structure.edge;
    const b = E.bleed;
    const k = E.coreInset;
    // Every fill first, then every core, so where two runs overlap at a corner no fill covers a core.
    ctx.fillStyle = tokenColor(art, E.fill);
    for (const { rect: [x, y, w, h] } of geo.edgeBands) ctx.fillRect(x - b, y - b, w + 2 * b, h + 2 * b);
    ctx.fillStyle = tokenColor(art, E.core);
    ctx.globalAlpha = E.coreAlpha;
    for (const { rect: [x, y, w, h], blocks } of geo.edgeBands) if (blocks === "both") ctx.fillRect(x + k, y + k, w - 2 * k, h - 2 * k);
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
    ctx.globalAlpha = 1;
  },

  doors: (input) => drawSprites(input, "doors"),

  "props.over": (input) => {
    const { api, sprites } = input;
    const f = api.frame;
    // Halos go under every usable icon at once, so one item's halo never covers a neighbour's icon.
    for (const e of sprites.get("props.over") ?? []) drawInteractFx(api.ctx, api.art, e, f.time, !!f.reducedMotion, api.px);
    drawSprites(input, "props.over", api.art.tokens.draw.overLightAlpha);
  },

  cones({ api, geo, cache }) {
    const { view } = api.frame;
    if (view.detect) drawCones(api, view.detect, geo.floor.id, cache.detect.segments(view, geo.floor, api.art), cache.detect);
  },

  noise({ api }) {
    if (api.frame.view.detect) drawNoise(api, api.frame.view.detect);
  },

  characters: (input) => drawSprites(input, "characters"),

  labels({ api, geo }) {
    const { ctx, art } = api;
    const L = art.tokens.label;
    ctx.font = art.tokens.font.replace("{size}", String(L.size));
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = tokenColor(art, L.color);
    for (const r of geo.floor.rooms) {
      if (!r.label) continue;
      const txt = L.case === "upper" ? r.label.toUpperCase() : r.label;
      ctx.fillText(txt, r.rect.x + L.inset[0], r.rect.y + r.rect.h - L.inset[1]);
    }
  },

  "detect.arcs"({ api, geo, cache }) {
    if (api.frame.view.detect) drawArcs(api, api.frame.view.detect, geo.floor.id, cache.detect);
  },

  hud({ api }) {
    if (api.frame.view.detect) drawHud(api, api.frame.view.detect);
  },
};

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
    const layer = spriteLayer(e.sprite ? art.entries.get(e.sprite) : undefined, art.tokens.draw.overLightTag);
    let list = sprites.get(layer);
    if (!list) sprites.set(layer, (list = []));
    list.push(e);
  }

  const light = cache.light.render(view, floor, art, frame.time, !!frame.reducedMotion);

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
