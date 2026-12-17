import type { EntityId, GameEvent } from "@llmstealth/core";
import type { MissionDef, ObjectiveDef, ObjectiveType } from "./definition.js";
import { evaluateStars, scoreRun, testConds, type Difficulty, type RunStats, type Score, type ScoringConfig, type StarResult } from "./scoring.js";

export const MISSION_EVENTS = {
  started: "mission_started",
  objectiveDone: "objective_done",
  won: "mission_won",
  failed: "mission_failed",
  blocked: "objective_blocked",
} as const;

// Consumed by name only, so this package never imports the emitting packages.
export const MISSION_LISTENS = {
  itemPicked: "item_picked",
  zoneEntered: "zone_entered",
  exitReached: "exit_reached",
  interact: "interact",
  read: "read",
  spot: "spot",
  disguiseBlown: "disguise_blown",
  witness: "witness",
  alarmRaised: "alarm_raised",
  alarmLevel: "alarm_level",
  kill: "kill",
  knockedOut: "knocked_out",
  takedown: "takedown",
  bodyFound: "body_found",
  caught: "caught",
  noticed: "noticed",
  radioCheck: "radio_check",
  clockStep: "clock_step",
} as const;

export type MissionPhase = "briefing" | "playing" | "won" | "failed";
export type FailReason = "caught";

export interface ObjectiveDoneEvent {
  id: string;
  type: ObjectiveType;
  optional: boolean;
  tick: number;
}
export interface MissionWonEvent {
  mission: string;
  tick: number;
  starIds: string[];
}
// An exit reached before the objectives it requires (G14), so the HUD can say what is still missing.
export interface ObjectiveBlockedEvent {
  id: string;
  missing: string[];
  tick: number;
}
export interface MissionFailedEvent {
  mission: string;
  reason: FailReason;
  tick: number;
}

export interface MissionOptions {
  scoring: ScoringConfig;
  // detection.json spotMergeTicks.
  spotMergeTicks: number;
  difficulty: Difficulty;
  // From the level file; without it the time row scores 0.
  parTimeSeconds?: number | null;
  isPlayer?: (e: EntityId) => boolean;
  // Entity id to its map name ("exit-stair", "terminal-server"); needed to match escape and interact targets.
  nameOf?: (e: EntityId) => string | undefined;
  // Entity id to its zone id; when given, objective zones are checked too.
  zoneOf?: (e: EntityId) => string | undefined;
}

export interface ObjectiveState {
  id: string;
  type: ObjectiveType;
  optional: boolean;
  done: boolean;
  doneTick: number | null;
  // Pickups so far toward a counted steal objective (params.count); absent otherwise.
  got?: number;
}

export interface RunExtras {
  takedownsLethal: number;
  takedownsNonLethal: number;
  // Spot events before merging.
  spotsRaw: number;
}

export type ReceiptVariant = "ghost" | "nonLethal" | "lethal";

export interface PayLine {
  kind: string;
  amount: number;
  earned: boolean;
}

// Everything the results screen and the receipt need; a pure function of the event stream.
export interface MissionResult {
  mission: string;
  phase: MissionPhase;
  failReason: FailReason | null;
  difficulty: Difficulty;
  startTick: number | null;
  endTick: number | null;
  stats: RunStats;
  extras: RunExtras;
  objectives: ObjectiveState[];
  stars: StarResult[];
  starsEarned: number;
  hardClear: boolean;
  score: Score;
  pay: { fee: number; bonuses: PayLine[]; total: number } | null;
  receipt: { variant: ReceiptVariant; key: string | null } | null;
  // Won-run badges beside the stars ("never-noticed").
  badges: string[];
  // What the player used, as map names and name:verb, for the level's own badges (evaluateBadges).
  used: string[];
  facts: RunFacts;
}

// Run facts for badges and debrief lines. The same numbers are in stats under flat keys (rollCallsMissed,
// objectiveTick.<id>, openedEarly, missedVan) so badge conditions can test them.
export interface RunFacts {
  // Roll calls a downed guard failed to answer (radio_check missed).
  rollCallsMissed: number;
  // World tick each done objective completed on.
  objectiveTick: Record<string, number>;
  // The vault was opened from the override console: the clock's `override` step fired before (or without) its `lock`.
  openedEarly: boolean;
  // Left by an escape target other than the first listed (c1-l3: the gate after the van left).
  missedVan: boolean;
  exitUsed: string | null;
}

