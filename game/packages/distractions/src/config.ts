import { SIGHT_CUES, STIMULUS_CATEGORIES, type SightCue, type StimulusCategory } from "@llmstealth/core";

// Tuning data for distractions. Distances in units (256 per tile), times in ticks (20 per second), priority 0..20.
// The design copy lives in content/design/distractions.json (`engine` block); a test keeps the two equal.

export const RESET_ACTIONS = ["none", "pickup", "relight", "switch_off", "answer", "close", "fix"] as const;
export type ResetAction = (typeof RESET_ACTIONS)[number];
export const RESPONSES = ["glance", "investigate", "search"] as const;
export type Response = (typeof RESPONSES)[number];

// One row per stimulus kind, in the shape of the AI proposal's StimulusDef (team/design/ai-spike/PROPOSAL.md 6.1), so
// npc routes every distraction from this one table. The engine here reads soundRadius, loudness, sightCue, priority,
// category and reset.action; everything else is for npc.
export interface StimulusDef {
  id: string;
  sense: "sound" | "sight" | "both";
  soundRadius: number;
  loudness: number;
  sightCue: SightCue;
  // Units a ground observer sees the cue from; 0 when sightCue is none.
  sightRange: number;
  needsLight: boolean;
  priority: number;
  category: StimulusCategory;
  responders: { investigators: number; holder: boolean; glance: boolean };
  approach: "los" | "touch";
  reset: { action: ResetAction; ticks: number };
  // 0 = lasts until it is reset.
  ttlTicks: number;
  // Tamper only: older than this is not suspicious.
  recencyTicks: number;
  rediscoverable: boolean;
  dedupeUnits: number;
  strike: number;
  // The strongest reaction this kind may ever cause, whatever the abuse counters say (a coin never starts a full search).
  maxResponse: Response;
  // Role kinds that react, in order of preference for the investigator (staff before guards for office devices).
  attracts: string[];
  bark: { first: string; generic: string; fallback: string };
}

export const THROWABLE_KINDS = ["coin", "bottle", "can"] as const;
export type ThrowableKind = (typeof THROWABLE_KINDS)[number];

export interface ThrowableSpec {
  kind: ThrowableKind;
  stimulus: string;
  // Furthest landing point from the thrower; farther aims are pulled back along the same line.
  range: number;
  ticksPerTile: number;
  minFlightTicks: number;
  maxFlightTicks: number;
  // Breaks on landing and leaves shards (a permanent mark); never pickable again.
  breaks: boolean;
  // Lands as a pickup that goes back into the bag.
  reusable: boolean;
}

export const DEVICE_KINDS = ["printer", "phone", "radio", "alarm_clock", "tv", "coffee_machine"] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number];

export interface DeviceSpec {
  stimulus: string;
  triggerVerb: string;
  // Must be the stimulus's reset.action, so the verb an NPC reads from the stimulus is the one the device answers to.
  resetVerb: string;
  // Ticks between the trigger and the first sound (an alarm clock set to go off later).
  delayTicks: number;
  // Ticks it stays on; 0 = until someone resets it or the power goes.
  durationTicks: number;
  // A noise and a stimulus every pulseTicks while on, the first on the tick it turns on.
  pulseTicks: number;
  needsPower: boolean;
  // Ticks after it stops before it can be triggered again.
  cooldownTicks: number;
}

export interface DistractionsConfig {
  throw: {
    // Ticks of wind-up before the item leaves the hand; at least 2 so the aim component is in place when it ends.
    windupTicks: number;
    // A blocked throw lands this far inside the last open tile, so it never sits on a wall line.
    landingInset: number;
    // Interact reach of a landed pickup.
    pickupRange: number;
  };
  stimuli: Record<string, StimulusDef>;
  throwables: Record<string, ThrowableSpec>;
  devices: Record<string, DeviceSpec>;
  lights: {
    // Stimulus ids; "" = not a distraction. Switching on and power restored never are.
    off: string;
    powerCut: string;
    // Role kinds whose switching counts; a guard switching lights is never a distraction.
    byRoles: string[];
  };
  // The same trick (same actor, same stimulus kind) again within the window loses priority each time.
  abuse: {
    windowTicks: number;
    // Permille of priority lost per earlier trick in the window.
    dropPerRepeat: number;
    // Priority never drops below this permille of its base.
    floor: number;
  };
}

