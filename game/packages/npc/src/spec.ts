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
  // Hurried orders. The chase has its own, lower speed: a fleeing runner must be able to open a gap.
  runSpeed: number;
  chaseSpeed: number;
  states: Record<GuardState, StateSpec>;
  // Senses event type -> state it asks for.
  on: Readonly<Record<string, GuardState>>;
  turnTicks: number;
  lookTicks: number;
  searchRadius: number;
  searchTries: number;
  // Touch catch: centre distance within the two collision radii plus this slack, so contact always counts.
  touchMarginUnits: number;
  // A bump (contact with a guard that has not spotted) needs real contact: brushing past at the catch margin is not one.
  bumpMarginUnits: number;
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
  search: SearchSpec;
  memory: MemorySpec;
  // Before a reset by this verb the guard stands and looks round the spot (ticks), and does it only within reach
  // (units); verbs not listed reset at once within two tiles. A coin pocketed on arrival left the player no window.
  resetLook: Readonly<Record<string, { lookTicks: number; reachUnits: number }>>;
  routine: RoutineJitterSpec;
  // Every spot opens with this beat (critic round 2, G1/G5): the guard freezes facing the target before any chase or
  // catch. A guard that has not spotted never catches; a bump only makes it spot. A spot within closeUnits of the
  // target adds closeStaggerTicks to the beat: the push-off, so a touch-range spot is about 1 s, not 0.45 s (critic
  // round 4 G4-6, round 3 G3-6). Spots from further off keep the plain beat.
  reaction: { beatTicks: number; closeUnits: number; closeStaggerTicks: number };
  // The catch is a grab with a tell (loop 3 S4): the chaser holds the target within reachUnits (centre to centre, with
  // a clear line) for closeTicks, then winds up for windupTicks, emitting `grab` so the client can draw the reach. The
  // grab lands only if the target is still in reach when the wind-up ends; a miss starts the count again. A plain
  // touch could be dodged forever by a walker the guard trailed one step behind (q3: 0.74 tiles for 6.5 s).
  grab: { reachUnits: number; closeTicks: number; windupTicks: number };
  checkIn: CheckInSpec;
  alarm: AlarmTierSpec;
}

// Radio check-ins (critic round 2, G11): each guard answers the net every everyTicks (+- jitterTicks, seeded stream
// "npc.radio"). A downed guard misses it; graceTicks later the nearest partner reports him missing (guard_missing) and
// goes to search his last route point. Under alert or lockdown the interval is scaled by alertPermille.
export interface CheckInSpec {
  everyTicks: number;
  jitterTicks: number;
  graceTicks: number;
  alertPermille: number;
}

// What each facility alarm tier does to guards on their route: their lowest awareness, and on which tiers one guard
// leaves to hold the exit nearest the player.
export interface AlarmTierSpec {
  awareness: Readonly<Record<"calm" | "alert" | "lockdown", "calm" | "wary" | "searching">>;
  postExitOn: readonly string[];
}

// Seeded variety per run (world rng stream "npc.routine"): each route pause is scaled by up to +-pauseJitterPermille,
// and each guard waits 0..startPhaseTicks before its first move. Both 0 draw nothing, so a run is seed-independent.
export interface RoutineJitterSpec {
  pauseJitterPermille: number;
  startPhaseTicks: number;
}

// Where a search looks: the last-seen point first, then nearby hiding spots and corners, each with a look-around.
export interface SearchSpec {
  points: number;
}

export const MEMORY_CAUSES = ["door", "lights", "missing", "moved"] as const;
export type MemoryCause = (typeof MEMORY_CAUSES)[number];

// World memory: a noticed change makes the guard wary for the rest of the mission, and the first of each cause also
// earns one short checking search (detourTicks) around it.
export interface MemorySpec {
  causes: readonly MemoryCause[];
  detourTicks: number;
  // Pickup items whose disappearance or move from their start spot is noticed.
  items: readonly string[];
  movedUnits: number;
}
export interface ReactionSpec {
  // How close a guard on its route must be (with a clear line) to notice a light group off or a door left open.
  noticeUnits: number;
  // Bodies are seen in a plain cone: range in units and cone half-angle cosine (permille).
  bodyUnits: number;
  bodyCosHalf: number;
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
  // Same meaning as RoutineJitterSpec.pauseJitterPermille, for work stops.
  pauseJitterPermille: number;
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
    pauseJitterPermille: 300,
  },
  operator: { confirmTicks: 60 },
  drone: { speed: 28, wakeOn: ["alert", "lockdown"] },
};

export const GUARD_SPEC: BrainSpec = {
  roles: ["guard", "captain"],
  walkSpeed: 12,
  runSpeed: 44,
  // About 90% of the player's run (44), so a runner gains about 0.3 tiles/s (loop 2 S1).
  chaseSpeed: 40,
  states: {
    patrol: { speed: "walk", ticks: 0, next: "patrol", rank: 0 },
    return: { speed: "walk", ticks: 0, next: "patrol", rank: 0 },
    curious: { speed: "stop", ticks: 60, next: "return", rank: 1 },
    investigate: { speed: "cautious", ticks: 600, next: "search", rank: 2 },
    search: { speed: "walk", ticks: 400, next: "return", rank: 2 },
    // While the target is in sight the chase timer is re-armed. Senses' lost_track normally ends a chase first (1 s out
    // of sight); these ticks are the fallback when it does not come.
    chase: { speed: "run", ticks: 100, next: "search", rank: 3 },
    detain: { speed: "stop", ticks: 200, next: "return", rank: 4 },
  },
  on: { sight: "curious", notice: "investigate", spot: "chase" },
  turnTicks: 2,
  lookTicks: 40,
  searchRadius: 4,
  searchTries: 8,
  touchMarginUnits: 16,
  bumpMarginUnits: 4,
  repathTicks: 5,
  stuckTicks: 20,
  fixDwellTicks: 20,
  openDoors: false,
  doorWaitTicks: 40,
  cautiousSpeed: 6,
  approach: { holdTicks: 30, stopUnits: 768, lookTicks: 50 },
  reactions: { noticeUnits: 1280, bodyUnits: 1536, bodyCosHalf: 853 },
  radio: { radiusUnits: 3072, meterPermille: 334 },
  search: { points: 5 },
  memory: { causes: MEMORY_CAUSES, detourTicks: 160, items: ["coin", "can"], movedUnits: 256 },
  resetLook: { pickup: { lookTicks: 70, reachUnits: 256 } },
  routine: { pauseJitterPermille: 300, startPhaseTicks: 40 },
  reaction: { beatTicks: 8, closeUnits: 384, closeStaggerTicks: 12 },
  // 0.5 s wind-up: over the ~340 ms a readable attack tell needs (perceive, decide, act plus input lag).
  grab: { reachUnits: 256, closeTicks: 10, windupTicks: 10 },
  // One roll call every 45-90 s (audio SI-10: a 35 s per-guard timer made the net chatter).
  checkIn: { everyTicks: 1350, jitterTicks: 450, graceTicks: 100, alertPermille: 500 },
  alarm: { awareness: { calm: "calm", alert: "wary", lockdown: "searching" }, postExitOn: ["lockdown"] },
};
