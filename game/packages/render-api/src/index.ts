import type { EntityId } from "@llmstealth/core";
import type { MapData } from "@llmstealth/schema";

export interface EntityView {
  id: EntityId;
  x: number;
  y: number;
  floor: number;
  rot: number;
}

// Read-only on purpose: a renderer gets plain data, never the World.
export interface WorldView {
  readonly tick: number;
  readonly map: Readonly<MapData>;
  readonly entities: readonly Readonly<EntityView>[];
}

// Filled in by the art-pack step; the field exists so mount() keeps its final shape.
export interface ArtPack {
  readonly id: string;
}

export type OverlayLayer = "floor" | "shade" | "walls" | "top";

// Draw hooks are renderer-specific, so only the identity lives here for now.
export interface Overlay {
  readonly id: string;
  readonly layer: OverlayLayer;
}

export interface Renderer {
  readonly id: string;
  mount(el: HTMLElement, art: ArtPack): void;
  // alpha is the fraction of the way from the last sim tick to the next, for interpolation.
  draw(view: WorldView, alpha: number, overlays: Overlay[]): void;
  // Screen position (CSS px, relative to the mounted element) to world tile coordinates.
  pick(screenX: number, screenY: number): { x: number; y: number; entity?: EntityId };
  dispose(): void;
}