const GUARDS = ["guard", "captain"];
const EVERYONE = ["guard", "captain", "civilian"];
const STAFF_FIRST = ["civilian", "guard", "captain"];
const T = 256;

type Row = Omit<StimulusDef, "id" | "bark" | "responders" | "sightRange" | "needsLight" | "recencyTicks" | "rediscoverable"> &
  Partial<Pick<StimulusDef, "responders" | "sightRange" | "needsLight" | "recencyTicks" | "rediscoverable">>;

// Responder defaults by category, from the proposal's table 5.2.
const RESPONDERS: Record<StimulusCategory, StimulusDef["responders"]> = {
  ambient: { investigators: 1, holder: false, glance: true },
  distraction: { investigators: 1, holder: true, glance: true },
  tamper: { investigators: 1, holder: false, glance: true },
  hostile: { investigators: 3, holder: true, glance: false },
};

function def(id: string, r: Row): StimulusDef {
  return {
    id,
    sense: r.sense,
    soundRadius: r.soundRadius,
    loudness: r.loudness,
    sightCue: r.sightCue,
    sightRange: r.sightRange ?? 0,
    needsLight: r.needsLight ?? false,
    priority: r.priority,
    category: r.category,
    responders: r.responders ?? RESPONDERS[r.category],
    approach: r.approach,
    reset: r.reset,
    ttlTicks: r.ttlTicks,
    recencyTicks: r.recencyTicks ?? 0,
    rediscoverable: r.rediscoverable ?? false,
    dedupeUnits: r.dedupeUnits,
    strike: r.strike,
    maxResponse: r.maxResponse,
    attracts: r.attracts,
    bark: { first: `${id}.first`, generic: `${id}.generic`, fallback: "?" },
  };
}