export interface Emit {
  type: string;
  payload: unknown;
}

type P = Record<string, unknown>;
const field = (e: GameEvent, ...keys: string[]): unknown => {
  const p = e.payload as P | null;
  if (!p || typeof p !== "object") return undefined;
  for (const k of keys) if (p[k] !== undefined) return p[k];
  return undefined;
};

export class MissionRun {
  private phaseNow: MissionPhase = "briefing";
  private failReason: FailReason | null = null;
  private startTick: number | null = null;
  private endTick: number | null = null;
  private done = new Map<string, number>();
  // Pickups so far for steal objectives with a count above 1.
  private progress = new Map<string, number>();
  private lastSpot: number | null = null;
  private spots = 0;
  private spotsRaw = 0;
  private lastWitness: number | null = null;
  private witnessed = 0;
  private alarms = 0;
  private killed = new Set<string>();
  private civHarmed = new Set<string>();
  private civKilled = new Set<string>();
  private bodies = new Set<string>();
  private tdLethal = 0;
  private tdNonLethal = 0;
  private noticed = 0;
  private reflex = 0;
  private used = new Set<string>();
  private missedCalls = 0;
  private clockFired = new Map<string, number>();
  private exitUsed: string | null = null;

  constructor(
    readonly mission: MissionDef,
    private readonly opts: MissionOptions,
  ) {}

  get phase(): MissionPhase {
    return this.phaseNow;
  }

  begin(tick: number): Emit[] {
    if (this.phaseNow !== "briefing") return [];
    this.phaseNow = "playing";
    this.startTick = tick;
    return [{ type: MISSION_EVENTS.started, payload: { mission: this.mission.id, tick } }];
  }

  // Back to briefing with empty counters; the host rebuilds the world for the retry.
  restart(): void {
    Object.assign(this, new MissionRun(this.mission, this.opts));
  }

  handle(e: GameEvent): Emit[] {
    if (this.phaseNow !== "playing") return [];
    const L = MISSION_LISTENS;
    const out: Emit[] = [];
    switch (e.type) {
      case L.itemPicked:
        if (this.mine(field(e, "actor"))) this.tryComplete("steal", e, out, (o) => o.params.item === field(e, "item") && this.inZone(o, field(e, "pickup")));
        break;
      case L.zoneEntered:
        if (this.mine(field(e, "actor"))) this.tryComplete("reach", e, out, (o) => o.params.zone === field(e, "zone"));
        break;
      case L.exitReached:
        if (this.mine(field(e, "actor"))) {
          this.exitUsed = this.nameOfField(field(e, "exit"));
          this.tryComplete("escape", e, out, (o) => this.isTarget(o, field(e, "exit"), true) && this.inZone(o, field(e, "exit")));
        }
        break;
      case L.radioCheck:
        if (field(e, "missed") === true) this.missedCalls++;
        break;
      case L.clockStep: {
        const step = field(e, "step");
        if (typeof step === "string" && field(e, "skipped") !== true && !this.clockFired.has(step)) this.clockFired.set(step, e.tick);
        break;
      }
      case L.interact:
      case L.read:
        if (this.mine(field(e, "actor"))) this.noteUse(field(e, "target"), field(e, "verb"));
        if (this.mine(field(e, "actor"))) this.tryComplete("interact", e, out, (o) => this.isTarget(o, field(e, "target"), false));
        break;
      case L.spot:
      case L.disguiseBlown:
        if (this.mine(field(e, "target"))) this.countSpot(e.tick);
        break;
      // A civilian at full meter: seen, though no guard spotted you.
      case L.witness:
        if (this.mine(field(e, "target"))) this.countWitness(e.tick);
        break;
      case L.alarmRaised:
        this.alarms++;
        break;
      // The facility going on alert for a guard who missed his radio call, or on a clock step (an early-opened
      // vault found at roll call), is an alarm the player caused; camera alarms already count above.
      case L.alarmLevel: {
        const p = e.payload as { prev?: string; cause?: string };
        if (p.prev === "calm" && (p.cause === "missing" || p.cause === "clock")) this.alarms++;
        break;
      }
      case L.kill:
        this.harm(e, true);
        break;
      case L.knockedOut:
        this.harm(e, false);
        break;
      // A takedown is followed by kill or knocked_out for the same victim; the sets in harm() keep it counted once.
      case L.takedown: {
        const lethal = field(e, "kind") === "kill";
        if (field(e, "reflex") === true && this.mine(field(e, "actor"))) this.reflex++;
        if (lethal) this.tdLethal++;
        else this.tdNonLethal++;
        this.harm(e, lethal);
        break;
      }
      case L.noticed:
        if (this.mine(field(e, "target"))) this.noticed++;
        break;
      case L.bodyFound:
        this.bodies.add(this.key(e, "body", "target", "victim"));
        break;
      case L.caught:
        if (this.mine(field(e, "target"))) {
          this.phaseNow = "failed";
          this.failReason = "caught";
          this.endTick = e.tick;
          out.push({ type: MISSION_EVENTS.failed, payload: { mission: this.mission.id, reason: "caught", tick: e.tick } satisfies MissionFailedEvent });
        }
        break;
    }
    return out;
  }

