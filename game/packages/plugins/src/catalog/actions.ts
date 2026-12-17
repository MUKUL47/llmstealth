import type { EventDecl, PluginEvents } from "@llmstealth/core";
import { ent, int, oneOf, str, tick } from "./fields.js";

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
  {
    name: "peek",
    version: 1,
    category: "action",
    description: "A peek at a closed door started; it lasts ticks unless the actor moves or acts first.",
    payload: { actor: ent(), door: ent(), side: oneOf(["north", "south", "east", "west"], "the actor's side; the view is the other"), ticks: int(), tick },
  },
];

export const ACTIONS_PLUGINS: Record<string, PluginEvents> = {
  "base.actions": { emits: ["interact", "action_refused", "peek", "noise"] },
};
