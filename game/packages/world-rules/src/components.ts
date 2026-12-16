import type { ComponentType, EntityId } from "@llmstealth/core";

export interface Hidden {
  // Entity id of the container; a plain number because the actor only ever gets this component with a real id.
  container: number;
  // Where the actor stood before hiding, in tiles, so leaving puts them back on the same spot.
  x: number;
  y: number;
  // solid.active before hiding, restored on leaving.
  solid: boolean;
}
export const Hidden: ComponentType<Hidden> = {
  id: "hidden",
  defaults: () => ({ container: 0, x: 0, y: 0, solid: false }),
  schema: {
    container: { kind: "number", int: true, min: 0 },
    x: { kind: "number" },
    y: { kind: "number" },
    solid: { kind: "bool" },
  },
};

// Membership of a power circuit. Senses and NPCs read `powered` by component id to switch cameras, readers and
// terminals off; for a light the rules also clear light.on and keep the switch state in `lightOn`.
export interface Circuit {
  id: string;
  powered: boolean;
  lightOn: boolean;
}
export const Circuit: ComponentType<Circuit> = {
  id: "circuit",
  defaults: () => ({ id: "", powered: true, lightOn: true }),
  schema: { id: { kind: "string" }, powered: { kind: "bool" }, lightOn: { kind: "bool" } },
};

export interface Fuse {
  circuit: string;
  powered: boolean;
}
export const Fuse: ComponentType<Fuse> = {
  id: "fuse",
  defaults: () => ({ circuit: "", powered: true }),
  schema: { circuit: { kind: "string" }, powered: { kind: "bool" } },
};

// Marker: interact raises or silences the alarm.
export interface AlarmPanel {
  enabled: boolean;
}
export const AlarmPanel: ComponentType<AlarmPanel> = {
  id: "alarm_panel",
  defaults: () => ({ enabled: true }),
  schema: { enabled: { kind: "bool" } },
};

export const ALARM_LEVELS = ["calm", "alert", "lockdown"] as const;
export type AlarmLevel = (typeof ALARM_LEVELS)[number];
const TICKS_MAX = 20 * 3600;

// One per world, on its own entity, so it is hashed and saved like everything else.
export interface Alarm {
  level: AlarmLevel;
  // Ticks left in the current level; 0 while calm.
  ticks: number;
  // Spots counted towards the next raise.
  spots: number;
  // Raises in the current alert, towards lockdown.
  raises: number;
  // Doors the lockdown locked that were unlocked before, so ending it unlocks only those.
  relock: number[];
}
export const Alarm: ComponentType<Alarm> = {
  id: "alarm",
  defaults: () => ({ level: "calm", ticks: 0, spots: 0, raises: 0, relock: [] }),
  schema: {
    level: { kind: "string", enum: ALARM_LEVELS },
    ticks: { kind: "number", int: true, min: 0, max: TICKS_MAX },
    spots: { kind: "number", int: true, min: 0 },
    raises: { kind: "number", int: true, min: 0 },
    relock: { kind: "list", of: { kind: "number", int: true, min: 1 }, maxLength: 256 },
  },
};

// Stairs, lift or hatch. Target in whole tiles; the actor lands on the tile centre. `key` empty means no key lock; a
// `codelock` on the same entity is the code lock. Either one opens it.
export interface Portal {
  toFloor: number;
  toX: number;
  toY: number;
  key: string;
}
export const Portal: ComponentType<Portal> = {
  id: "portal",
  defaults: () => ({ toFloor: 0, toX: 0, toY: 0, key: "" }),
  schema: {
    toFloor: { kind: "number", int: true, min: 0, max: 15 },
    toX: { kind: "number", int: true, min: 0 },
    toY: { kind: "number", int: true, min: 0 },
    key: { kind: "string" },
  },
};

// On a door or portal: opens for an actor that knows the code, as well as for one with the key.
export interface Codelock {
  code: string;
}
export const Codelock: ComponentType<Codelock> = {
  id: "codelock",
  defaults: () => ({ code: "" }),
  schema: { code: { kind: "string" } },
};

// On a note: reading or picking it up teaches the code.
export interface CodeNote {
  code: string;
}
export const CodeNote: ComponentType<CodeNote> = {
  id: "code_note",
  defaults: () => ({ code: "" }),
  schema: { code: { kind: "string" } },
};

// Codes an actor knows. Kept apart from inventory so a full bag never blocks learning one.
export interface Codes {
  known: string[];
}
export const Codes: ComponentType<Codes> = {
  id: "codes",
  defaults: () => ({ known: [] }),
  schema: { known: { kind: "list", of: { kind: "string" }, maxLength: 32 } },
};

export interface FacilityConfig {
  spotsToAlarm: number;
  // Raises within one alert that start a lockdown; 1 means the first raise locks down.
  raisesToLockdown: number;
  alertTicks: number;
  lockdownTicks: number;
  // Live or asset tag on doors that lock in a lockdown.
  lockdownTag: string;
}
// 60 s alert, 120 s lockdown at 20 Hz (DESIGN: a lockdown lasts about 2 minutes).
export const DEFAULT_FACILITY_CONFIG: FacilityConfig = {
  spotsToAlarm: 3,
  raisesToLockdown: 2,
  alertTicks: 1200,
  lockdownTicks: 2400,
  lockdownTag: "lockdown",
};

export const facilityComponents = [Circuit, Fuse, AlarmPanel, Alarm, Portal, Codelock, CodeNote, Codes] as ComponentType<unknown>[];

// Spot counts and raises arrive as events from senses and npc, matched by name so this package imports neither.
export const SPOT_EVENT = "spot";
export const ALARM_RAISED_EVENT = "alarm_raised";

export interface AlarmRaisedRequest {
  npc?: EntityId;
  // A captain or operator can go straight to lockdown.
  lockdown?: boolean;
}
