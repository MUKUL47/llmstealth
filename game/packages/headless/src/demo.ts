import type { Plugin } from "@llmstealth/core";
import { missionControllerOf, profileFromJson, type HostData } from "@llmstealth/plugins";
import type { MissionsController, ScoringConfig } from "@llmstealth/missions";
import type { DetectionConfig, Difficulty } from "@llmstealth/senses";
import type { NpcStimulusDef, RoutineJitterSpec } from "@llmstealth/npc";
import { startPlay, type PlaySession } from "./play.js";
// The web app imports only the demo subpath, so rewind rides along with it.
export * from "./rewind.js";

// The small playable demo: harbour-4 on the play profile with the prologue mission. Browser-safe: callers hand in
// the parsed design files (Node reads them from disk, the web app imports them raw).
export const DEMO_PROFILE = "play";
export const DEMO_POCKET: readonly string[] = ["coin"];
// The printer is the demo's device lure. content-base cannot carry `device` (it would need distractions installed in
// every profile), so the play session adds it.
export const DEMO_ASSET_EXTRAS = {
  "printer.basic": { device: { kind: "printer" }, interactable: { actions: ["jam"], range: 320 } },
} as const;
// Interact hold ticks from the distractions slice; other verbs keep the actions default.
export const DEMO_VERB_TICKS: Readonly<Record<string, number>> = { jam: 20, ring: 10, tune: 10, set: 30, switch_on: 6, brew: 10, fix: 40, answer: 10, switch_off: 6 };

export interface DemoData {
  pluginsJson: string;
  detection: DetectionConfig;
  // distractions.json; only engine.stimuli is read.
  distractions: { engine: { stimuli: Record<string, NpcStimulusDef> } };
  scoring: ScoringConfig;
  mission: unknown;
  difficulty?: Difficulty;
  parTimeSeconds?: number | null;
  npcRoutine?: RoutineJitterSpec;
}

export interface Demo {
  session: PlaySession;
  plugins: Plugin[];
  mission: MissionsController;
}

export type DemoStart = { ok: true; demo: Demo } | { ok: false; errors: string[] };

// Host data for the play profile: mission options without the per-world binding, which startPlay adds.
export function demoHostData(data: DemoData): HostData {
  return {
    detection: data.detection,
    actions: { interact: { ticks: DEMO_VERB_TICKS } },
    ...(data.npcRoutine ? { npcRoutine: data.npcRoutine } : {}),
    mission: {
      raw: data.mission,
      options: {
        scoring: data.scoring,
        spotMergeTicks: (data.detection as unknown as { spotMergeTicks?: number }).spotMergeTicks ?? 100,
        difficulty: data.difficulty ?? "normal",
        ...(data.parTimeSeconds != null ? { parTimeSeconds: data.parTimeSeconds } : {}),
      },
    },
  };
}

// A fresh world, plugins and mission run every call, so a restart after being caught is just another call.
export function startDemo(data: DemoData, rawMap: unknown, seed = 1): DemoStart {
  let profile;
  try {
    profile = profileFromJson(data.pluginsJson, DEMO_PROFILE, demoHostData(data));
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : String(e)] };
  }
  if (!profile.ok) return profile;
  const r = startPlay(profile.plugins, rawMap, {
    seed,
    detection: data.detection,
    difficulty: data.difficulty ?? "normal",
    pocket: DEMO_POCKET,
    assetExtras: DEMO_ASSET_EXTRAS,
    stimuli: data.distractions.engine.stimuli,
  });
  if (!r.ok) return r;
  const mission = missionControllerOf(profile.plugins);
  if (!mission) return { ok: false, errors: [`profile "${DEMO_PROFILE}" has no missions.basic`] };
  return { ok: true, demo: { session: r.session, plugins: profile.plugins, mission } };
}
