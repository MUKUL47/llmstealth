import type { EventDecl, PluginEvents } from "@llmstealth/core";
import { ent, str, tick } from "./fields.js";

export const ACTIONS_EVENTS: EventDecl[] = [
  {
    name: "interact",
    version: 1,
    category: "action",
    description: "A use finished on a target (door, switch, pickup, note); world rules apply it the next tick.",
    payload: { actor: ent(), target: ent(), verb: str(), tick },
  },
  {
    name: "action_refused",
    version: 1,
    category: "action",
    description: "An action command was refused before it started (reason is a short code).",
    payload: { actor: ent(), action: str(), reason: str(), tick },
  },
];

export const ACTIONS_PLUGINS: Record<string, PluginEvents> = {
  "base.actions": { emits: ["interact", "action_refused"] },
};
