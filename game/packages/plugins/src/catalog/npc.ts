import type { EventDecl, PluginEvents } from "@llmstealth/core";
import { ent, ents, oneOf, opt, str, tick, xy } from "./fields.js";

export const NPC_EVENTS: EventDecl[] = [
  { name: "state", version: 1, category: "npc", description: "An NPC changed behaviour state (guard, civilian or drone states).", payload: { npc: ent(), from: str(), to: str(), tick } },
  { name: "caught", version: 1, category: "npc", description: "A guard caught its target; ends the run for the player.", payload: { npc: ent(), target: ent(), tick } },
  { name: "door_request", version: 1, category: "npc", description: "An NPC asks to pass a closed door; world rules open it if allowed.", payload: { npc: ent(), door: ent(), tick } },
  { name: "npc_use", version: 1, category: "npc", description: "An NPC uses a target as if interacting (relight a switch, close a door).", payload: { npc: ent(), target: ent(), verb: str(), tick } },
  { name: "body_found", version: 1, category: "npc", description: "A guard found a body.", payload: { npc: ent(), body: ent(), ...xy, tick } },
  { name: "radio_call", version: 1, category: "npc", description: "A guard radios others to a point.", payload: { npc: ent(), ...xy, to: ents(), tick } },
  { name: "report", version: 1, category: "npc", description: "A civilian reports to a guard, who investigates x, y.", payload: { npc: ent(), to: ent(), ...xy, tick } },
  { name: "radio_check", version: 1, category: "npc", description: "Control called a guard in the roll call: he answered (radio blip at his position), or with missed he is down (unanswered radio at the body).", payload: { npc: ent(), ...xy, missed: opt({ type: "bool", doc: "the guard is down: his radio calls unanswered at the body" }), tick } },
  { name: "camera_call", version: 1, category: "npc", description: "A camera spot sent to its operator.", payload: { camera: ent(), operator: ent(), ...xy, tick } },
  {
    name: "alarm_raised",
    version: 1,
    category: "npc",
    description: "An NPC raised the alarm; an input to the facility alarm level.",
    payload: { npc: ent(), camera: ent("0 when not from a camera"), ...xy, tick, lockdown: opt({ type: "bool", doc: "captain or operator straight to lockdown" }) },
  },
  { name: "noticed", version: 1, category: "npc", description: "A guard, captain or camera noticed the player (one per observer per 100 ticks); count is the run total.", payload: { npc: ent(), target: ent(), count: { type: "int", doc: "notices so far, this one included" }, tick } },
  { name: "alarm_nudge", version: 1, category: "npc", description: "Half an alarm step: every second notice, or a take-down in a guard's reaction beat.", payload: { cause: oneOf(["notices", "reflex"]), actor: ent(), tick } },
  { name: "exit_post", version: 1, category: "npc", description: "A guard was sent to hold the exit nearest the player (x, y is his post).", payload: { npc: ent(), ...xy, tick } },
  // Planned: camera hacking. npc.watch reads `camera` or `cameras`; no producer yet.
  { name: "feed_looped", version: 1, category: "rule", description: "Planned: camera feeds looped. No producer yet.", payload: { camera: opt(ent()), cameras: opt(ents()), actor: opt(ent()) } },
  { name: "feed_restored", version: 1, category: "rule", description: "Planned: looped camera feeds restored. No producer yet.", payload: { camera: opt(ent()), cameras: opt(ents()), actor: opt(ent()) } },
];

export const NPC_PLUGINS: Record<string, PluginEvents> = {
  "npc.guards": {
    emits: ["state", "caught", "door_request", "npc_use", "body_found", "radio_call", "report", "camera_call", "alarm_raised", "noise", "guard_missing", "door_noticed", "radio_check", "noticed", "alarm_nudge", "exit_post"],
    listens: [
      "sight", "notice", "spot", "lost_sight", "lost_track", "hide_seen", "witness", "takedown",
      "door_opened", "door_closed", "lights_switched", "power_cut", "power_restored", "noise", "report",
      "feed_looped", "feed_restored", "alarm_level", "lockdown_started", "alarm_raised", "stimulus", "heard", "item_picked",
    ],
  },
};
