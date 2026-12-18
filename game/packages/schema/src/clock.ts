// The facility clock (E1): one per level, in the design sidecar's `clock` block. Steps fire at a facility time or on
// an event and apply consequences from a closed set. Times are facility seconds since midnight here; the runtime
// turns them into sim ticks with the clock's ticksPerMinute.

export const CLOCK_DOS = [
  "open", "close", "lock", "unlock", "enable", "disable",
  "swap_routes", "guard_post",
  "spawn", "remove",
  "roll_call", "raise_tier", "check",
  "light_ramp", "cut_zone", "light_pulse",
  "cue",
] as const;
export type ClockDo = (typeof CLOCK_DOS)[number];
// Doors, devices, spawns and lights: what the timer itself does, with no guard in the loop.
export const MACHINE_DOS = ["open", "close", "lock", "unlock", "enable", "disable", "spawn", "remove", "light_ramp", "cut_zone", "light_pulse"] as const satisfies readonly ClockDo[];

export const CLOCK_TRIGGERS = ["guard_missing", "alarm_raised", "objective_done", "body_found", "power_cut", "interact", "witness", "alarm_level"] as const;
export type ClockTrigger = (typeof CLOCK_TRIGGERS)[number];

export const CLOCK_TIERS = ["calm", "alert", "lockdown"] as const;

// 20 ticks a second, so a 1x clock is 1200 ticks a facility minute.
export const CLOCK_TICKS_PER_MINUTE_1X = 1200;

export interface ClockSpot {
  x: number;
  y: number;
  face: number;
}

export interface ClockConsequence {
  do: ClockDo;
  // An entity name: a door, an exit, an NPC to remove, a fuse box for cut_zone.
  target?: string;
  // unlock: open it too.
  open?: boolean;
  // swap_routes: the route set, and optionally only these guards (names).
  set?: string;
  guards?: string[];
  // A chatter exchange the host plays when the step fires; carried on clock_step.
  exchange?: { id: string; at: string };
  // guard_post: the guard, his tile and facing (the same fields as onObjective guard_post, with the tile in `spot`
  // because `at` is the step's time).
  guard?: string;
  spot?: ClockSpot;
  seconds?: number;
  options?: ClockSpot[];
  hurry?: boolean;
  // light_ramp, light_pulse: a circuit id; ramp to `to` intensity over `seconds` (real seconds).
  circuit?: string;
  to?: number;
  // cut_zone: restore instead of cut.
  restore?: boolean;
  // spawn: an asset at `spot`, optionally on a route.
  asset?: string;
  route?: string;
  floor?: number;
  // cue: an audio cue id.
  cue?: string;
  // Turn this circuit's lights on as part of the step.
  lights?: string;
  // check: the hiding places (names) the guard opens in turn; a player hidden in one is caught.
  targets?: string[];
}

// A step that only fires while another step has (or has not) fired yet; an unmet timed step skips that firing.
export interface ClockCondition {
  fired?: string;
  notFired?: string;
}

export interface ClockStepDef extends ClockConsequence {
  id: string;
  // Facility seconds since midnight; exactly one of at / on.
  at?: number;
  on?: { event: ClockTrigger; minTier?: (typeof CLOCK_TIERS)[number]; match: Record<string, string | number | boolean> };
  // Facility seconds after the trigger.
  delay: number;
  // Repeat every `every` facility seconds up to and including `until`.
  every: number;
  until: number;
  once: boolean;
  then: ClockConsequence[];
  // Facility time of the warning, or its lead in real seconds; labelled steps default to hud.warnSeconds.
  warnAt?: number;
  warnSeconds?: number;
  // A strings key; no label means the step is hidden from the HUD.
  label?: string;
  // Fires only when this holds; a conditional step with once fires a single time.
  if?: ClockCondition;
  // Waits while the facility is on alert or in lockdown and fires once it is calm again (critic round 4 G4-3: a
  // supervisor a man short does not sign the vault open). Guard steps only: a time lock or a lamp timer fires on
  // time whatever the alert (owner call 2026-12-18), so MACHINE_DOS reject it.
  holdOnAlert?: boolean;
}

export interface ClockDef {
  start: number;
  // Sim ticks per facility minute; from `scale` (facility seconds per real second) when not given.
  ticksPerMinute: number;
  hud: { show: number; warnSeconds: number };
  // Route set -> guard name -> route id (swap_routes).
  routeSets: Record<string, Record<string, string>>;
  steps: ClockStepDef[];
}

