import type { EntityId, GameEvent } from "@llmstealth/core";
import type { DirectorWorld, Point, TriggerHit, TriggerKind } from "./types.js";

export interface TriggerDef {
  kind: TriggerKind;
  event: string;
  // Lower goes first when triggers queue up behind the brakes.
  priority: number;
  // Payload field naming the thing the call is about; one call per value.
  causeField: string;
  // A cause that can happen again (the power cut twice) gets the tick in its id, so the second cut is a new cause.
  repeats: boolean;
  finderField?: string;
  // Where it happened: the payload's x, y, or the position of the ref or the finder entity. "finder" exists because
  // some payloads carry the intruder's position (a suspicious look), which the director must never read.
  at: "payload" | "ref" | "finder";
  words: string;
}

// guard_missing, door_noticed and disguise_suspected have no producer yet; see the README integrator list.
export const DEFAULT_TRIGGERS: readonly TriggerDef[] = [
  { kind: "body_found", event: "body_found", priority: 0, causeField: "body", repeats: false, finderField: "npc", at: "payload", words: "found a body" },
  { kind: "disguise_suspected", event: "disguise_suspected", priority: 1, causeField: "observer", repeats: false, finderField: "observer", at: "finder", words: "grew suspicious of a colleague in uniform" },
  { kind: "power_out", event: "power_cut", priority: 2, causeField: "box", repeats: true, at: "ref", words: "the power was cut" },
  { kind: "guard_missing", event: "guard_missing", priority: 3, causeField: "missing", repeats: false, finderField: "npc", at: "payload", words: "reports a partner missing" },
  { kind: "door_left_open", event: "door_noticed", priority: 4, causeField: "door", repeats: true, finderField: "npc", at: "ref", words: "found a door left open" },
];

const num = (p: Record<string, unknown>, f: string | undefined): number => (f && typeof p[f] === "number" ? (p[f] as number) : 0);

export function matchTrigger(defs: readonly TriggerDef[], ev: GameEvent, view: DirectorWorld): TriggerHit | undefined {
  const def = defs.find((d) => d.event === ev.type);
  if (!def) return undefined;
  const p = (ev.payload ?? {}) as Record<string, unknown>;
  const ref = num(p, def.causeField);
  const finder = num(p, def.finderField);
  let at: Point | undefined;
  if (def.at === "payload" && typeof p.x === "number" && typeof p.y === "number") at = { x: p.x, y: p.y };
  else if (def.at === "ref") at = view.positionOf(ref);
  else if (def.at === "finder") at = view.positionOf(finder);
  if (!at) return undefined;
  const room = view.roomAt(at);
  const who = finder ? (view.guards().find((g) => g.id === finder)?.name ?? `#${finder}`) : "someone";
  return {
    kind: def.kind,
    cause: `${def.kind}:${ref}${def.repeats ? `@${ev.tick}` : ""}`,
    tick: ev.tick,
    at,
    room,
    finder: finder as EntityId,
    ref: ref as EntityId,
    text: def.finderField ? `${who} ${def.words} in the ${room}` : `${def.words} in the ${room}`,
  };
}

export const priorityOf = (defs: readonly TriggerDef[], k: TriggerKind): number => defs.find((d) => d.kind === k)?.priority ?? 99;
