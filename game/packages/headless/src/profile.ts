import { readFileSync } from "node:fs";
import { DEFAULT_PROFILE, profileFromJson, type HostData, type ProfileResult } from "@llmstealth/plugins";
import { checkDetectionConfig, type DetectionConfig } from "@llmstealth/senses";
import { demoHostData, type DemoData } from "./demo.js";

// From dist/ or src/ of this package up to game/config.
export const CONFIG_URL = new URL("../../../config/plugins.json", import.meta.url);
// Design data lives beside the game folder, owned by the game designer.
export const DETECTION_URL = new URL("../../../../content/design/detection.json", import.meta.url);

export type DetectionLoad = { ok: true; config: DetectionConfig } | { ok: false; errors: string[] };

export function loadDetection(url: URL = DETECTION_URL): DetectionLoad {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(url, "utf8"));
  } catch (e) {
    return { ok: false, errors: [`detection config: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const errors = checkDetectionConfig(raw);
  return errors.length > 0 ? { ok: false, errors: errors.map((m) => `detection config: ${m}`) } : { ok: true, config: raw as DetectionConfig };
}

// The play profile's data plugins need detection and the demo mission (harbour-4), so every profile can be built.
export function loadHostData(): { ok: true; data: HostData } | { ok: false; errors: string[] } {
  const d = loadDemoData();
  return d.ok ? { ok: true, data: demoHostData(d.data) } : d;
}

export function loadProfile(name: string = DEFAULT_PROFILE, configUrl: URL = CONFIG_URL): ProfileResult {
  const host = loadHostData();
  if (!host.ok) return host;
  return profileFromJson(readFileSync(configUrl, "utf8"), name, host.data);
}

const DESIGN = (f: string) => new URL(`../../../../content/design/${f}`, import.meta.url);
export const HARBOUR4_MISSION_URL = new URL("../../../../content/story/missions/harbour-4.json", import.meta.url);

// Everything startDemo needs, read from the design and story folders.
export function loadDemoData(): { ok: true; data: DemoData } | { ok: false; errors: string[] } {
  const d = loadDetection();
  if (!d.ok) return d;
  try {
    const json = (u: URL) => JSON.parse(readFileSync(u, "utf8"));
    return {
      ok: true,
      data: {
        pluginsJson: readFileSync(CONFIG_URL, "utf8"),
        detection: d.config,
        distractions: json(DESIGN("distractions.json")),
        scoring: json(DESIGN("scoring.json")),
        mission: json(HARBOUR4_MISSION_URL),
      },
    };
  } catch (e) {
    return { ok: false, errors: [`demo data: ${e instanceof Error ? e.message : String(e)}`] };
  }
}
