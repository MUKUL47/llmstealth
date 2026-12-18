import { INTENT_MAX, quantizeStick } from "@llmstealth/gameplay-base";
import type { MovePayload } from "@llmstealth/input";
import type { ArtPack, Frame } from "@llmstealth/render-canvas2d";
import type { IsoRenderer, IsoSim } from "./iso-renderer.js";

// Must match the iso renderer's camera yaw; kept here so input code never loads Three.js.
const YAW_DEG = 45;
const YAW = (YAW_DEG * Math.PI) / 180;

// The isometric view switch for the demo. Three.js is only fetched the first time the view is turned on, so the 2D
// game never pays for it.
export class IsoView {
  private r: IsoRenderer | undefined;
  private loading: Promise<void> | undefined;
  private wanted = false;
  private sim: IsoSim | undefined;
  private waiters: ((r: IsoRenderer) => void)[] = [];

  constructor(
    private readonly stage: HTMLElement,
    private readonly art: () => ArtPack,
  ) {}

  get active(): boolean {
    return this.wanted && !!this.r;
  }

  set(on: boolean): void {
    this.wanted = on;
    if (on && !this.r) {
      this.loading ??= import("./iso-renderer.js").then((m) => {
        this.r = new m.IsoRenderer();
        if (this.sim) this.r.setSim(this.sim);
        this.r.mount(this.stage, this.art());
        for (const w of this.waiters.splice(0)) w(this.r);
        this.r.setActive(this.wanted);
      });
      return;
    }
    this.r?.setActive(on);
  }

  // The level id and map names, so the renderer can load the level's forge set and bind entities to its nodes.
  bindSim(sim: IsoSim): void {
    this.sim = sim;
    this.r?.setSim(sim);
  }

  // The renderer once the view has been turned on at least once; for per-frame updaters and node lookups.
  get renderer(): IsoRenderer | undefined {
    return this.r;
  }

  whenReady(): Promise<IsoRenderer> {
    return this.r ? Promise.resolve(this.r) : new Promise((res) => this.waiters.push(res));
  }

  toggle(): void {
    this.set(!this.wanted);
  }

  cycleQuality(): void {
    this.r?.cycleQuality();
  }

  setArt(art: ArtPack): void {
    this.r?.setArt(art);
  }

  // False leaves the frame to the 2D renderer.
  draw(frame: Frame): boolean {
    if (!this.active) return false;
    this.r!.draw(frame);
    return true;
  }

  // h: metres above the floor (default chest height).
  toScreen(p: { x: number; y: number }, h?: number): { x: number; y: number } {
    return this.r!.project(p, h);
  }

  // The floor point and its tile under a CSS px position (the iso pick ray).
  toWorld(sx: number, sy: number): { x: number; y: number; tx: number; ty: number } | undefined {
    return this.r!.unproject(sx, sy);
  }

  // Mouse wheel zoom of the follow camera, 0.7x to 2.6x.
  zoom(deltaY: number): void {
    this.r?.followCam.wheel(deltaY);
  }

  // Keys and the stick are screen directions; in the iso view screen up is a diagonal on the map.
  move(mv: MovePayload): MovePayload {
    if (!this.active || (mv.ix === 0 && mv.iy === 0)) return mv;
    const c = Math.cos(YAW);
    const s = Math.sin(YAW);
    const x = (mv.ix * c + mv.iy * s) / INTENT_MAX;
    const y = (-mv.ix * s + mv.iy * c) / INTENT_MAX;
    return { ...quantizeStick(x, y, 0), gait: mv.gait };
  }

  // A screen-space facing (degrees, clockwise from screen right) to map degrees.
  face(deg: number): number {
    return this.active ? (((deg - YAW_DEG) % 360) + 360) % 360 : deg;
  }
}