export const DEFAULT_DISTRACTIONS_CONFIG: DistractionsConfig = {
  throw: { windupTicks: 6, landingInset: 32, pickupRange: 256 },
  stimuli: {
    coin_land: def("coin_land", { sense: "sound", soundRadius: 4 * T, loudness: 30, sightCue: "none", priority: 4, category: "distraction", approach: "touch", reset: { action: "pickup", ticks: 30 }, ttlTicks: 600, dedupeUnits: 2 * T, strike: 1, maxResponse: "investigate", attracts: GUARDS }),
    can_land: def("can_land", { sense: "sound", soundRadius: 5 * T, loudness: 40, sightCue: "none", priority: 4, category: "distraction", approach: "touch", reset: { action: "pickup", ticks: 30 }, ttlTicks: 600, dedupeUnits: 2 * T, strike: 1, maxResponse: "investigate", attracts: EVERYONE }),
    bottle_smash: def("bottle_smash", { sense: "both", soundRadius: 7 * T, loudness: 60, sightCue: "object", sightRange: 6 * T, needsLight: true, priority: 4, category: "distraction", approach: "los", reset: { action: "none", ticks: 0 }, ttlTicks: 1200, rediscoverable: true, dedupeUnits: 2 * T, strike: 2, maxResponse: "search", attracts: EVERYONE }),
    printer_jam: def("printer_jam", { sense: "sound", soundRadius: 3 * T, loudness: 35, sightCue: "none", priority: 2, category: "ambient", approach: "touch", reset: { action: "fix", ticks: 60 }, ttlTicks: 0, dedupeUnits: 2 * T, strike: 1, maxResponse: "investigate", attracts: STAFF_FIRST }),
    phone_ring: def("phone_ring", { sense: "sound", soundRadius: 5 * T, loudness: 35, sightCue: "none", priority: 2, category: "ambient", approach: "touch", reset: { action: "answer", ticks: 80 }, ttlTicks: 0, dedupeUnits: 2 * T, strike: 1, maxResponse: "investigate", attracts: STAFF_FIRST }),
    radio_on: def("radio_on", { sense: "sound", soundRadius: 5 * T, loudness: 25, sightCue: "none", priority: 3, category: "distraction", approach: "touch", reset: { action: "switch_off", ticks: 20 }, ttlTicks: 0, dedupeUnits: 2 * T, strike: 1, maxResponse: "search", attracts: GUARDS }),
    alarm_clock_ring: def("alarm_clock_ring", { sense: "sound", soundRadius: 6 * T, loudness: 50, sightCue: "none", priority: 3, category: "distraction", approach: "touch", reset: { action: "switch_off", ticks: 20 }, ttlTicks: 0, dedupeUnits: 2 * T, strike: 1, maxResponse: "search", attracts: EVERYONE }),
    tv_on: def("tv_on", { sense: "both", soundRadius: 5 * T, loudness: 25, sightCue: "light", sightRange: 6 * T, priority: 2, category: "ambient", approach: "touch", reset: { action: "switch_off", ticks: 20 }, ttlTicks: 0, dedupeUnits: 2 * T, strike: 1, maxResponse: "investigate", attracts: EVERYONE }),
    coffee_brew: def("coffee_brew", { sense: "sound", soundRadius: 3 * T, loudness: 20, sightCue: "none", priority: 1, category: "ambient", approach: "touch", reset: { action: "switch_off", ticks: 20 }, ttlTicks: 0, dedupeUnits: 2 * T, strike: 0, maxResponse: "glance", attracts: STAFF_FIRST }),
    lights_off: def("lights_off", { sense: "sight", soundRadius: 0, loudness: 0, sightCue: "light", sightRange: 8 * T, priority: 3, category: "tamper", approach: "touch", reset: { action: "relight", ticks: 20 }, ttlTicks: 0, recencyTicks: 1200, dedupeUnits: 0, strike: 1, maxResponse: "search", attracts: EVERYONE }),
    power_cut: def("power_cut", { sense: "both", soundRadius: 3 * T, loudness: 30, sightCue: "light", sightRange: 8 * T, priority: 5, category: "tamper", approach: "touch", reset: { action: "relight", ticks: 500 }, ttlTicks: 0, recencyTicks: 1200, dedupeUnits: 0, strike: 2, maxResponse: "search", attracts: EVERYONE }),
  },
  throwables: {
    coin: { kind: "coin", stimulus: "coin_land", range: 8 * T, ticksPerTile: 1, minFlightTicks: 4, maxFlightTicks: 12, breaks: false, reusable: true },
    can: { kind: "can", stimulus: "can_land", range: 7 * T, ticksPerTile: 1, minFlightTicks: 4, maxFlightTicks: 12, breaks: false, reusable: true },
    bottle: { kind: "bottle", stimulus: "bottle_smash", range: 6 * T, ticksPerTile: 1, minFlightTicks: 4, maxFlightTicks: 12, breaks: true, reusable: false },
  },
  devices: {
    printer: { stimulus: "printer_jam", triggerVerb: "jam", resetVerb: "fix", delayTicks: 0, durationTicks: 600, pulseTicks: 20, needsPower: true, cooldownTicks: 200 },
    phone: { stimulus: "phone_ring", triggerVerb: "ring", resetVerb: "answer", delayTicks: 40, durationTicks: 400, pulseTicks: 30, needsPower: true, cooldownTicks: 400 },
    radio: { stimulus: "radio_on", triggerVerb: "tune", resetVerb: "switch_off", delayTicks: 0, durationTicks: 0, pulseTicks: 40, needsPower: false, cooldownTicks: 100 },
    alarm_clock: { stimulus: "alarm_clock_ring", triggerVerb: "set", resetVerb: "switch_off", delayTicks: 300, durationTicks: 400, pulseTicks: 10, needsPower: false, cooldownTicks: 200 },
    tv: { stimulus: "tv_on", triggerVerb: "switch_on", resetVerb: "switch_off", delayTicks: 0, durationTicks: 0, pulseTicks: 40, needsPower: true, cooldownTicks: 100 },
    coffee_machine: { stimulus: "coffee_brew", triggerVerb: "brew", resetVerb: "switch_off", delayTicks: 0, durationTicks: 240, pulseTicks: 30, needsPower: true, cooldownTicks: 600 },
  },
  lights: { off: "lights_off", powerCut: "power_cut", byRoles: ["player"] },
  abuse: { windowTicks: 1200, dropPerRepeat: 250, floor: 250 },
};

