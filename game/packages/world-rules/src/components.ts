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
  // A breaker on more than one circuit: further circuit ids, comma separated (a flat string so maps can override it).
  also: string;
  // Power comes back by itself this many ticks after a cut (a breaker that resets); 0 = only a fix restores it.
  autoRestoreTicks: number;
  // Runtime: ticks until the automatic restore.
  left: number;
  // Where a guard sent to fix the cut looks first (the panel the crew believes it is); 0 = straight to this box.
  checkFirst?: EntityId;
  // The crewman whose job the fix is (the rota names him): he answers the cut wherever he is, and nobody else does.
  fixer?: EntityId;
}
export const Fuse: ComponentType<Fuse> = {
  id: "fuse",
  defaults: () => ({ circuit: "", powered: true, also: "", autoRestoreTicks: 0, left: 0 }),
  schema: {
    circuit: { kind: "string" },
    powered: { kind: "bool" },
    also: { kind: "string" },
    autoRestoreTicks: { kind: "number", int: true, min: 0, max: 20 * 3600 },
    left: { kind: "number", int: true, min: 0 },
    checkFirst: { kind: "entityRef", optional: true },
    fixer: { kind: "entityRef", optional: true },
  },
};

export function fuseCircuits(f: Fuse): string[] {
  return [f.circuit, ...f.also.split(",").map((c) => c.trim())].filter((c, i, all) => c !== "" && all.indexOf(c) === i);
}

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
  // Tick of the last counted spot: guards spotting one sighting together count once (spotMergeTicks).
  spotTick: number;
  // Raises in the current alert, towards lockdown.
  raises: number;
  // Doors the lockdown locked that were unlocked before, so ending it unlocks only those.
  relock: number[];
}
export const Alarm: ComponentType<Alarm> = {
  id: "alarm",
  defaults: () => ({ level: "calm", ticks: 0, spots: 0, spotTick: -1, raises: 0, relock: [] }),
  schema: {
    level: { kind: "string", enum: ALARM_LEVELS },
    ticks: { kind: "number", int: true, min: 0, max: TICKS_MAX },
    spots: { kind: "number", int: true, min: 0 },
    spotTick: { kind: "number", int: true, min: -1 },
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

// Escalation clock (critic round 2): calm -> alert -> lockdown. Two separate spots, one found body, one missed radio
// check-in or one NPC alarm raises a tier; each tier decays one step when its timer runs out.
export interface FacilityConfig {
  spotsToAlarm: number;
  // Spots within this many ticks of the last counted one are the same sighting (several guards, one look).
  spotMergeTicks: number;
  // Raises within one alert that start a lockdown; 1 means the first raise locks down.
  raisesToLockdown: number;
  alertTicks: number;
  lockdownTicks: number;
  // Live or asset tag on doors that lock in a lockdown.
  lockdownTag: string;
}
// 60 s alert, 120 s lockdown at 20 Hz (DESIGN: a lockdown lasts about 2 minutes).
export const DEFAULT_FACILITY_CONFIG: FacilityConfig = {
  spotsToAlarm: 2,
  spotMergeTicks: 100,
  raisesToLockdown: 2,
  alertTicks: 1200,
  lockdownTicks: 2400,
  lockdownTag: "lockdown",
};

export const facilityComponents = [Circuit, Fuse, AlarmPanel, Alarm, Portal, Codelock, CodeNote, Codes] as ComponentType<unknown>[];

// Spot counts and raises arrive as events from senses and npc, matched by name so this package imports neither.
export const SPOT_EVENT = "spot";
export const ALARM_RAISED_EVENT = "alarm_raised";
// Escalation inputs from npc (critic round 2): a found body and a missed radio check-in each raise the alarm one tier.
export const BODY_FOUND_EVENT = "body_found";
export const GUARD_MISSING_EVENT = "guard_missing";
// Half an alarm step from npc (critic round 3: every second notice, a take-down in a guard's reaction beat).
export const ALARM_NUDGE_EVENT = "alarm_nudge";

export interface AlarmRaisedRequest {
  npc?: EntityId;
  // A captain or operator can go straight to lockdown.
  lockdown?: boolean;
}
