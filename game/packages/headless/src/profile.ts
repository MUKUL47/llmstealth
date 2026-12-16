import { readFileSync } from "node:fs";
import { DEFAULT_PROFILE, profileFromJson, type HostData, type ProfileResult } from "@llmstealth/plugins";
import { checkDetectionConfig, type DetectionConfig } from "@llmstealth/senses";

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

export function loadHostData(): { ok: true; data: HostData } | { ok: false; errors: string[] } {
  const d = loadDetection();
  return d.ok ? { ok: true, data: { detection: d.config } } : d;
}

export function loadProfile(name: string = DEFAULT_PROFILE, configUrl: URL = CONFIG_URL): ProfileResult {
  const host = loadHostData();
  if (!host.ok) return host;
  return profileFromJson(readFileSync(configUrl, "utf8"), name, host.data);
}
