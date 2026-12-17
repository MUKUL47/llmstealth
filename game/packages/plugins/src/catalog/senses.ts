import type { EventDecl, PluginEvents } from "@llmstealth/core";
import { bool, ent, int, oneOf, opt, str, tick, xy } from "./fields.js";

const seen = { observer: ent(), target: ent() };

export const SENSES_EVENTS: EventDecl[] = [
  { name: "sight", version: 1, category: "sense", description: "First tick an observer's meter fills after being empty.", payload: { ...seen, tick } },
  { name: "notice", version: 1, category: "sense", description: "Meter crossed into the suspicious stage; x, y is the target.", payload: { ...seen, ...xy, tick } },
  { name: "spot", version: 1, category: "sense", description: "Meter full on a spot-kind observer, target not disguised.", payload: { ...seen, ...xy, tick } },
  { name: "lost_sight", version: 1, category: "sense", description: "A seen target left sight; lastX, lastY is the last seen point.", payload: { ...seen, lastX: int("units"), lastY: int("units"), tick } },
  { name: "lost_track", version: 1, category: "sense", description: "A latched meter went loseTrackTicks without sight; the observer searches x, y.", payload: { ...seen, ...xy, tick } },
  {
    name: "hide_seen",
    version: 1,
    category: "sense",
    description: "The target hid right after this observer had it in sight; container is 0 when unknown.",
    payload: { ...seen, container: ent(), ...xy, meter: int("meter when it hid"), tick },
  },
  {
    name: "stage",
    version: 1,
    category: "sense",
    description: "An observer's meter moved into another detection stage, up or down (audio's alerting stinger).",
    payload: { ...seen, from: oneOf(["unaware", "curious", "suspicious", "alerting", "spotted"]), to: oneOf(["unaware", "curious", "suspicious", "alerting", "spotted"]), tick },
  },
  { name: "suspect", version: 1, category: "sense", description: "Where this observer thinks the target is after losing track (the HUD's last-known ghost).", payload: { ...seen, ...xy, tick } },
  { name: "suspect_clear", version: 1, category: "sense", description: "The observer saw the target again or its meter emptied: drop its last-known ghost.", payload: { ...seen, tick } },
  { name: "witness", version: 1, category: "sense", description: "Meter full on a civilian observer.", payload: { ...seen, ...xy, tick } },
  { name: "disguise_blown", version: 1, category: "sense", description: "Meter full while the target wore a valid disguise.", payload: { ...seen, ...xy, tick } },
  {
    name: "heard",
    version: 1,
    category: "sense",
    description: "An observer heard a noise at x, y (the source, not where the player is now).",
    payload: { observer: ent(), ...xy, level: int("1..100 after distance and damping"), source: str(), actor: ent(), investigate: bool("go and look at once"), tick },
  },
  {
    name: "noise",
    version: 1,
    category: "stimulus",
    description: "A sound at a point. Any package may emit it; level and radius, when given, win over hearing.sources[source].",
    payload: { ...xy, source: str("footstep gait, subdue, kill, weapon id, ..."), level: opt(int()), radius: opt(int("units")), actor: opt(ent()), floor: opt(int("defaults to the actor's floor")), tick: opt(tick), audience: opt(oneOf(["player"], "only the player hears it; guards ignore it")) },
  },
];

export const SENSES_PLUGINS: Record<string, PluginEvents> = {
  "senses.vision": { emits: ["sight", "notice", "spot", "lost_sight", "lost_track", "hide_seen", "witness", "disguise_blown", "stage", "suspect", "suspect_clear"] },
  "senses.hearing": { emits: ["heard", "noise"], listens: ["noise", "door_opened", "door_closed"] },
};
