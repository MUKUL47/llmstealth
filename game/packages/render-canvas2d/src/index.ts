import type { ArtPack, Overlay, Renderer, WorldView } from "@llmstealth/render-api";
import type { MapData } from "@llmstealth/schema";
import { dark, light, type Palette } from "./palette.js";

interface Layout {
  scale: number;
  ox: number;
  oy: number;
}

const MARGIN = 0.03;
const GRID_TILES = 4;
// Fractional device-pixel edges would leave anti-aliased seams where rooms meet walls; walls are drawn over the bleed.
const BLEED = 0.04;

export class Canvas2DRenderer implements Renderer {
  readonly id = "canvas2d";

  private el: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private staticLayer: HTMLCanvasElement | null = null;
  private dpr = 1;
  private map: Readonly<MapData> | null = null;
  private layout: Layout = { scale: 1, ox: 0, oy: 0 };
  private resizeObs: ResizeObserver | null = null;
  private scheme: MediaQueryList | null = null;
  private dirty = true;
  private readonly onScheme = () => {
    this.dirty = true;
  };

  mount(el: HTMLElement, _art: ArtPack): void {
    this.el = el;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%";
    el.appendChild(canvas);
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.resizeObs = new ResizeObserver(() => {
      this.dirty = true;
    });
    this.resizeObs.observe(el);
    this.scheme = window.matchMedia("(prefers-color-scheme: dark)");
    this.scheme.addEventListener("change", this.onScheme);
  }

  draw(view: WorldView, _alpha: number, _overlays: Overlay[]): void {
    const { canvas, ctx, el } = this;
    if (!canvas || !ctx || !el) return;

    const dpr = window.devicePixelRatio || 1;
    if (this.dirty || dpr !== this.dpr || view.map !== this.map) {
      const cssW = el.clientWidth;
      const cssH = el.clientHeight;
      if (cssW === 0 || cssH === 0) return;
      this.dpr = dpr;
      this.map = view.map;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      this.layout = fit(view.map, cssW, cssH);
      this.staticLayer = this.buildStatic(view.map, canvas.width, canvas.height);
      this.dirty = false;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.staticLayer!, 0, 0);
  }

  pick(screenX: number, screenY: number): { x: number; y: number } {
    const { scale, ox, oy } = this.layout;
    const tile = this.map?.tile ?? 1;
    return { x: (screenX - ox) / (scale * tile), y: (screenY - oy) / (scale * tile) };
  }

  dispose(): void {
    this.resizeObs?.disconnect();
    this.scheme?.removeEventListener("change", this.onScheme);
    this.canvas?.remove();
    this.el = this.canvas = this.ctx = this.staticLayer = null;
  }

  private buildStatic(map: Readonly<MapData>, pxW: number, pxH: number): HTMLCanvasElement {
    const off = document.createElement("canvas");
    off.width = pxW;
    off.height = pxH;
    const c = off.getContext("2d")!;
    const pal: Palette = this.scheme?.matches ? dark : light;
    const { scale, ox, oy } = this.layout;
    const k = this.dpr;
    const t = map.tile;

    c.fillStyle = pal.bg;
    c.fillRect(0, 0, pxW, pxH);

    // Everything below is in tile units; a tile is `tile` design px scaled to the screen.
    c.setTransform(k * scale * t, 0, 0, k * scale * t, k * ox, k * oy);
    const floor = map.floors[0];
    if (!floor) return off;

    c.fillStyle = pal.threshold;
    c.fillRect(0, 0, map.size.w, map.size.h);

    const lineW = 1 / (scale * t);
    floor.rooms.forEach((r, i) => {
      const { x, y, w, h } = r.rect;
      c.fillStyle = pal.floors[i % pal.floors.length]!;
      c.fillRect(x - BLEED, y - BLEED, w + 2 * BLEED, h + 2 * BLEED);
      c.strokeStyle = pal.grid;
      c.lineWidth = lineW;
      c.beginPath();
      for (let gx = GRID_TILES; gx < w; gx += GRID_TILES) {
        c.moveTo(x + gx, y);
        c.lineTo(x + gx, y + h);
      }
      for (let gy = GRID_TILES; gy < h; gy += GRID_TILES) {
        c.moveTo(x, y + gy);
        c.lineTo(x + w, y + gy);
      }
      c.stroke();
      if (!r.lit) {
        c.fillStyle = pal.shade;
        c.fillRect(x - BLEED, y - BLEED, w + 2 * BLEED, h + 2 * BLEED);
      }
    });

    c.fillStyle = pal.wall;
    for (const w of floor.walls) c.fillRect(w.x, w.y, w.w, w.h);

    const fontCss = Math.min(16, Math.max(9, scale * 14));
    const fontTiles = fontCss / (scale * t);
    c.font = `700 ${fontTiles}px system-ui, "Segoe UI", sans-serif`;
    c.textBaseline = "alphabetic";
    const ls = (c as unknown as { letterSpacing?: string });
    if ("letterSpacing" in c) ls.letterSpacing = `${fontTiles * 0.08}px`;
    for (const r of floor.rooms) {
      c.fillStyle = r.lit ? pal.label : pal.labelDark;
      c.fillText(r.label.toUpperCase(), r.rect.x + fontTiles * 0.9, r.rect.y + r.rect.h - fontTiles * 0.9);
    }
    return off;
  }
}

function fit(map: Readonly<MapData>, cssW: number, cssH: number): Layout {
  const mw = map.size.w * map.tile;
  const mh = map.size.h * map.tile;
  const m = Math.min(cssW, cssH) * MARGIN;
  const scale = Math.min((cssW - 2 * m) / mw, (cssH - 2 * m) / mh);
  return { scale, ox: (cssW - mw * scale) / 2, oy: (cssH - mh * scale) / 2 };
}
