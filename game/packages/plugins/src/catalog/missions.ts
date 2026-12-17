import type { EventDecl } from "@llmstealth/core";
import { bool, oneOf, str, strs, tick } from "./fields.js";

export const MISSIONS_EVENTS: EventDecl[] = [
  { name: "mission_started", version: 1, category: "mission", description: "Briefing over, the run clock starts.", payload: { mission: str(), tick } },
  { name: "objective_done", version: 1, category: "mission", description: "An objective completed.", payload: { id: str(), type: str(), optional: bool(), tick } },
  { name: "mission_won", version: 1, category: "mission", description: "Every required objective done.", payload: { mission: str(), tick, starIds: strs() } },
  { name: "objective_blocked", version: 1, category: "mission", description: "An exit was used before the objectives it requires; the HUD says what is missing.", payload: { id: str(), missing: strs("objective ids still to do"), tick } },
  { name: "mission_failed", version: 1, category: "mission", description: "The run failed.", payload: { mission: str(), reason: oneOf(["caught"]), tick } },
];