  facts(): RunFacts {
    const override = this.clockFired.get("override");
    const lock = this.clockFired.get("lock");
    const esc = this.mission.objectives.find((o) => o.type === "escape" && this.done.has(o.id) && o.params.targets !== undefined);
    return {
      rollCallsMissed: this.missedCalls,
      objectiveTick: Object.fromEntries(this.done),
      openedEarly: override !== undefined && (lock === undefined || override < lock),
      missedVan: !!esc && this.exitUsed !== null && this.exitUsed !== esc.params.targets![0],
      exitUsed: this.exitUsed,
    };
  }

  stats(): RunStats {
    const opt = this.mission.objectives.filter((o) => o.optional);
    const end = this.endTick ?? this.startTick ?? 0;
    const f = this.facts();
    return {
      rollCallsMissed: f.rollCallsMissed,
      openedEarly: f.openedEarly ? 1 : 0,
      missedVan: f.missedVan ? 1 : 0,
      ...Object.fromEntries(Object.entries(f.objectiveTick).map(([k, v]) => [`objectiveTick.${k}`, v])),
      completed: this.phaseNow === "won" ? 1 : 0,
      ticks: this.startTick === null ? 0 : end - this.startTick,
      spots: this.spots,
      witnessed: this.witnessed,
      alarms: this.alarms,
      kills: this.killed.size,
      civiliansHarmed: this.civHarmed.size,
      civiliansKilled: this.civKilled.size,
      bodiesFound: this.bodies.size,
      optionalDone: opt.filter((o) => this.done.has(o.id)).length,
      optionalTotal: opt.length,
      noticed: this.noticed,
      reflexTakedowns: this.reflex,
    };
  }

  result(): MissionResult {
    const { scoring, difficulty } = this.opts;
    const s = this.stats();
    const stars = evaluateStars(scoring, this.mission.stars, s);
    const won = this.phaseNow === "won";
    const starsEarned = Math.min(3, stars.filter((x) => x.met).length);
    const pay = this.mission.pay && {
      fee: won ? this.mission.pay.fee : 0,
      bonuses: this.mission.pay.bonuses.map((b) => ({ kind: b.kind, amount: b.amount, earned: stars.some((x) => x.met && x.kind === b.kind) })),
      total: 0,
    };
    if (pay) pay.total = pay.fee + pay.bonuses.reduce((a, b) => a + (b.earned ? b.amount : 0), 0);
    let receipt: MissionResult["receipt"] = null;
    if (won) {
      const k = scoring.stars.kinds;
      const variant: ReceiptVariant = k.ghost && testConds(scoring, k.ghost.when, s) ? "ghost" : k.nonLethal && testConds(scoring, k.nonLethal.when, s) ? "nonLethal" : "lethal";
      receipt = { variant, key: this.mission.receipt[variant] ?? null };
    }
    return {
      mission: this.mission.id,
      phase: this.phaseNow,
      failReason: this.failReason,
      difficulty,
      startTick: this.startTick,
      endTick: this.endTick,
      stats: s,
      extras: { takedownsLethal: this.tdLethal, takedownsNonLethal: this.tdNonLethal, spotsRaw: this.spotsRaw },
      objectives: this.mission.objectives.map((o) => ({ id: o.id, type: o.type, optional: o.optional, done: this.done.has(o.id), doneTick: this.done.get(o.id) ?? null, ...(o.params.count !== undefined ? { got: Math.min(o.params.count, this.progress.get(o.id) ?? 0) } : {}) })),
      stars,
      starsEarned,
      hardClear: won && difficulty === "hard",
      score: scoreRun(scoring, s, difficulty, this.opts.parTimeSeconds ?? null),
      pay,
      receipt,
      badges: won && s.noticed === 0 ? ["never-noticed"] : [],
      used: [...this.used],
      facts: this.facts(),
    };
  }

