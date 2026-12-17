import type { EventDecl } from "@llmstealth/core";
import { ent, int } from "./fields.js";

// Emitted by systems a host adds without a plugin; the docs list the host as producer.
export const HOST_EVENTS: EventDecl[] = [
  { name: "counter_hit", version: 1, category: "debug", description: "Determinism fixture: the headless counter rolled a multiple of 100.", payload: { id: ent(), last: int() } },
];

const CLOCK = ["host: level clock (headless wireLevel)"];
export const HOST_PRODUCERS: Record<string, string[]> = { counter_hit: ["host: headless simulate"], clock_step: CLOCK, clock_warn: CLOCK, clock_held: CLOCK };