export type DistractionsOverride = {
  throw?: Partial<DistractionsConfig["throw"]>;
  stimuli?: Record<string, StimulusDef>;
  throwables?: Record<string, ThrowableSpec>;
  devices?: Record<string, DeviceSpec>;
  lights?: Partial<DistractionsConfig["lights"]>;
  abuse?: Partial<DistractionsConfig["abuse"]>;
};

export function mergeDistractionsConfig(over: DistractionsOverride = {}): DistractionsConfig {
  const d = DEFAULT_DISTRACTIONS_CONFIG;
  return {
    throw: { ...d.throw, ...over.throw },
    stimuli: { ...d.stimuli, ...over.stimuli },
    throwables: { ...d.throwables, ...over.throwables },
    devices: { ...d.devices, ...over.devices },
    lights: { ...d.lights, ...over.lights },
    abuse: { ...d.abuse, ...over.abuse },
  };
}

const int = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
const oneOf = (v: unknown, list: readonly string[]) => typeof v === "string" && list.includes(v);

function checkDef(s: StimulusDef, key: string, err: (m: string) => void): void {
  const p = `stimuli.${key}`;
  if (s.id !== key) err(`${p}.id: must equal its key`);
  if (!oneOf(s.sense, ["sound", "sight", "both"])) err(`${p}.sense: sound, sight or both`);
  if (!int(s.soundRadius, 0, 8192)) err(`${p}.soundRadius: integer 0..8192`);
  if (!int(s.loudness, 0, 100)) err(`${p}.loudness: integer 0..100`);
  if (!oneOf(s.sightCue, SIGHT_CUES)) err(`${p}.sightCue: one of ${SIGHT_CUES.join(", ")}`);
  if (!int(s.sightRange, 0, 8192)) err(`${p}.sightRange: integer 0..8192`);
  if ((s.sightCue === "none") !== (s.sightRange === 0)) err(`${p}: sightRange is 0 exactly when sightCue is none`);
  if (s.sense !== "sight" && s.soundRadius === 0) err(`${p}: a sound needs a soundRadius`);
  if (s.sense === "sound" && s.sightCue !== "none") err(`${p}: a sound-only stimulus has no sight cue`);
  if (!int(s.priority, 0, 20)) err(`${p}.priority: integer 0..20`);
  if (!oneOf(s.category, STIMULUS_CATEGORIES)) err(`${p}.category: one of ${STIMULUS_CATEGORIES.join(", ")}`);
  if (!s.responders || !int(s.responders.investigators, 0, 3)) err(`${p}.responders.investigators: integer 0..3`);
  if (!oneOf(s.approach, ["los", "touch"])) err(`${p}.approach: los or touch`);
  if (!s.reset || !oneOf(s.reset.action, RESET_ACTIONS) || !int(s.reset.ticks, 0, 1200)) err(`${p}.reset: action in ${RESET_ACTIONS.join(", ")}, ticks 0..1200`);
  if (!int(s.ttlTicks, 0, 72000) || !int(s.recencyTicks, 0, 72000) || !int(s.dedupeUnits, 0, 8192)) err(`${p}: ttl, recency, dedupe integers`);
  if (!int(s.strike, 0, 3)) err(`${p}.strike: integer 0..3`);
  if (!oneOf(s.maxResponse, RESPONSES)) err(`${p}.maxResponse: one of ${RESPONSES.join(", ")}`);
  if (!Array.isArray(s.attracts) || s.attracts.some((r) => typeof r !== "string" || r === "")) err(`${p}.attracts: list of role ids`);
}

