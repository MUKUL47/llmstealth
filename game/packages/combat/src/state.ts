import type { ComponentType, EntityId } from "@llmstealth/core";

export interface Carrying {
  body: number;
}
export const Carrying: ComponentType<Carrying> = {
  id: "carrying",
  defaults: () => ({ body: 0 }),
  schema: { body: { kind: "number", int: true, min: 0 } },
};

// On a takedown target while the hold runs; NPC brains must not think or turn while it is there. rot and heading are
// what the target faced when grabbed, put back every tick so a turn queued by its brain never lands.
export interface Grabbed {
  by: number;
  rot: number;
  heading: number;
}
export const Grabbed: ComponentType<Grabbed> = {
  id: "grabbed",
  defaults: () => ({ by: 0, rot: 0, heading: 0 }),
  schema: {
    by: { kind: "number", int: true, min: 0 },
    rot: { kind: "number" },
    heading: { kind: "number", int: true, min: 0, max: 15 },
  },
};

// Added to a character when it goes down. `hidden` is the bodyHidden flag; world-rules' `hidden` component is also
// added when that plugin is installed, so vision and container capacity see a stowed body like a hiding player.
export interface Body {
  carrier: number;
  hidden: boolean;
  container: number;
  // solid.active before it went down, restored when it wakes.
  solid: boolean;
}
export const Body: ComponentType<Body> = {
  id: "body",
  defaults: () => ({ carrier: 0, hidden: false, container: 0, solid: false }),
  schema: {
    carrier: { kind: "number", int: true, min: 0 },
    hidden: { kind: "bool" },
    container: { kind: "number", int: true, min: 0 },
    solid: { kind: "bool" },
  },
};

export const COMBAT_EVENTS = {
  takedown: "takedown",
  shot: "shot",
  kill: "kill",
  knockedOut: "knocked_out",
  woke: "woke",
  bodyDragged: "body_dragged",
  bodyDropped: "body_dropped",
  bodyHidden: "body_hidden",
  noise: "noise",
} as const;

export type TakedownKindId = "subdue" | "kill";

export interface TakedownEvent {
  actor: EntityId;
  target: EntityId;
  kind: TakedownKindId;
  // Units, where the target stands.
  x: number;
  y: number;
  // The target's role kind, "" when it has none; scoring tells civilians from guards by it.
  role: string;
  // Landed in the target's reaction beat (GI-2): costs the ghost star and half an alarm step.
  reflex?: boolean;
  tick: number;
}

export interface ShotEvent {
  actor: EntityId;
  // 0 on a miss.
  target: EntityId;
  hit: boolean;
  lethal: boolean;
  weapon: string;
  tick: number;
}

// One per character put down by the player or anyone else; scoring decides who counts.
export interface DownEvent {
  actor: EntityId;
  target: EntityId;
  source: "subdue" | "kill" | "shot";
  x: number;
  y: number;
  role: string;
  tick: number;
}

export interface WokeEvent {
  target: EntityId;
  tick: number;
}

export interface BodyEvent {
  actor: EntityId;
  body: EntityId;
  // Units, where the body now lies.
  x: number;
  y: number;
  // Container entity for body_hidden, 0 otherwise.
  container: EntityId;
  tick: number;
}

export interface NoiseEvent {
  // Units.
  x: number;
  y: number;
  level: number;
  radius: number;
  // What made it: "subdue", "kill", "body.drop" or the weapon id.
  source: string;
  actor: EntityId;
  tick: number;
}
