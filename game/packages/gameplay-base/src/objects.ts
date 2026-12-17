import type { ComponentType, Plugin } from "@llmstealth/core";

// Data only: the systems that read these (interaction, locks, hiding, senses) come in C06, C08 and C09. Action ids are
// plain strings because the action registry is built in C06; a typo shows up there, not in this schema.
const idList = (maxLength: number) => ({ kind: "list", of: { kind: "string" }, maxLength }) as const;

export const INTERACT_RANGE_MAX = 2048;
export interface Interactable {
  // Units (256 per tile), measured from the entity's centre to the actor.
  range: number;
  actions: string[];
  // Switched off by systems (a smashed terminal) without dropping the offered actions.
  enabled: boolean;
}
export const Interactable: ComponentType<Interactable> = {
  id: "interactable",
  defaults: () => ({ range: 256, actions: [], enabled: true }),
  schema: {
    range: { kind: "number", int: true, min: 0, max: INTERACT_RANGE_MAX },
    actions: idList(16),
    enabled: { kind: "bool" },
  },
};

export const INVENTORY_MAX = 32;
// Keys are separate from items so a full bag never blocks picking up the keycard a level needs; capacity counts items
// only. A stack is the same id repeated, which keeps the list a plain array of strings.
export interface Inventory {
  items: string[];
  keys: string[];
  capacity: number;
}
export const Inventory: ComponentType<Inventory> = {
  id: "inventory",
  defaults: () => ({ items: [], keys: [], capacity: 8 }),
  schema: {
    items: idList(INVENTORY_MAX),
    keys: idList(INVENTORY_MAX),
    capacity: { kind: "number", int: true, min: 0, max: INVENTORY_MAX },
  },
};

export const SENSE_MAX = 100;
export interface Visible {
  /** 0 cannot be seen, 100 plain sight; vision (C09) scales its chance by this. */
  level: number;
  /** True: the light level of the zone also scales it, so a dark corner hides the entity. */
  litDependent: boolean;
}
export const Visible: ComponentType<Visible> = {
  id: "visible",
  defaults: () => ({ level: 100, litDependent: true }),
  schema: {
    level: { kind: "number", int: true, min: 0, max: SENSE_MAX },
    litDependent: { kind: "bool" },
  },
};

export const NOISE_RADIUS_MAX = 4096;
export interface Noisy {
  /** Units a sound travels at most before walls and doors; 0 is silent. */
  radius: number;
  /** 0..100: how alarming it is to those who hear it, apart from how far it carries. */
  loudness: number;
}
export const Noisy: ComponentType<Noisy> = {
  id: "noisy",
  defaults: () => ({ radius: 0, loudness: 0 }),
  schema: {
    radius: { kind: "number", int: true, min: 0, max: NOISE_RADIUS_MAX },
    loudness: { kind: "number", int: true, min: 0, max: SENSE_MAX },
  },
};

export const CONTAINER_CAPACITY_MAX = 8;
// Who is inside is runtime state owned by the container system, not data here.
export interface Container {
  capacity: number;
  hidesPerson: boolean;
  hidesBody: boolean;
  // Key id that unlocks it, matched against inventory keys; empty means never locked.
  key: string;
}
export const Container: ComponentType<Container> = {
  id: "container",
  defaults: () => ({ capacity: 1, hidesPerson: true, hidesBody: true, key: "" }),
  schema: {
    capacity: { kind: "number", int: true, min: 1, max: CONTAINER_CAPACITY_MAX },
    hidesPerson: { kind: "bool" },
    hidesBody: { kind: "bool" },
    key: { kind: "string" },
  },
};

export interface Wearable {
  disguise: string;
  // Faction the wearer is taken for; an id for the same reason as the faction component.
  faction: string;
}
export const Wearable: ComponentType<Wearable> = {
  id: "wearable",
  defaults: () => ({ disguise: "", faction: "" }),
  schema: { disguise: { kind: "string" }, faction: { kind: "string" } },
};

// "outfit" is beyond the story's four kinds: a lanyard is picked up and worn, so it needs a kind that routes to
// wearable instead of into the bag as an item.
export const PICKUP_KINDS = ["key", "document", "gadget", "intel", "outfit"] as const;
export type PickupKind = (typeof PICKUP_KINDS)[number];
export interface Pickup {
  // For kind key this is the key id that goes into inventory.keys.
  item: string;
  kind: PickupKind;
}
export const Pickup: ComponentType<Pickup> = {
  id: "pickup",
  defaults: () => ({ item: "", kind: "document" }),
  schema: { item: { kind: "string" }, kind: { kind: "string", enum: PICKUP_KINDS } },
};

export const LOCK_KINDS = ["key", "keypad"] as const;
export type LockKind = (typeof LOCK_KINDS)[number];
// Door state stays two flags in two components: `locked` here and `solid.active` (false while open). The lock and door
// systems of C08 flip them; nothing here knows how.
export interface Lockable {
  locked: boolean;
  kind: LockKind;
  hint: string;
  // Key id that unlocks a key lock; matched against inventory keys.
  key: string;
  // A switch or terminal that unlocks it remotely; absent when none.
  opener?: string | number;
  // Jammed rather than keyed shut: the force verb (actions) opens it without the key, loudly. Absent means false, so
  // doors without it keep their state hash.
  stuck?: boolean;
}
export const Lockable: ComponentType<Lockable> = {
  id: "lockable",
  defaults: () => ({ locked: false, kind: "key", hint: "", key: "" }),
  schema: {
    locked: { kind: "bool" },
    kind: { kind: "string", enum: LOCK_KINDS },
    hint: { kind: "string" },
    key: { kind: "string" },
    opener: { kind: "entityRef", optional: true },
    stuck: { kind: "bool", optional: true },
  },
};

export const LIGHT_RADIUS_MAX = 4096;
// Data only until the light system (C04.L4, C08). The colour and flicker are token ids from the art pack
// (colors.*, light.flicker.*), so the sim never holds RGB values and a palette change needs no map edit.
// The light's centre is the entity's tile centre.
export interface Light {
  radius: number;
  color: string;
  intensity: number;
  // Lights that share a group are switched together; empty means no switch reaches it.
  group: string;
  flicker: string;
  on: boolean;
}
export const Light: ComponentType<Light> = {
  id: "light",
  defaults: () => ({ radius: 768, color: "light.office", intensity: 100, group: "", flicker: "steady", on: true }),
  schema: {
    radius: { kind: "number", int: true, min: 0, max: LIGHT_RADIUS_MAX },
    color: { kind: "string" },
    intensity: { kind: "number", int: true, min: 0, max: SENSE_MAX },
    group: { kind: "string" },
    flicker: { kind: "string" },
    on: { kind: "bool" },
  },
};

// Toggles every light whose group matches; a group id rather than entity refs, so adding a lamp to a room never
// means editing the switch.
export interface Switch {
  group: string;
}
export const Switch: ComponentType<Switch> = {
  id: "switch",
  defaults: () => ({ group: "" }),
  schema: { group: { kind: "string" } },
};

export const objectComponents: ComponentType<unknown>[] = [Interactable, Inventory, Visible, Noisy, Container, Wearable, Pickup, Lockable, Light, Switch] as ComponentType<unknown>[];

export const objectsPlugin: Plugin = {
  manifest: {
    id: "base.objects",
    version: "0.1.0",
    kind: "gameplay",
    requires: { "base.core": "^0.1.0" },
    provides: { components: objectComponents.map((c) => c.id) },
  },
  install: (ctx) => {
    for (const c of objectComponents) ctx.registerComponent(c);
  },
};
