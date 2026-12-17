import type { EventBus, Plugin, PluginManifest } from "@llmstealth/core";
import { MISSION_EVENTS, MISSION_LISTENS, MissionRun, type MissionOptions, type MissionResult } from "./run.js";
import { parseMission } from "./definition.js";

export const MISSIONS_PLUGIN_ID = "missions.basic";
export const MISSIONS_SYSTEM_ID = "missions.tracker";

export const MISSIONS_MANIFEST: PluginManifest = {
  id: MISSIONS_PLUGIN_ID,
  version: "0.1.0",
  kind: "gameplay",
  provides: { systems: [MISSIONS_SYSTEM_ID] },
  emits: Object.values(MISSION_EVENTS),
  listens: Object.values(MISSION_LISTENS),
};

export interface MissionsController {
  readonly run: MissionRun;
  result(): MissionResult;
  restart(): void;
}

// Throws on an invalid mission: a bad mission file is a content error the host should show before play starts.
export function createMissionsPlugin(rawMission: unknown, opts: MissionOptions): { plugin: Plugin; controller: MissionsController } {
  const parsed = parseMission(rawMission, Object.keys(opts.scoring.stars.kinds));
  if (!parsed.ok) throw new Error(`mission is invalid:\n${parsed.errors.map((e) => `  - ${e}`).join("\n")}`);
  const run = new MissionRun(parsed.mission, opts);
  const offs: Array<() => void> = [];
  let bound: EventBus | null = null;

  const plugin: Plugin = {
    manifest: MISSIONS_MANIFEST,
    install(ctx) {
      ctx.registerSystem({
        id: MISSIONS_SYSTEM_ID,
        phase: "objective",
        // Listeners need the bus, which install() never sees, so the first run subscribes. The scheduler steps only
        // while playing (briefing and pause add no ticks), so that first run is the mission start.
        run: ({ bus, tick }) => {
          if (bound !== bus) {
            bound = bus;
            for (const type of Object.values(MISSION_LISTENS)) {
              offs.push(bus.on(type, (e) => {
                for (const o of run.handle(e)) bus.emit(o.type, o.payload, e);
              }));
            }
          }
          for (const o of run.begin(tick)) bus.emit(o.type, o.payload);
        },
      });
      return () => {
        for (const off of offs.splice(0)) off();
        bound = null;
      };
    },
  };

  return { plugin, controller: { run, result: () => run.result(), restart: () => run.restart() } };
}
