import type { EntityId, World } from "@llmstealth/core";

export const TRIGGER_KINDS = ["body_found", "guard_missing", "power_out", "door_left_open", "disguise_suspected"] as const;
export type TriggerKind = (typeof TRIGGER_KINDS)[number];

export const OPTION_KINDS = ["post_exit", "post_objective", "pair_sweep", "search", "restore", "check_containers", "hold"] as const;
export type OptionKind = (typeof OPTION_KINDS)[number];

export interface Point {
  x: number;
  y: number;
}

// What the director may know about the world. There is deliberately no player field: the director never learns where
// the intruder is, only what guards report (seeing is a yes/no per guard).
export interface GuardView {
  id: EntityId;
  name: string;
  trait: string;
  room: string;
  x: number;
  y: number;
  // calm = on route, wary = on route after a body, busy = investigating or searching, alert = chasing.
  state: "calm" | "wary" | "busy" | "alert";
  seeing: boolean;
  down: boolean;
}

export interface RoomView {
  id: string;
  centre: Point;
  neighbours: readonly string[];
  // Walk points that cover the room; a sweep visits them, a pair walks them from both ends.
  sweep: readonly Point[];
  // Hiding containers a check visits.
  containers: readonly EntityId[];
}

export interface SiteView {
  id: EntityId;
  room: string;
  x: number;
  y: number;
}

export interface DirectorWorld {
  // Sorted by id.
  guards(): GuardView[];
  rooms(): RoomView[];
  roomAt(p: Point): string;
  positionOf(e: EntityId): Point | undefined;
  exits(): SiteView[];
  // Objectives still in place (taken ones drop out).
  objectives(): SiteView[];
  // Power sources (fuse boxes, switches) that are currently off.
  powerOff(): SiteView[];
  reachable(guard: EntityId, p: Point): boolean;
  // Is the cause still a live problem (door still open, power still out)? Used for queued triggers only.
  stillRelevant?(hit: TriggerHit): boolean;
}

export type OrderTask =
  | { kind: "post"; x: number; y: number; face: Point }
  | { kind: "hold"; x: number; y: number }
  | { kind: "sweep"; room: string; points: Point[] }
  | { kind: "restore"; target: EntityId; x: number; y: number }
  | { kind: "check"; room: string; targets: EntityId[] };

export interface Assignment {
  guard: EntityId;
  task: OrderTask;
}

export interface OrderOption {
  // Positional (o1..o4), so the remote model only ever sees a handful of distinct answer schemas.
  id: string;
  kind: OptionKind;
  text: string;
  // One order per tag at a time: no two posts at the exit, no two sweeps of one room.
  tag: string;
  assignments: Assignment[];
}

export interface TriggerHit {
  kind: TriggerKind;
  cause: string;
  tick: number;
  at: Point;
  room: string;
  finder: EntityId;
  ref: EntityId;
  text: string;
}

export interface DecisionRequest {
  id: string;
  tick: number;
  attempt: number;
  hit: TriggerHit;
  options: OrderOption[];
  history: string[];
  guards: GuardView[];
  retryReason?: string;
}

export interface Answer {
  pick: string;
  radio: string;
  reason: string;
}

// The only door from a backend into the sim: the payload of a director.decide command.
export interface DecidePayload {
  request: string;
  backend: string;
  // Empty when the backend failed; the sim then falls back.
  pick: string;
  radio: string;
  reason: string;
  error?: string;
}

export interface RecordedDecision {
  tick: number;
  payload: DecidePayload;
}

export type OrderStatus = "working" | "done" | "interrupted" | "idle" | "down";

// What npc must expose (see README). The director owns when an order starts, ends and resumes; npc owns how the guard
// walks it and what counts as interrupted (seeing the player, a new body).
export interface NpcOrderPort {
  assign(world: World, guard: EntityId, task: OrderTask, tick: number): boolean;
  release(world: World, guard: EntityId): void;
  status(world: World, guard: EntityId): OrderStatus;
}
