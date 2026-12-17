import type { EventDecl } from "@llmstealth/core";
import { bool, ent, oneOf, opt, str, tick, xy } from "./fields.js";

const body = { actor: ent(), body: ent(), ...xy, container: ent("body_hidden only, else 0"), tick };
const victim = { ...xy, role: str('the target\'s role kind, "" when none') };
const down = { actor: ent(), target: ent(), source: oneOf(["subdue", "kill", "shot"]), ...victim, tick };

export const COMBAT_EVENTS: EventDecl[] = [
  { name: "takedown", version: 1, category: "combat", description: "A takedown finished.", payload: { actor: ent(), target: ent(), kind: oneOf(["subdue", "kill"]), ...victim, reflex: opt(bool("landed in the guard's reaction beat: costs the ghost star and half an alarm step")), tick } },
  { name: "shot", version: 1, category: "combat", description: "A shot was fired.", payload: { actor: ent(), target: ent("0 on a miss"), hit: bool(), lethal: bool(), weapon: str(), tick } },
  { name: "kill", version: 1, category: "combat", description: "A character was killed (by anyone).", payload: down },
  { name: "knocked_out", version: 1, category: "combat", description: "A character was knocked out (by anyone).", payload: down },
  { name: "woke", version: 1, category: "combat", description: "A knocked-out character woke up.", payload: { target: ent(), tick } },
  { name: "body_dragged", version: 1, category: "combat", description: "A body was picked up to drag.", payload: body },
  { name: "body_dropped", version: 1, category: "combat", description: "A dragged body was dropped.", payload: body },
  { name: "body_hidden", version: 1, category: "combat", description: "A body was stowed in a container.", payload: body },
];
