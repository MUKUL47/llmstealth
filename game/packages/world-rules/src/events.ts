import type { EntityId } from "@llmstealth/core";

export type { InteractEvent } from "@llmstealth/actions";

export const WORLD_EVENTS = {
  doorOpened: "door_opened",
  doorClosed: "door_closed",
  doorLocked: "door_locked",
  doorRefused: "door_refused",
  doorUnlocked: "door_unlocked",
  itemPicked: "item_picked",
  lightsSwitched: "lights_switched",
  hid: "hid",
  unhid: "unhid",
  exitReached: "exit_reached",
  exitDenied: "exit_denied",
  powerCut: "power_cut",
  powerRestored: "power_restored",
  noPower: "no_power",
  alarmLevel: "alarm_level",
  lockdownStarted: "lockdown_started",
  lockdownEnded: "lockdown_ended",
  floorChanged: "floor_changed",
  portalLocked: "portal_locked",
  codeLearned: "code_learned",
} as const;

export interface DoorEvent {
  door: EntityId;
  actor: EntityId;
}

// An open or unlock was tried on a locked door without its key.
export interface DoorLockedEvent extends DoorEvent {
  key: string;
}

// Close refused because a character stands in the door box; `blocker` is the lowest such id.
export interface DoorRefusedEvent extends DoorEvent {
  blocker: EntityId;
}

export interface ItemPickedEvent {
  actor: EntityId;
  pickup: EntityId;
  item: string;
  kind: string;
}

export interface LightsSwitchedEvent {
  group: string;
  on: boolean;
  switch: EntityId;
  actor: EntityId;
}

export interface HideEvent {
  actor: EntityId;
  container: EntityId;
}

export interface ExitEvent {
  actor: EntityId;
  exit: EntityId;
  // The required item id, or "" when the exit needs none.
  item: string;
}

export interface PowerEvent {
  circuit: string;
  box: EntityId;
  actor: EntityId;
}

// An interact on a device whose circuit is cut; nothing else happens.
export interface NoPowerEvent {
  actor: EntityId;
  target: EntityId;
  circuit: string;
}

// Every change of the alarm level. Scoring and music listen to this; npc's `alarm_raised` is only an input to it.
export interface AlarmLevelEvent {
  level: "calm" | "alert" | "lockdown";
  prev: "calm" | "alert" | "lockdown";
  // "panel", "spots", "npc", "timer"
  cause: string;
  // Who raised or silenced it; 0 for spots and timers.
  actor: EntityId;
}

export interface LockdownEvent {
  // Doors tagged for lockdown, ascending ids.
  doors: EntityId[];
}

export interface FloorChangedEvent {
  actor: EntityId;
  portal: EntityId;
  from: number;
  to: number;
}

// Neither the key nor the code; either field is "" when the portal has no such lock.
export interface PortalLockedEvent {
  actor: EntityId;
  portal: EntityId;
  key: string;
  code: string;
}

export interface CodeLearnedEvent {
  actor: EntityId;
  source: EntityId;
  code: string;
}
