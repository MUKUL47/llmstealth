import type { EntityId } from "@llmstealth/core";
import type { MapData } from "@llmstealth/schema";
import type { ArtPack } from "./art.js";
import type { Camera, Viewport } from "./camera.js";
import type { LayerId } from "./layers.js";
import type { DetectView, PeekView } from "./detect.js";
import type { MissionView } from "./interact.js";
import type { LightView } from "./light.js";

export * from "./art.js";
export * from "./camera.js";
export * from "./layers.js";
export * from "./light.js";
export * from "./detect.js";
export * from "./walls.js";
export * from "./interact.js";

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
  // interactable.enabled false: a switched-off exit, terminal or device. Absent means enabled.
  disabled?: boolean;
  // solid.blocks; absent means "both".
  blocks?: "move" | "sight" | "both";
  // Present when the entity carries a light (lamps, screens, rack LEDs, the player's glow).
  light?: LightView;
  // Tile box [x, y, w, h] of an active tile solid that blocks sight (racks, shelves): cones stop at it.
  sightBox?: readonly [number, number, number, number];
  // Tile box of an active low tile solid (desks, crates): ground observers' cones show a soft shadow behind it.
  coverBox?: readonly [number, number, number, number];
  // A down body being dragged: where its carrier stands (tiles) and faces (degrees). The renderer trails the body
  // behind on a rope with grip lines instead of drawing it under the carrier.
  carrier?: { x: number; y: number; rot: number };
  // A knocked-out character: the share of its knockout time still left, 1 just down, 0 waking.
  wake?: number;
  // A takedown under way (render only): the player holds `target`, u 0..1 of the hold.
  hold?: { target: EntityId; u: number };
  // A facility clock step will change this entity (the vault's time lock): the share of the step's warning lead still
  // left, 1 at the warning, 0 as it fires. Absent outside a warning.
  countdown?: number;
}

// A light change the facility clock only announces on clock_step (E1): light_pulse flares the lamps ("pulse"),
// light_ramp and a step's `lights` strike them on like fluorescent tubes ("strike"). Seconds since the step, and the
// ramp's own length (0 for a pulse).
export interface ClockLightView {
  kind: "pulse" | "strike";
  lights: readonly EntityId[];
  age: number;
  seconds: number;
}

// A thrown item in flight (distractions Projectile): from x0, y0 to x1, y1 in tiles, u 0..1 of its flight.
export interface ThrowView {
  id: EntityId;
  item: string;
  floor: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  u: number;
}

// Read-only on purpose: a renderer gets plain data, never the World.
// Where a character was last seen, fading from 1 to 0 over the ghost time.
export interface GhostView {
  id: EntityId;
  x: number;
  y: number;
  rot: number;
  floor: number;
  sprite?: string;
  fade: number;
}

// A footstep heard from a guard the player cannot see: a pulse at his position, no icon, cone or facing.
export interface HeardView {
  x: number;
  y: number;
  floor: number;
  // Seconds since the step.
  age: number;
  // 0..100 hearing level, and whether it was a running step.
  level: number;
  run: boolean;
}

export interface WorldView {
  readonly tick: number;
  readonly map: Readonly<MapData>;
  // Floor id to draw; the first floor when absent.
  readonly floor?: number;
  readonly entities: readonly Readonly<EntityView>[];
  // Observers, their meters and the HUD state; absent draws no cones, arcs or HUD.
  readonly detect?: DetectView;
  // What the mission marks now: only the current objective glows (tokens.interactive.classes).
  readonly mission?: MissionView;
  // Footsteps of hidden guards the player hears.
  readonly heard?: readonly HeardView[];
  // Last-seen markers of characters the player can no longer see (client PlayerView).
  readonly ghosts?: readonly GhostView[];
  // Door peeks under way (actions `peek {door, side}`): cones and light behind the door are revealed for a moment.
  readonly peek?: readonly PeekView[];
  // Thrown items in the air; a throw that drops out of the list has landed (puff at x1, y1).
  readonly throws?: readonly ThrowView[];
  // Torches of guards the player cannot see (tiles, degrees): never drawn themselves, only as light moving in the gap
  // under a closed door between them and the player.
  readonly torches?: readonly { x: number; y: number; rot: number; floor: number }[];
  // Clock-driven light beats still playing.
  readonly clockLights?: readonly ClockLightView[];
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
  // prefers-reduced-motion: no spotted pulse, walk cycle, door swing or flicker-on.
  reducedMotion?: boolean;
  // The player's text-size setting; canvas HUD text scales with it like the DOM panels do.
  textScale?: number;
  // The caught beat (tokens.fx.caught): where the player was caught, tiles, and seconds since. The host freezes the
  // sim for freezeS itself; the renderer draws the iris closing on that point, then the word.
  caught?: { x: number; y: number; age: number };
  // Photo mode: the world only, no detection arcs, meters, pings or vignette.
  photo?: boolean;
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
