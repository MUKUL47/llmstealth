import type { EventDecl } from "@llmstealth/core";
import { OPTION_KINDS, TRIGGER_KINDS } from "./types.js";
import { DEFAULT_TRIGGERS } from "./triggers.js";

const tick = { type: "int", doc: "sim tick" } as const;

export const DIRECTOR_EVENTS = { decision: "director_decision", skipped: "director_skipped" } as const;

export const DIRECTOR_EVENT_DECLS: readonly EventDecl[] = [
  {
    name: DIRECTOR_EVENTS.decision,
    version: 1,
    category: "npc",
    description: "The director gave an order (from its backend, or the fallback). Only ever applied from a director.decide command or a timeout.",
    payload: {
      request: { type: "string", doc: "request id, r1, r2, ..." },
      trigger: { type: "enum", values: TRIGGER_KINDS },
      cause: { type: "string" },
      kind: { type: "enum", values: [...OPTION_KINDS, "none"], doc: "none: nothing valid, base rules only" },
      backend: { type: "string", doc: "backend name, or fallback" },
      guards: { type: "entities" },
      radio: { type: "string" },
      reason: { type: "string" },
      rejected: { type: "strings", doc: "validator rejections and backend errors before this order" },
      tick,
    },
  },
  {
    name: DIRECTOR_EVENTS.skipped,
    version: 1,
    category: "npc",
    description: "A trigger got no call: duplicate cause, queue full, stale, resolved, or the mission is over.",
    payload: { trigger: { type: "enum", values: TRIGGER_KINDS }, cause: { type: "string" }, why: { type: "string" }, tick },
  },
];

// Trigger events other packages must declare and emit; proposed declarations for the integrator to place in the
// catalog next to their owners' events (npc, senses), as "planned" until a producer exists.
export const PROPOSED_TRIGGER_DECLS: readonly EventDecl[] = [
  { name: "guard_missing", version: 1, category: "npc", description: "A guard noticed a partner missing past the expected time; x, y is the partner's last route point.", payload: { npc: { type: "entity" }, missing: { type: "entity" }, x: { type: "int" }, y: { type: "int" }, tick } },
  { name: "door_noticed", version: 1, category: "npc", description: "A guard on its route noticed a door left open that should be closed.", payload: { npc: { type: "entity" }, door: { type: "entity" }, tick } },
  { name: "disguise_suspected", version: 1, category: "sense", description: "An observer's meter crossed suspicious on a disguised target (before disguise_blown).", payload: { observer: { type: "entity" }, target: { type: "entity" }, tick } },
];

export const DIRECTOR_LISTENS: readonly string[] = DEFAULT_TRIGGERS.map((t) => t.event);
export const DIRECTOR_EMITS: readonly string[] = [DIRECTOR_EVENTS.decision, DIRECTOR_EVENTS.skipped];
