import { STIMULUS_EVENT, truncDiv, type ComponentType, type EntityId, type GameEvent, type StimulusEvent, type TickContext, type World } from "@llmstealth/core";
import type { DistractionsConfig, StimulusDef } from "./config.js";
import { DISTRACTION_EVENTS as EV, TrickLog, type NoiseEvent } from "./state.js";

const logCache = new WeakMap<World, { e: EntityId; log: TrickLog }>();

// The singleton is created on first use; the cache covers the rest of the phase, when the deferred add is not visible.
export function trickLogOf(w: World): TrickLog {
  const hit = logCache.get(w);
  if (hit && w.isAlive(hit.e)) return w.get(hit.e, TrickLog) ?? hit.log;
  const found = w.query(TrickLog as ComponentType<unknown>)[0];
  if (found !== undefined) {
    const log = w.get(found, TrickLog)!;
    logCache.set(w, { e: found, log });
    return log;
  }
  const e = w.create();
  const log = w.add(e, TrickLog);
  logCache.set(w, { e, log });
  return log;
}

// Records one trick and returns how many earlier ones of the same key fell inside the window (0 for a fresh trick).
export function countTrick(w: World, key: string, tick: number, windowTicks: number): number {
  const log = trickLogOf(w);
  let i = 0;
  while (i < log.keys.length && log.keys[i]! < key) i++;
  if (log.keys[i] !== key) {
    log.keys.splice(i, 0, key);
    log.last.splice(i, 0, tick);
    log.count.splice(i, 0, 0);
    return 0;
  }
  const repeat = tick - log.last[i]! <= windowTicks ? log.count[i]! + 1 : 0;
  log.last[i] = tick;
  log.count[i] = repeat;
  return repeat;
}

export function lowered(priority: number, repeat: number, c: DistractionsConfig["abuse"]): number {
  const keep = Math.max(c.floor, 1000 - c.dropPerRepeat * repeat);
  return truncDiv(priority * keep, 1000);
}

export interface Emission {
  def: StimulusDef;
  x: number;
  y: number;
  floor: number;
  source: EntityId;
  actor: EntityId;
  repeat: number;
  priority: number;
}

// A noise for hearing (when the kind makes a sound) and the core stimulus for NPC reactions, from the same point.
export function emitStimulus(ctx: Pick<TickContext, "bus" | "tick">, s: Emission, parent?: GameEvent): void {
  const d = s.def;
  if (d.soundRadius > 0) {
    ctx.bus.emit<NoiseEvent>(EV.noise, { x: s.x, y: s.y, level: d.loudness, radius: d.soundRadius, source: d.id, actor: s.actor, floor: s.floor, tick: ctx.tick }, parent);
  }
  const ev: StimulusEvent = {
    kind: d.id,
    x: s.x,
    y: s.y,
    floor: s.floor,
    soundRadius: d.soundRadius,
    sightCue: d.sightCue,
    priority: s.priority,
    category: d.category,
    source: s.source,
    actor: s.actor,
    repeat: s.repeat,
  };
  if (d.reset.action !== "none") ev.resetAction = d.reset.action;
  ctx.bus.emit<StimulusEvent>(STIMULUS_EVENT, ev, parent);
}