  private noteUse(target: unknown, verb: unknown): void {
    const name = typeof target === "string" ? target : typeof target === "number" ? this.opts.nameOf?.(target) : undefined;
    if (!name) return;
    this.used.add(name);
    if (typeof verb === "string") this.used.add(`${name}:${verb}`);
  }

  private mine(actor: unknown): boolean {
    return !this.opts.isPlayer || (typeof actor === "number" && this.opts.isPlayer(actor));
  }

  private nameOfField(v: unknown): string | null {
    return typeof v === "string" ? v : typeof v === "number" ? (this.opts.nameOf?.(v) ?? null) : null;
  }

  // Payloads may carry the map name directly (string) or an entity id the host resolves.
  private isTarget(o: ObjectiveDef, v: unknown, anyIfUnset: boolean): boolean {
    const want = o.params.targets ?? (o.params.target !== undefined ? [o.params.target] : undefined);
    if (want === undefined) return anyIfUnset;
    const name = this.nameOfField(v);
    return name !== null && want.includes(name);
  }

  private inZone(o: ObjectiveDef, v: unknown): boolean {
    if (o.params.zone === undefined || !this.opts.zoneOf || typeof v !== "number") return true;
    return this.opts.zoneOf(v) === o.params.zone;
  }

  // Victim ids keep bodies and kills from counting twice when two systems report the same death.
  private key(e: GameEvent, ...keys: string[]): string {
    const v = field(e, ...keys);
    return v === undefined ? `${e.type}@${e.tick}#${e.cause}` : String(v);
  }

  private harm(e: GameEvent, lethal: boolean): void {
    const victim = this.key(e, "victim", "target", "npc");
    if (field(e, "role") === "civilian") {
      this.civHarmed.add(victim);
      if (lethal) this.civKilled.add(victim);
    } else if (lethal && field(e, "objectiveTarget") !== true) this.killed.add(victim);
  }

  private countSpot(tick: number): void {
    this.spotsRaw++;
    if (this.lastSpot !== null && tick - this.lastSpot < this.opts.spotMergeTicks) return;
    this.lastSpot = tick;
    this.spots++;
  }

  private countWitness(tick: number): void {
    if (this.lastWitness !== null && tick - this.lastWitness < this.opts.spotMergeTicks) return;
    this.lastWitness = tick;
    this.witnessed++;
  }

  private tryComplete(type: ObjectiveType, e: GameEvent, out: Emit[], match: (o: ObjectiveDef) => boolean): void {
    for (const o of this.mission.objectives) {
      if (o.type !== type || this.done.has(o.id) || !match(o)) continue;
      const missing = o.requires.filter((r) => !this.done.has(r));
      if (missing.length > 0) {
        if (type === "escape") out.push({ type: MISSION_EVENTS.blocked, payload: { id: o.id, missing, tick: e.tick } satisfies ObjectiveBlockedEvent });
        continue;
      }
      if (o.params.count !== undefined) {
        const got = (this.progress.get(o.id) ?? 0) + 1;
        this.progress.set(o.id, got);
        if (got < o.params.count) continue;
      }
      this.done.set(o.id, e.tick);
      out.push({ type: MISSION_EVENTS.objectiveDone, payload: { id: o.id, type: o.type, optional: o.optional, tick: e.tick } satisfies ObjectiveDoneEvent });
    }
    if (this.mission.objectives.every((o) => o.optional || this.done.has(o.id))) {
      this.phaseNow = "won";
      this.endTick = e.tick;
      const starIds = this.result().stars.filter((s) => s.met).map((s) => s.id);
      out.push({ type: MISSION_EVENTS.won, payload: { mission: this.mission.id, tick: e.tick, starIds } satisfies MissionWonEvent });
    }
  }
}
