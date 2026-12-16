import type { EventDecl } from "@llmstealth/core";
import { bool, ent, ents, oneOf, str, int, tick } from "./fields.js";

const door = { door: ent(), actor: ent("0 = the world (lockdown)"), tick };
const LEVELS = ["calm", "alert", "lockdown"] as const;

export const WORLD_RULES_EVENTS: EventDecl[] = [
  { name: "door_opened", version: 1, category: "rule", description: "A door opened.", payload: door },
  { name: "door_closed", version: 1, category: "rule", description: "A door closed.", payload: door },
  { name: "door_locked", version: 1, category: "rule", description: "Open or unlock tried on a locked door without its key, or a door was locked.", payload: { ...door, key: str() } },
  { name: "door_unlocked", version: 1, category: "rule", description: "A door was unlocked with its key.", payload: door },
  { name: "door_refused", version: 1, category: "rule", description: "Close refused because a character stands in the door.", payload: { ...door, blocker: ent("lowest id in the way") } },
  { name: "item_picked", version: 1, category: "rule", description: "A pickup was taken into an inventory.", payload: { actor: ent(), pickup: ent(), item: str(), kind: str(), tick } },
  { name: "lights_switched", version: 1, category: "rule", description: "A switch toggled a light group.", payload: { group: str(), on: bool(), switch: ent(), actor: ent(), tick } },
  { name: "hid", version: 1, category: "rule", description: "An actor got into a hiding container.", payload: { actor: ent(), container: ent(), tick } },
  { name: "unhid", version: 1, category: "rule", description: "An actor left a hiding container.", payload: { actor: ent(), container: ent(), tick } },
  { name: "exit_reached", version: 1, category: "rule", description: "An actor used an exit with the required item.", payload: { actor: ent(), exit: ent(), item: str('"" = none needed'), tick } },
  { name: "exit_denied", version: 1, category: "rule", description: "An actor used an exit without the required item.", payload: { actor: ent(), exit: ent(), item: str(), tick } },
  { name: "power_cut", version: 1, category: "rule", description: "A fuse box cut a circuit.", payload: { circuit: str(), box: ent(), actor: ent(), tick } },
  { name: "power_restored", version: 1, category: "rule", description: "A fuse box restored a circuit.", payload: { circuit: str(), box: ent(), actor: ent(), tick } },
  { name: "no_power", version: 1, category: "rule", description: "Interact on a device whose circuit is cut; nothing else happens.", payload: { actor: ent(), target: ent(), circuit: str(), tick } },
  {
    name: "alarm_level",
    version: 1,
    category: "rule",
    description: "Every change of the facility alarm level; scoring, music and drones follow this one.",
    payload: { level: oneOf(LEVELS), prev: oneOf(LEVELS), cause: str("panel, spots, npc, timer"), actor: ent("0 for spots and timers"), tick },
  },
  { name: "lockdown_started", version: 1, category: "rule", description: "Lockdown began; tagged doors lock and close.", payload: { doors: ents("ascending ids"), tick } },
  { name: "lockdown_ended", version: 1, category: "rule", description: "Lockdown timed out; doors locked by it unlock.", payload: { doors: ents(), tick } },
  { name: "floor_changed", version: 1, category: "rule", description: "An actor took stairs or a lift to another floor.", payload: { actor: ent(), portal: ent(), from: int(), to: int(), tick } },
  { name: "portal_locked", version: 1, category: "rule", description: "A portal refused: neither key nor code.", payload: { actor: ent(), portal: ent(), key: str(), code: str(), tick } },
  { name: "code_learned", version: 1, category: "rule", description: "An actor read or picked up a note with a door code.", payload: { actor: ent(), source: ent(), code: str(), tick } },
  // Planned (C08 follow-up): missions completes interact objectives on it; levels want a `readable` component.
  { name: "read", version: 1, category: "rule", description: "Planned: an actor read a note or terminal. No producer yet.", payload: { actor: ent(), target: ent(), tick } },
  // Planned: missions' reach objectives. Owner not decided (world-rules or a zones plugin).
  { name: "zone_entered", version: 1, category: "rule", description: "Planned: an actor entered a named zone. No producer yet.", payload: { actor: ent(), zone: str(), tick } },
];
