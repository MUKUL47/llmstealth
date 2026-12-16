import type { EventDecl, EventField } from "@llmstealth/core";
import { DISTRACTION_EVENTS as EV } from "./state.js";

const int = (doc?: string): EventField => (doc ? { type: "int", doc } : { type: "int" });
const ent = (doc?: string): EventField => (doc ? { type: "entity", doc } : { type: "entity" });
const str = (doc?: string): EventField => (doc ? { type: "string", doc } : { type: "string" });
const bool = (): EventField => ({ type: "bool" });
const tick = int();
const device = { device: ent(), kind: str("device kind"), actor: ent("0 = the world (timer, power)"), tick };

// The events only this plugin emits; `stimulus` and `noise` are declared in core and senses. The integrator adds
// these to the plugins catalog (EVENT_DECLS).
export const DISTRACTION_EVENT_DECLS: readonly EventDecl[] = [
  {
    name: EV.thrown,
    version: 1,
    category: "action",
    description: "A throwable left the hand; x, y is where it will land (already cut short by walls).",
    payload: { actor: ent(), item: str(), projectile: ent(), x0: int("units"), y0: int("units"), x: int("units"), y: int("units"), floor: int(), flightTicks: int(), blocked: bool(), tick },
  },
  {
    name: EV.landed,
    version: 1,
    category: "rule",
    description: "A thrown item came down; entity is the pickup it became, its shards mark, or 0.",
    payload: { actor: ent(), item: str(), entity: ent(), x: int("units"), y: int("units"), floor: int(), broke: bool(), tick },
  },
  { name: EV.deviceArmed, version: 1, category: "rule", description: "A device was set to go off after its delay.", payload: device },
  { name: EV.deviceStarted, version: 1, category: "rule", description: "A device turned on and starts pulsing stimuli.", payload: device },
  {
    name: EV.deviceStopped,
    version: 1,
    category: "rule",
    description: "A device stopped: reset by someone, its duration ran out, or its circuit lost power.",
    payload: { ...device, why: { type: "enum", values: ["reset", "duration", "power"] } },
  },
  {
    name: EV.deviceRefused,
    version: 1,
    category: "rule",
    description: "A device could not be triggered.",
    payload: { ...device, reason: { type: "enum", values: ["no_power", "busy", "cooldown", "unknown_kind"] } },
  },
  { name: EV.pocketed, version: 1, category: "npc", description: "An NPC picked up a landed throwable.", payload: { npc: ent(), entity: ent(), item: str(), tick } },
];