export type ClockResult = { ok: true; clock: ClockDef } | { ok: false; errors: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const TIME = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

// "HH:MM[:SS]" to seconds, or undefined.
export function parseClockTime(v: unknown): number | undefined {
  if (typeof v !== "string") return undefined;
  const m = TIME.exec(v);
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const s = m[3] === undefined ? 0 : Number(m[3]);
  if (h > 23 || min > 59 || s > 59) return undefined;
  return h * 3600 + min * 60 + s;
}

export function clockTimeText(seconds: number): string {
  const s = ((seconds % 86400) + 86400) % 86400;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

const NEEDS: Partial<Record<ClockDo, Array<keyof ClockConsequence>>> = {
  open: ["target"], close: ["target"], lock: ["target"], unlock: ["target"], enable: ["target"], disable: ["target"],
  remove: ["target"], cut_zone: ["target"],
  swap_routes: ["set"],
  guard_post: ["guard", "spot"],
  spawn: ["asset", "spot"],
  light_ramp: ["circuit", "to"],
  light_pulse: ["circuit"],
  cue: ["cue"],
  check: ["guard", "targets"],
};
const CONSEQUENCE_KEYS = new Set(["do", "target", "open", "set", "guards", "exchange", "guard", "spot", "seconds", "options", "hurry", "circuit", "to", "restore", "asset", "route", "floor", "cue", "lights", "targets", "note"]);
const STEP_KEYS = new Set([...CONSEQUENCE_KEYS, "id", "at", "on", "delay", "every", "until", "once", "then", "warnAt", "warnSeconds", "label", "if", "holdOnAlert"]);

function spotOf(v: unknown, path: string, err: (p: string, m: string) => void): ClockSpot | undefined {
  if (!isObj(v) || !Number.isInteger(v.x) || !Number.isInteger(v.y)) {
    err(path, "must be {x, y} whole tiles");
    return undefined;
  }
  const face = v.face ?? 0;
  if (![0, 90, 180, 270].includes(face as number)) err(`${path}.face`, "must be 0, 90, 180 or 270");
  return { x: v.x as number, y: v.y as number, face: face as number };
}

function consequence(raw: Obj, path: string, err: (p: string, m: string) => void, keys: Set<string>): ClockConsequence | undefined {
  for (const k of Object.keys(raw)) if (!keys.has(k)) err(`${path}.${k}`, "unknown field");
  if (typeof raw.do !== "string" || !(CLOCK_DOS as readonly string[]).includes(raw.do)) {
    err(`${path}.do`, `unknown consequence ${JSON.stringify(raw.do)} (known: ${CLOCK_DOS.join(", ")})`);
    return undefined;
  }
  const c: ClockConsequence = { do: raw.do as ClockDo };
  for (const k of ["target", "set", "guard", "circuit", "asset", "route", "cue", "lights"] as const) {
    if (raw[k] === undefined) continue;
    if (typeof raw[k] !== "string" || raw[k] === "") err(`${path}.${k}`, "must be a non-empty string");
    else c[k] = raw[k] as string;
  }
  for (const k of ["open", "hurry", "restore"] as const) {
    if (raw[k] === undefined) continue;
    if (typeof raw[k] !== "boolean") err(`${path}.${k}`, "must be true or false");
    else c[k] = raw[k] as boolean;
  }
  for (const k of ["seconds", "to", "floor"] as const) {
    if (raw[k] === undefined) continue;
    if (!Number.isInteger(raw[k]) || (raw[k] as number) < 0) err(`${path}.${k}`, "must be a whole number >= 0");
    else c[k] = raw[k] as number;
  }
  if (raw.guards !== undefined) {
    if (!Array.isArray(raw.guards) || raw.guards.some((g) => typeof g !== "string" || g === "")) err(`${path}.guards`, "must be a list of names");
    else c.guards = [...(raw.guards as string[])];
  }
  if (raw.targets !== undefined) {
    if (!Array.isArray(raw.targets) || raw.targets.length === 0 || raw.targets.some((g) => typeof g !== "string" || g === "")) err(`${path}.targets`, "must be a non-empty list of names");
    else c.targets = [...(raw.targets as string[])];
  }
  if (raw.exchange !== undefined) {
    if (!isObj(raw.exchange) || typeof raw.exchange.id !== "string") err(`${path}.exchange`, "must be {id, at}");
    else c.exchange = { id: raw.exchange.id, at: typeof raw.exchange.at === "string" ? raw.exchange.at : "" };
  }
  if (raw.spot !== undefined) c.spot = spotOf(raw.spot, `${path}.spot`, err);
  if (raw.options !== undefined) {
    if (!Array.isArray(raw.options)) err(`${path}.options`, "must be a list of spots");
    else c.options = raw.options.map((o, i) => spotOf(o, `${path}.options[${i}]`, err)).filter((o): o is ClockSpot => o !== undefined);
  }
  for (const k of NEEDS[c.do] ?? []) if (c[k] === undefined) err(`${path}.${k}`, `is required for ${c.do}`);
  return c;
}

// Checks the shape and returns the clock in facility seconds. Names are checked against the map when it is wired.
export function validateClock(raw: unknown): ClockResult {
  const errors: string[] = [];
  const err = (p: string, m: string) => errors.push(`clock.${p}: ${m}`);
  if (!isObj(raw)) return { ok: false, errors: ["clock: must be an object"] };
  for (const k of Object.keys(raw)) if (!["start", "ticksPerMinute", "scale", "hud", "routeSets", "steps", "note"].includes(k)) err(k, "unknown field");
  const start = parseClockTime(raw.start ?? "00:00");
  if (start === undefined) err("start", 'must be "HH:MM" or "HH:MM:SS"');
  let tpm = CLOCK_TICKS_PER_MINUTE_1X;
  if (raw.ticksPerMinute !== undefined) {
    if (!Number.isInteger(raw.ticksPerMinute) || (raw.ticksPerMinute as number) < 1) err("ticksPerMinute", "must be a whole number >= 1");
    else tpm = raw.ticksPerMinute as number;
  } else if (raw.scale !== undefined) {
    const s = raw.scale;
    if (typeof s !== "number" || s <= 0 || !Number.isInteger(CLOCK_TICKS_PER_MINUTE_1X / s)) err("scale", `must divide ${CLOCK_TICKS_PER_MINUTE_1X} into whole ticks a minute (1, 2, 3, 4, 5, 6, ...)`);
    else tpm = CLOCK_TICKS_PER_MINUTE_1X / s;
  }
  const hudRaw = isObj(raw.hud) ? raw.hud : {};
  const hud = { show: Number.isInteger(hudRaw.show) ? (hudRaw.show as number) : 2, warnSeconds: Number.isInteger(hudRaw.warnSeconds) ? (hudRaw.warnSeconds as number) : 10 };
  if (raw.hud !== undefined && (!isObj(raw.hud) || hud.show < 0 || hud.warnSeconds < 0)) err("hud", "must be {show, warnSeconds} whole numbers >= 0");

  const routeSets: Record<string, Record<string, string>> = {};
  if (raw.routeSets !== undefined) {
    if (!isObj(raw.routeSets)) err("routeSets", "must map set -> guard name -> route id");
    else
      for (const [set, m] of Object.entries(raw.routeSets)) {
        if (!isObj(m) || Object.values(m).some((r) => typeof r !== "string" || r === "")) err(`routeSets.${set}`, "must map guard name -> route id");
        else routeSets[set] = { ...(m as Record<string, string>) };
      }
  }

  const steps: ClockStepDef[] = [];
  const ids = new Set<string>();
  if (!Array.isArray(raw.steps)) err("steps", "must be a list");
  else
    raw.steps.forEach((s, i) => {
      const p = `steps[${i}]`;
      if (!isObj(s)) return err(p, "must be an object");
      const id = typeof s.id === "string" && s.id !== "" ? s.id : "";
      if (id === "") err(`${p}.id`, "must be a non-empty string");
      else if (ids.has(id)) err(`${p}.id`, `duplicate step id "${id}"`);
      ids.add(id);
      const c = consequence(s, p, err, STEP_KEYS);
      if ((s.at === undefined) === (s.on === undefined)) err(p, "needs exactly one of at or on");
      const at = s.at === undefined ? undefined : parseClockTime(s.at);
      if (s.at !== undefined && at === undefined) err(`${p}.at`, 'must be "HH:MM" or "HH:MM:SS"');
      if (at !== undefined && start !== undefined && at < start) err(`${p}.at`, "is before the clock's start");
      let on: ClockStepDef["on"];
      if (s.on !== undefined) {
        if (!isObj(s.on) || !(CLOCK_TRIGGERS as readonly unknown[]).includes(s.on.event)) err(`${p}.on.event`, `must be one of ${CLOCK_TRIGGERS.join(", ")}`);
        else {
          const { event, minTier, ...match } = s.on;
          if (minTier !== undefined && !(CLOCK_TIERS as readonly unknown[]).includes(minTier)) err(`${p}.on.minTier`, `must be one of ${CLOCK_TIERS.join(", ")}`);
          for (const [k, v] of Object.entries(match)) if (!["string", "number", "boolean"].includes(typeof v)) err(`${p}.on.${k}`, "a filter must be a string, number or boolean");
          on = { event: event as ClockTrigger, match: match as Record<string, string | number | boolean>, ...(minTier !== undefined ? { minTier: minTier as (typeof CLOCK_TIERS)[number] } : {}) };
        }
      }
      const span = (k: "delay" | "every") => {
        if (s[k] === undefined) return 0;
        const v = parseClockTime(s[k]);
        if (v === undefined) err(`${p}.${k}`, 'must be a span "HH:MM:SS"');
        return v ?? 0;
      };
      const delay = span("delay");
      const every = span("every");
      if (s.delay !== undefined && s.on === undefined) err(`${p}.delay`, "only applies to an on step");
      if (s.every !== undefined && s.at === undefined) err(`${p}.every`, "only applies to an at step");
      if (s.every !== undefined && every < 1) err(`${p}.every`, "must be at least one second");
      let until = at ?? 0;
      if (s.until !== undefined) {
        const u = parseClockTime(s.until);
        if (u === undefined || s.every === undefined) err(`${p}.until`, 'must be "HH:MM[:SS]" with every');
        else until = u;
      } else if (every > 0) until = 86399;
      if (s.once !== undefined && typeof s.once !== "boolean") err(`${p}.once`, "must be true or false");
      if (s.holdOnAlert !== undefined && typeof s.holdOnAlert !== "boolean") err(`${p}.holdOnAlert`, "must be true or false");
      if (s.holdOnAlert === true && (MACHINE_DOS as readonly string[]).includes(s.do as string))
        err(`${p}.holdOnAlert`, `"${String(s.do)}" is a machine step and cannot hold on alert: alerts change guards, not the timer`);
      if (s.label !== undefined && (typeof s.label !== "string" || s.label === "")) err(`${p}.label`, "must be a strings key");
      const warnAt = s.warnAt === undefined ? undefined : parseClockTime(s.warnAt);
      if (s.warnAt !== undefined && (warnAt === undefined || at === undefined || warnAt > at)) err(`${p}.warnAt`, "must be a time on an at step, not after it");
      if (s.warnSeconds !== undefined && (!Number.isInteger(s.warnSeconds) || (s.warnSeconds as number) < 0)) err(`${p}.warnSeconds`, "must be a whole number >= 0");
      const then: ClockConsequence[] = [];
      if (s.then !== undefined) {
        if (!Array.isArray(s.then)) err(`${p}.then`, "must be a list of consequences");
        else
          s.then.forEach((t, j) => {
            if (!isObj(t)) return err(`${p}.then[${j}]`, "must be an object");
            const tc = consequence(t, `${p}.then[${j}]`, err, CONSEQUENCE_KEYS);
            if (tc) then.push(tc);
          });
      }
      let cond: ClockCondition | undefined;
      if (s.if !== undefined) {
        const f = isObj(s.if) ? s.if : {};
        const keys = Object.keys(f);
        if (!isObj(s.if) || keys.length !== 1 || !["fired", "notFired"].includes(keys[0]!) || typeof f[keys[0]!] !== "string") err(`${p}.if`, 'must be {fired: "<step id>"} or {notFired: "<step id>"}');
        else cond = { [keys[0]!]: f[keys[0]!] as string };
      }
      if (!c) return;
      steps.push({
        ...c,
        id,
        ...(at !== undefined ? { at } : {}),
        ...(on ? { on } : {}),
        delay,
        every,
        until,
        once: typeof s.once === "boolean" ? s.once : true,
        then,
        ...(warnAt !== undefined ? { warnAt } : {}),
        ...(Number.isInteger(s.warnSeconds) ? { warnSeconds: s.warnSeconds as number } : {}),
        ...(typeof s.label === "string" ? { label: s.label } : {}),
        ...(cond ? { if: cond } : {}),
        ...(s.holdOnAlert === true ? { holdOnAlert: true } : {}),
      });
    });
  for (const st of steps) {
    const ref = st.if?.fired ?? st.if?.notFired;
    if (ref !== undefined && (ref === st.id || !steps.some((o) => o.id === ref))) err(`steps.${st.id}.if`, `names no other step "${ref}"`);
  }
  for (const st of steps)
    for (const c of [st, ...st.then])
      if (c.do === "swap_routes" && c.set !== undefined && !(c.set in routeSets)) err(`steps.${st.id}.set`, `route set "${c.set}" is not in routeSets`);
  if (errors.length > 0 || start === undefined) return { ok: false, errors };
  return { ok: true, clock: { start, ticksPerMinute: tpm, hud, routeSets, steps } };
}
