import type { ComponentType, Plugin } from "@llmstealth/core";

export interface Transform {
  x: number;
  y: number;
  floor: number;
  rot: number;
}

// Component ids stay flat ("transform", not "base.transform"): they are part of the state hash and the prefix of override keys.
// x and y are in tiles. floor is 0 until the multi-floor step; keeping it here from the start avoids a migration.
export const Transform: ComponentType<Transform> = {
  id: "transform",
  defaults: () => ({ x: 0, y: 0, floor: 0, rot: 0 }),
  schema: {
    x: { kind: "number" },
    y: { kind: "number" },
    floor: { kind: "number", int: true },
    rot: { kind: "number" },
  },
};

export const baseComponents: ComponentType<unknown>[] = [Transform as ComponentType<unknown>];

export function registerBase(world: { register<T>(t: ComponentType<T>): void }): void {
  for (const c of baseComponents) world.register(c);
}

export * from "./spawn.js";
export * from "./solid.js";
export * from "./actors.js";
export * from "./objects.js";
export * from "./occupancy.js";
export * from "./lookup.js";
export * from "./collision.js";
export * from "./mover.js";
export * from "./segments.js";
export * from "./ray.js";

export const basePlugin: Plugin = {
  manifest: {
    id: "base.core",
    version: "0.1.0",
    kind: "gameplay",
    provides: { components: baseComponents.map((c) => c.id) },
  },
  install: (ctx) => registerBase({ register: (t) => ctx.registerComponent(t) }),
};

export interface Furniture {
  height: number;
  tags: string[];
}

// Generic data for any prop that has a size; blocking lives in the shared `solid` component, so furniture carries no
// second flag for it.
export const Furniture: ComponentType<Furniture> = {
  id: "furniture",
  defaults: () => ({ height: 1, tags: [] }),
  schema: { height: { kind: "number", min: 0 }, tags: { kind: "list", of: { kind: "string" } } },
};

// A separate plugin, not part of basePlugin: registerBase stays the minimal set that spawn tests treat as "bare".
export const furniturePlugin: Plugin = {
  manifest: { id: "base.furniture", version: "0.1.0", kind: "gameplay", requires: { "base.core": "^0.1.0" }, provides: { components: ["furniture"] } },
  install: (ctx) => ctx.registerComponent(Furniture as ComponentType<unknown>),
};