export function checkDistractionsConfig(c: DistractionsConfig): string[] {
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);
  const ref = (id: string, p: string) => {
    if (!c.stimuli[id]) err(`${p}.stimulus: unknown stimulus "${id}"`);
  };
  if (!int(c.throw.windupTicks, 2, 100)) err("throw.windupTicks: integer 2..100");
  if (!int(c.throw.landingInset, 1, 127)) err("throw.landingInset: integer 1..127");
  if (!int(c.throw.pickupRange, 64, 2048)) err("throw.pickupRange: integer 64..2048");
  for (const [k, s] of Object.entries(c.stimuli)) checkDef(s, k, err);
  for (const [id, t] of Object.entries(c.throwables)) {
    const p = `throwables.${id}`;
    if (!(THROWABLE_KINDS as readonly string[]).includes(t.kind)) err(`${p}.kind: one of ${THROWABLE_KINDS.join(", ")}`);
    ref(t.stimulus, p);
    if (!int(t.range, 256, 8192)) err(`${p}.range: integer 256..8192`);
    if (!int(t.ticksPerTile, 0, 20)) err(`${p}.ticksPerTile: integer 0..20`);
    if (!int(t.minFlightTicks, 1, 200) || !int(t.maxFlightTicks, t.minFlightTicks, 200)) err(`${p}: 1 <= minFlightTicks <= maxFlightTicks <= 200`);
    if (t.breaks && t.reusable) err(`${p}: an item that breaks cannot be reusable`);
  }
  for (const [id, d] of Object.entries(c.devices)) {
    const p = `devices.${id}`;
    ref(d.stimulus, p);
    if (typeof d.triggerVerb !== "string" || d.triggerVerb === "") err(`${p}.triggerVerb: non-empty`);
    if (c.stimuli[d.stimulus] && d.resetVerb !== c.stimuli[d.stimulus]!.reset.action) err(`${p}.resetVerb: must be the stimulus's reset.action`);
    if (d.triggerVerb === d.resetVerb) err(`${p}: triggerVerb and resetVerb must differ`);
    if (!int(d.delayTicks, 0, 72000)) err(`${p}.delayTicks: integer 0..72000`);
    if (!int(d.durationTicks, 0, 72000)) err(`${p}.durationTicks: integer 0..72000 (0 = until reset)`);
    if (!int(d.pulseTicks, 1, 1200)) err(`${p}.pulseTicks: integer 1..1200`);
    if (!int(d.cooldownTicks, 0, 72000)) err(`${p}.cooldownTicks: integer 0..72000`);
    if (typeof d.needsPower !== "boolean") err(`${p}.needsPower: boolean`);
  }
  for (const k of ["off", "powerCut"] as const) if (c.lights[k] !== "") ref(c.lights[k], `lights.${k}`);
  if (!Array.isArray(c.lights.byRoles)) err("lights.byRoles: list of role ids");
  if (!int(c.abuse.windowTicks, 0, 72000)) err("abuse.windowTicks: integer 0..72000");
  if (!int(c.abuse.dropPerRepeat, 0, 1000)) err("abuse.dropPerRepeat: integer 0..1000");
  if (!int(c.abuse.floor, 0, 1000)) err("abuse.floor: integer 0..1000");
  return errors;
}
