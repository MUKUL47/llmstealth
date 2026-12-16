import type { ComponentType, EntityId } from "@llmstealth/core";

// A thrown item in the air. Positions in units; the landing point is fixed at the throw (a door closing mid-flight
// does not stop it), so the whole flight is known up front and replays cannot drift.
export interface Projectile {
  item: string;
  actor: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  floor: number;
  t: number;
  n: number;
  // The flight was cut short by a wall, closed door or tall prop.
  blocked: boolean;
}
const int = (min = 0) => ({ kind: "number", int: true, min }) as const;
export const Projectile: ComponentType<Projectile> = {
  id: "projectile",
  defaults: () => ({ item: "", actor: 0, x0: 0, y0: 0, x1: 0, y1: 0, floor: 0, t: 0, n: 1, blocked: false }),
  schema: {
    item: { kind: "string" },
    actor: int(),
    x0: { kind: "number", int: true },
    y0: { kind: "number", int: true },
    x1: { kind: "number", int: true },
    y1: { kind: "number", int: true },
    floor: { kind: "number", int: true },
    t: int(),
    n: int(1),
    blocked: { kind: "bool" },
  },
};

// The point a throw in wind-up aims at, in units. Kept on the actor after the throw; the next throw overwrites it.
export interface ThrowAim {
  x: number;
  y: number;
}
export const ThrowAim: ComponentType<ThrowAim> = {
  id: "throw_aim",
  defaults: () => ({ x: 0, y: 0 }),
  schema: { x: { kind: "number", int: true }, y: { kind: "number", int: true } },
};

// A permanent cue left by a distraction (bottle shards). Senses and npc may treat it like a found clue.
export interface Mark {
  kind: string;
  item: string;
  x: number;
  y: number;
  tick: number;
}
export const Mark: ComponentType<Mark> = {
  id: "distraction_mark",
  defaults: () => ({ kind: "shards", item: "", x: 0, y: 0, tick: 0 }),
  schema: { kind: { kind: "string" }, item: { kind: "string" }, x: { kind: "number", int: true }, y: { kind: "number", int: true }, tick: int() },
};

export const DEVICE_STATES = ["idle", "armed", "on", "cooldown"] as const;
export type DeviceState = (typeof DEVICE_STATES)[number];

// Placed by maps with only `kind`; the rest is runtime state. Numbers come from config.devices[kind].
export interface Device {
  kind: string;
  state: DeviceState;
  // Ticks left in armed, on (0 = until reset) or cooldown.
  timer: number;
  // Ticks to the next pulse while on.
  pulse: number;
  actor: number;
  // Abuse repeat count and priority fixed when it was triggered.
  repeat: number;
  priority: number;
}
export const Device: ComponentType<Device> = {
  id: "device",
  defaults: () => ({ kind: "", state: "idle", timer: 0, pulse: 0, actor: 0, repeat: 0, priority: 0 }),
  schema: {
    kind: { kind: "string" },
    state: { kind: "string", enum: DEVICE_STATES },
    timer: int(),
    pulse: int(),
    actor: int(),
    repeat: int(),
    priority: { kind: "number", int: true, min: 0, max: 100 },
  },
};

// One per world: the last time and count of each trick key ("<actor>:<stimulus kind>"), parallel lists sorted by key.
export interface TrickLog {
  keys: string[];
  last: number[];
  count: number[];
}
const LOG_MAX = 256;
export const TrickLog: ComponentType<TrickLog> = {
  id: "trick_log",
  defaults: () => ({ keys: [], last: [], count: [] }),
  schema: {
    keys: { kind: "list", of: { kind: "string" }, maxLength: LOG_MAX },
    last: { kind: "list", of: { kind: "number", int: true, min: 0 }, maxLength: LOG_MAX },
    count: { kind: "list", of: { kind: "number", int: true, min: 0 }, maxLength: LOG_MAX },
  },
};

export const DISTRACTION_ACTIONS = { throw: "throw" } as const;

export const DISTRACTION_EVENTS = {
  stimulus: "stimulus",
  noise: "noise",
  thrown: "thrown",
  landed: "landed",
  deviceArmed: "device_armed",
  deviceStarted: "device_started",
  deviceStopped: "device_stopped",
  deviceRefused: "device_refused",
  pocketed: "item_pocketed",
} as const;

// Events this plugin listens to, matched by string so it never imports their packages.
export const DISTRACTION_LISTENS = {
  interact: "interact",
  npcUse: "npc_use",
  lightsSwitched: "lights_switched",
  powerCut: "power_cut",
} as const;

// The catalog's `noise`; hearing consumes it. `source` is the stimulus id, so hearing can tell a coin from a step.
export interface NoiseEvent {
  x: number;
  y: number;
  level: number;
  radius: number;
  source: string;
  actor: EntityId;
  floor: number;
  tick: number;
}

// An NPC picked up a landed throwable (stimulus reset "pickup"): it is gone from the floor.
export interface PocketedEvent {
  npc: EntityId;
  entity: EntityId;
  item: string;
  tick: number;
}

export interface ThrownEvent {
  actor: EntityId;
  item: string;
  projectile: EntityId;
  x0: number;
  y0: number;
  x: number;
  y: number;
  floor: number;
  flightTicks: number;
  blocked: boolean;
  tick: number;
}

export interface LandedEvent {
  actor: EntityId;
  item: string;
  // The landed entity: a pickup when reusable, a shards mark when it broke.
  entity: EntityId;
  x: number;
  y: number;
  floor: number;
  broke: boolean;
  tick: number;
}

export interface DeviceEvent {
  device: EntityId;
  kind: string;
  actor: EntityId;
  tick: number;
}

export type StopReason = "reset" | "duration" | "power";
export interface DeviceStoppedEvent extends DeviceEvent {
  why: StopReason;
}

export type DeviceRefusal = "no_power" | "busy" | "cooldown" | "unknown_kind";
export interface DeviceRefusedEvent extends DeviceEvent {
  reason: DeviceRefusal;
}
