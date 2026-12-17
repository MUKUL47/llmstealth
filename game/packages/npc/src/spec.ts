import type { RoleKind } from "@llmstealth/gameplay-base";

export const GUARD_STATES = ["patrol", "return", "curious", "investigate", "search", "chase", "detain"] as const;
export type GuardState = (typeof GUARD_STATES)[number];

export interface StateSpec {
  // cautious: the investigate pace, slower than a walk so a crouching player can keep its distance.
  speed: "stop" | "cautious" | "walk" | "run";
  // Ticks before the state ends on its own and moves to `next`; 0 means it ends only through arrival or an event.
  ticks: number;
  next: GuardState;
  // An event moves the brain only to a state of the same or higher rank, so a glimpse never cancels a chase.
  rank: number;
}

// All tunable numbers of the guard brain, in ticks (20 Hz) and units (256 per tile). Data, so a level or difficulty
// can hand in its own copy.
export interface BrainSpec {
  roles: readonly RoleKind[];
  walkSpeed: number;
  runSpeed: number;
  states: Record<GuardState, StateSpec>;
  // Senses event type -> state it asks for.
  on: Readonly<Record<string, GuardState>>;
  turnTicks: number;
  lookTicks: number;
  searchRadius: number;
  searchTries: number;
  graceTicks: number;
  graceGapTicks: number;
  // Touch catch: centre distance within the two collision radii plus this slack, so contact always counts.
  touchMarginUnits: number;
  // A grace catch needs at least this much chase, so being seen from afar always leaves a beat to react; touch is instant.
  catchMinTicks: number;
  repathTicks: number;
  stuckTicks: number;
  // Minimum ticks a guard stays back on its route after a fix before another door or light pulls it off again: the
  // world applies a fix a tick later, so without it the guard saw its own door still open and flipped straight back.
  fixDwellTicks: number;
  openDoors: boolean;
  doorWaitTicks: number;
  cautiousSpeed: number;
  // Before closing in on a noticed point the guard stands and looks (holdTicks), then walks; within stopUnits of the
  // point it stops once more and sweeps (lookTicks). Both beats let a slow gait slip out of the cone.
  approach: { holdTicks: number; stopUnits: number; lookTicks: number };
  reactions: ReactionSpec;
  radio: RadioSpec;
}

export interface ReactionSpec {
  // How close a guard on its route must be (with a clear line) to notice a light group off or a door left open.
  noticeUnits: number;
  // Bodies are seen in a plain cone: range in units and cone half-angle cosine (permille).
  bodyUnits: number;
  bodyCosHalf: number;
  // What a guard does after relighting or closing a door.
  afterFix: { lights: GuardState; door: GuardState };
}


export interface RadioSpec {
  // Straight distance in units; radios ignore walls.
  radiusUnits: number;
  // Meter floor given to each guard in range, permille of meterMax (DETECTION.md: just past suspicious).
  meterPermille: number;
}

export const CIVILIAN_STATES = ["work", "flee", "shaken"] as const;
export type CivilianState = (typeof CIVILIAN_STATES)[number];

export interface CivilianSpec {
  walkSpeed: number;
  runSpeed: number;
  // Within this distance of the guard it fled to, the civilian reports.
  reportUnits: number;
  // A flight that reaches no guard in this time ends in shaken without a report.
  fleeTicks: number;
  // Panic decay: time spent shaken (standing still) before going back to work.
  shakenTicks: number;
  repathTicks: number;
  bodyUnits: number;
  bodyCosHalf: number;
  // A seen take-down counts when it happens within this distance and with a clear line.
  takedownUnits: number;
}

export interface OperatorSpec {
  // Ticks between a camera spot and the alarm, while the operator confirms the feed.
  confirmTicks: number;
}

export interface DroneSpec {
  speed: number;
  // World-rules alarm levels at which docked drones take off.
  wakeOn: readonly string[];
}

export interface NpcRoleSpecs {
  civilian: CivilianSpec;
  operator: OperatorSpec;
  drone: DroneSpec;
}

export const NPC_ROLE_SPECS: NpcRoleSpecs = {
  civilian: {
    walkSpeed: 20,
    runSpeed: 40,
    reportUnits: 384,
    fleeTicks: 600,
    shakenTicks: 400,
    repathTicks: 10,
    bodyUnits: 1280,
    bodyCosHalf: 622,
    takedownUnits: 1280,
  },
  operator: { confirmTicks: 60 },
  drone: { speed: 28, wakeOn: ["alert", "lockdown"] },
};

export const GUARD_SPEC: BrainSpec = {
  roles: ["guard", "captain"],
  walkSpeed: 24,
  runSpeed: 44,
  states: {
    patrol: { speed: "walk", ticks: 0, next: "patrol", rank: 0 },
    return: { speed: "walk", ticks: 0, next: "patrol", rank: 0 },
    curious: { speed: "stop", ticks: 60, next: "return", rank: 1 },
    investigate: { speed: "cautious", ticks: 600, next: "search", rank: 2 },
    search: { speed: "walk", ticks: 400, next: "return", rank: 2 },
    // While the target is in sight the chase timer is re-armed, so these ticks are the lose-track time.
    chase: { speed: "run", ticks: 100, next: "search", rank: 3 },
    detain: { speed: "stop", ticks: 200, next: "return", rank: 4 },
  },
  on: { sight: "curious", notice: "investigate", spot: "chase" },
  turnTicks: 2,
  lookTicks: 40,
  searchRadius: 4,
  searchTries: 8,
  graceTicks: 30,
  graceGapTicks: 10,
  touchMarginUnits: 16,
  catchMinTicks: 12,
  repathTicks: 5,
  stuckTicks: 20,
  fixDwellTicks: 20,
  openDoors: false,
  doorWaitTicks: 40,
  cautiousSpeed: 12,
  approach: { holdTicks: 30, stopUnits: 768, lookTicks: 50 },
  reactions: { noticeUnits: 1280, bodyUnits: 1536, bodyCosHalf: 853, afterFix: { lights: "search", door: "return" } },
  radio: { radiusUnits: 3072, meterPermille: 334 },
};
