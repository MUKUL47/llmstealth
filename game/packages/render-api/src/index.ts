import type { EntityId } from "@llmstealth/core";
import type { MapData } from "@llmstealth/schema";
import type { ArtPack } from "./art.js";
import type { Camera, Viewport } from "./camera.js";
import type { LayerId } from "./layers.js";
import type { DetectView } from "./detect.js";
import type { LightView } from "./light.js";

export * from "./art.js";
export * from "./camera.js";
export * from "./layers.js";
export * from "./light.js";
export * from "./detect.js";

// An edge solid's run on the grid lines (door, partition): "h" lies on line y from x to x+len, "v" on line x from y.
export interface EdgeView {
  axis: "h" | "v";
  x: number;
  y: number;
  len: number;
}

export interface EntityView {
  id: EntityId;
  // Tiles, the point the sprite is centred on.
  x: number;
  y: number;
  floor: number;
  // Degrees, like Transform.rot.
  rot: number;
  // Icon id in the art pack; absent or unknown draws a placeholder.
  sprite?: string;
  // Explicit icon variant; absent lets the art pack pick one from the entity id.
  variant?: number;
  state?: string;
  alpha?: number;
  // Present for edge solids: drawn at their collision box instead of as a free sprite.
  edge?: EdgeView;
  // solid.active; absent means true. A door with active false is open.
  active?: boolean;
  // lockable.locked.
  locked?: boolean;
  // solid.blocks; absent means "both".
  blocks?: "move" | "sight" | "both";
  // Present when the entity carries a light (lamps, screens, rack LEDs, the player's glow).
  light?: LightView;
  // Tile box [x, y, w, h] of an active tile solid that blocks sight (racks, shelves): cones stop at it.
  sightBox?: readonly [number, number, number, number];
  // Tile box of an active low tile solid (desks, crates): ground observers' cones show a soft shadow behind it.
  coverBox?: readonly [number, number, number, number];
}

// Read-only on purpose: a renderer gets plain data, never the World.
export interface WorldView {
  readonly tick: number;
  readonly map: Readonly<MapData>;
  // Floor id to draw; the first floor when absent.
  readonly floor?: number;
  readonly entities: readonly Readonly<EntityView>[];
  // Observers, their meters and the HUD state; absent draws no cones, arcs or HUD.
  readonly detect?: DetectView;
}

// A module's extra drawing (cones, noise rings, debug paths) in one of the art pack's layers. Api is renderer-specific:
// the canvas-2D renderer passes its context already in tile units (or CSS px for screen layers).
export interface Overlay<Api = unknown> {
  readonly id: string;
  readonly layer: LayerId;
  draw(api: Api, view: WorldView): void;
}

export interface Frame {
  view: WorldView;
  camera: Camera;
  // Fraction of the way from the last sim tick to the next, for interpolation.
  alpha: number;
  // Render clock in seconds, for flicker and ambient animation; never the sim clock.
  time: number;
  overlays?: readonly Overlay[];
  // prefers-reduced-motion: no spotted pulse.
  reducedMotion?: boolean;
}

export interface Pick {
  x: number;
  y: number;
  entity?: EntityId;
}

export interface Renderer {
  readonly id: string;
  mount(el: HTMLElement, art: ArtPack): void;
  // CSS size of the mounted element, so callers can clamp or fit the camera before drawing.
  viewport(): Viewport;
  draw(frame: Frame): void;
  // Screen position (CSS px, relative to the mounted element) to world tiles, using the camera of the last frame.
  pick(screenX: number, screenY: number): Pick;
  dispose(): void;
}
