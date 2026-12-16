import { STIMULUS_DECL, type EventDecl, type PluginEvents } from "@llmstealth/core";
import { ACTIONS_EVENTS, ACTIONS_PLUGINS } from "./actions.js";
import { COMBAT_EVENTS } from "./combat.js";
import { HOST_EVENTS, HOST_PRODUCERS } from "./host.js";
import { MISSIONS_EVENTS } from "./missions.js";
import { NPC_EVENTS, NPC_PLUGINS } from "./npc.js";
import { SENSES_EVENTS, SENSES_PLUGINS } from "./senses.js";
import { WORLD_RULES_EVENTS } from "./world-rules.js";

// Declarations for packages whose owners have not moved them into their own manifests yet. When an owner does, the
// overlay entry here is deleted; pluginEvents() unions manifest and overlay so both work meanwhile.
export const EVENT_DECLS: readonly EventDecl[] = [
  STIMULUS_DECL,
  ...ACTIONS_EVENTS,
  ...WORLD_RULES_EVENTS,
  ...SENSES_EVENTS,
  ...NPC_EVENTS,
  ...COMBAT_EVENTS,
  ...MISSIONS_EVENTS,
  ...HOST_EVENTS,
];

export const PLUGIN_EVENT_OVERLAY: Readonly<Record<string, PluginEvents>> = {
  ...ACTIONS_PLUGINS,
  ...SENSES_PLUGINS,
  ...NPC_PLUGINS,
};

export { HOST_PRODUCERS };
