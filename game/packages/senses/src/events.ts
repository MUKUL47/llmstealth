import type { EntityId } from "@llmstealth/core";

export const SENSES_EVENTS = {
  sight: "sight",
  notice: "notice",
  spot: "spot",
  lostSight: "lost_sight",
  witness: "witness",
  disguiseBlown: "disguise_blown",
  lostTrack: "lost_track",
  hideSeen: "hide_seen",
  stage: "stage",
} as const;

// First tick with fill > 0 after the meter was empty.
export interface SightEvent {
  observer: EntityId;
  target: EntityId;
  tick: number;
}

// Meter crossed into the suspicious stage.
export interface NoticeEvent {
  observer: EntityId;
  target: EntityId;
  x: number;
  y: number;
  tick: number;
}

// Meter reached full on a spot-kind observer with no valid disguise.
export interface SpotEvent {
  observer: EntityId;
  target: EntityId;
  x: number;
  y: number;
  tick: number;
}

// Target left sight after having been seen; lastX/lastY is the stored last seen point.
export interface LostSightEvent {
  observer: EntityId;
  target: EntityId;
  lastX: number;
  lastY: number;
  tick: number;
}

// A full (latched) meter went loseTrackTicks without sight: the observer stops hunting and searches the last seen point.
export interface LostTrackEvent {
  observer: EntityId;
  target: EntityId;
  x: number;
  y: number;
  tick: number;
}

// The target hid (container, hiding spot) on a tick right after this observer had it in sight. x/y is where it hid,
// container is world-rules' hidden.container, 0 when unknown.
export interface HideSeenEvent {
  observer: EntityId;
  target: EntityId;
  container: EntityId;
  x: number;
  y: number;
  // Meter when it hid, so a listener can tell a glimpse from a hunt.
  meter: number;
  tick: number;
}

// Meter reached full on a civilian (onFull "witness").
export interface WitnessEvent {
  observer: EntityId;
  target: EntityId;
  x: number;
  y: number;
  tick: number;
}

// Meter reached full while the target wore a valid disguise.
export interface DisguiseBlownEvent {
  observer: EntityId;
  target: EntityId;
  x: number;
  y: number;
  tick: number;
}

// The observer's meter moved into another stage (either way), seen at the end of its vision step; hearing's raises show
// up on the next one. Audio plays the alerting stinger off `to`.
export interface StageEvent {
  observer: EntityId;
  target: EntityId;
  from: StageId;
  to: StageId;
  tick: number;
}

export type StageId = "unaware" | "curious" | "suspicious" | "alerting" | "spotted";

export interface LastSeen {
  x: number;
  y: number;
  tick: number;
  // Movement direction of the target that tick, units per tick.
  dx: number;
  dy: number;
}

// Read API per observer; the NPC chapter reads this, never writes it except through the exported helpers.
export interface DetectionState {
  meter: number;
  stage: StageId;
  pips: number;
  lastSeen: LastSeen | null;
  inSight: boolean;
  visibleRays: number;
}
