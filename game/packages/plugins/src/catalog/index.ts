import { STIMULUS_DECL, type EventDecl, type PluginEvents } from "@llmstealth/core";
import { DISTRACTION_EVENT_DECLS } from "@llmstealth/distractions";
import { DIRECTOR_EVENT_DECLS, PROPOSED_TRIGGER_DECLS } from "@llmstealth/director";
import { ACTIONS_EVENTS, ACTIONS_PLUGINS } from "./actions.js";
import { COMBAT_EVENTS } from "./combat.js";
import { HOST_EVENTS, HOST_PRODUCERS } from "./host.js";
import { MISSIONS_EVENTS } from "./missions.js";
import { NPC_EVENTS, NPC_PLUGINS } from "./npc.js";
import { SENSES_EVENTS, SENSES_PLUGINS } from "./senses.js";
import { WORLD_RULES_EVENTS } from "./world-rules.js";

// Declarations for packages whose owners have not moved them into their own manifests yet. When an owner does, the
// overlay entry here is deleted; pluginEvents() unions manifest and overlay so both work meanwhile.
// Director triggers npc.guards emits now (critic round 2: radio check-ins and door memory).
const NPC_PRODUCED = new Set(["guard_missing", "door_noticed"]);

export const EVENT_DECLS: readonly EventDecl[] = [
  STIMULUS_DECL,
  ...ACTIONS_EVENTS,
  ...WORLD_RULES_EVENTS,
  ...SENSES_EVENTS,
  ...NPC_EVENTS,
  ...COMBAT_EVENTS,
  ...MISSIONS_EVENTS,
  ...HOST_EVENTS,
  ...DISTRACTION_EVENT_DECLS,
  ...DIRECTOR_EVENT_DECLS,
  // Director triggers whose producers (npc, senses) do not emit them yet; listed so the director's listens resolve.
  ...PROPOSED_TRIGGER_DECLS.map((d) => (NPC_PRODUCED.has(d.name) ? d : { ...d, description: `Planned: ${d.description} No producer yet.` })),
];

export const PLUGIN_EVENT_OVERLAY: Readonly<Record<string, PluginEvents>> = {
  ...ACTIONS_PLUGINS,
  ...SENSES_PLUGINS,
  ...NPC_PLUGINS,
};

export { HOST_PRODUCERS };
