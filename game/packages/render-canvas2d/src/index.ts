import { screenToWorld, type ArtPack, type Camera, type Frame, type Pick, type Renderer, type Viewport, type WorldView } from "@llmstealth/render-api";
import { drawFrame } from "./draw.js";
import type { SoundCue } from "./detect-draw.js";
import { GeometryCache } from "./scene.js";
import type { CanvasFactory } from "./floor-texture.js";

const domCanvas: CanvasFactory = (w, h, opts) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", opts?.readback ? { willReadFrequently: true } : undefined);
  return ctx ? { canvas, ctx } : undefined;
};

export * from "@llmstealth/render-api";
export { doorLook, drawFrame, layerHasDrawer, type Canvas2DApi, type Canvas2DOverlay } from "./draw.js";
export { GeometryCache, buildFloorGeometry, edgeRect, edgeSolidRect, type EdgeBand, type FloorArea, type FloorGeometry, type Rect } from "./scene.js";
export { DetectCache, SoundRings, drawArcs, drawCones, drawHud, drawNoise, drawPeeks, hexA, noiseRing, peekAlpha, type SoundCue } from "./detect-draw.js";
export { ContactShadows, FlipClock, MotionCache, charPose, doorSwing, heightClass, lightOnFactor, placeLabels, type LabelSpot } from "./polish.js";
export { Lightmap, lightSeed, rgbOf, type LightFrame } from "./lightmap.js";
export { emissivePrims, variantPrims, type EmissivePrims } from "./draw.js";
export { MAX_TEXTURE_PX, buildFloorTexture, seeded, type CanvasFactory, type FloorTexture, type OffscreenSurface } from "./floor-texture.js";

// Tiles from an entity's centre within which a click selects it.
const PICK_RADIUS = 1.2;

export class Canvas2DRenderer implements Renderer {
  readonly id = "canvas2d";

  private el: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private art: ArtPack | null = null;
  private readonly cache = new GeometryCache(domCanvas);
  private last: { camera: Camera; vp: Viewport; view: WorldView } | null = null;

  mount(el: HTMLElement, art: ArtPack): void {
    this.el = el;
    this.art = art;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%";
    el.appendChild(canvas);
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
  }

  viewport(): Viewport {
    return { w: this.el?.clientWidth ?? 0, h: this.el?.clientHeight ?? 0, dpr: window.devicePixelRatio || 1 };
  }

  draw(frame: Frame): void {
    const { canvas, ctx, art } = this;
    if (!canvas || !ctx || !art) return;
    const vp = this.viewport();
    if (vp.w === 0 || vp.h === 0) return;
    // Reading the size every frame replaces a ResizeObserver: a resize then never draws one stretched frame.
    const pw = Math.round(vp.w * vp.dpr);
    const ph = Math.round(vp.h * vp.dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    drawFrame(ctx, art, frame, vp, this.cache);
    this.last = { camera: frame.camera, vp, view: frame.view };
  }

  // Sound you can see (critic A1): the audio listener's onCue hands each positional sound here; the ring grows to its
  // reach over the next frames, fainter when muffled, with an edge ping when it is off-screen.
  pushSoundRing(c: SoundCue): void {
    this.cache.sounds.push(c);
  }

  pick(screenX: number, screenY: number): Pick {
    if (!this.last) return { x: 0, y: 0 };
    const { camera, vp, view } = this.last;
    const w = screenToWorld(camera, vp, { x: screenX, y: screenY });
    const floor = view.floor ?? view.map.floors[0]?.id;
    let best: Pick = w;
    let bd = PICK_RADIUS;
    for (const e of view.entities) {
      if (e.floor !== floor) continue;
      const d = Math.hypot(e.x - w.x, e.y - w.y);
      if (d < bd) {
        bd = d;
        best = { ...w, entity: e.id };
      }
    }
    return best;
  }

  dispose(): void {
    this.canvas?.remove();
    this.el = this.canvas = this.ctx = this.art = null;
    this.last = null;
  }
}
