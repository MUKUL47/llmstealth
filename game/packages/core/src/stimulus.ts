import type { EntityId } from "./world.js";
import type { EventDecl } from "./events.js";

export const STIMULUS_EVENT = "stimulus";

export const SIGHT_CUES = ["none", "object", "light", "motion"] as const;
export type SightCue = (typeof SIGHT_CUES)[number];

export const STIMULUS_CATEGORIES = ["ambient", "distraction", "tamper", "hostile"] as const;
export type StimulusCategory = (typeof STIMULUS_CATEGORIES)[number];

// One shape for everything that should pull an NPC's attention: a thrown coin landing, a printer jamming, a phone
// ringing, a light going out. Producers only describe the stimulus; who reacts, how they approach, barks and abuse
// strike weight live in the per-kind StimulusDef table (team/design/ai-spike/PROPOSAL.md section 6), never in the
// payload, so a new distraction is a new table row and needs no change on the listening side.
export interface StimulusEvent {
  // A StimulusDef id ("coin_land", "printer_jam", "phone_ring", "lights_off", ...); treat a rename like an event rename.
  kind: string;
  // Units, like every other position on the bus.
  x: number;
  y: number;
  floor: number;
  // Units; 0 is silent (a sight-only cue such as a light going out).
  soundRadius: number;
  // Sight range and the needs-light rule are per kind, in the table.
  sightCue: SightCue;
  // 0..20, one scale for every producer; per NPC the higher wins, equal priority the newest.
  priority: number;
  category: StimulusCategory;
  // The device or thrown item, 0 when there is none.
  source: EntityId;
  // Who caused it, 0 for the world itself (a timer, a power cut); lets listeners ignore NPC-made stimuli.
  actor?: EntityId;
  // Verb an investigating NPC uses on `source` to put things back (StimulusDef reset.action: "pickup", "relight", "switch_off", "answer", "close", "fix").
  resetAction?: string;
  // How many times this kind fired at this source before (0 = first); repeats weigh double toward guard doubt.
  repeat?: number;
}

export const STIMULUS_DECL: EventDecl = {
  name: STIMULUS_EVENT,
  version: 1,
  category: "stimulus",
  description: "Something NPCs may notice by sound or sight and go to investigate; the shared shape for every distraction.",
  payload: {
    kind: { type: "string", doc: "StimulusDef id: coin_land, printer_jam, phone_ring, lights_off, ..." },
    x: { type: "int", doc: "units" },
    y: { type: "int", doc: "units" },
    floor: { type: "int" },
    soundRadius: { type: "int", doc: "units, 0 = silent" },
    sightCue: { type: "enum", values: SIGHT_CUES },
    priority: { type: "int", doc: "0..20, higher wins, equal = newest" },
    category: { type: "enum", values: STIMULUS_CATEGORIES },
    source: { type: "entity", doc: "device or thrown item, 0 = none" },
    actor: { type: "entity", optional: true, doc: "who caused it, 0 = the world" },
    resetAction: { type: "string", optional: true, doc: "verb to put it back" },
    repeat: { type: "int", optional: true, doc: "earlier firings of this kind at this source" },
  },
};
