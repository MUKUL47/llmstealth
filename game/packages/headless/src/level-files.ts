import { existsSync, readFileSync } from "node:fs";
import { mergeLevel, type LevelResult } from "./level.js";

const GAME = new URL("../../../", import.meta.url);
const CONTENT = new URL("../../../../content/", import.meta.url);

export const levelUrls = (id: string) => ({
  map: new URL(`maps/${id}.json`, GAME),
  mission: new URL(`story/missions/${id}.json`, CONTENT),
  story: new URL(`story/levels/${id}.json`, CONTENT),
  design: new URL(`tools/maps/${id}.design.json`, GAME),
});

// Node side of mergeLevel: reads maps/<id>.json and either the full mission file or the story level plus design sidecar.
// `mapId` plays another map under the level's story id (the prologue: harbour-4 on the harbour-4b map and sidecar).
export function loadLevel(id: string, mapId = id): LevelResult {
  const u = levelUrls(id);
  const m = levelUrls(mapId);
  const read = (url: URL): unknown => (existsSync(url) ? JSON.parse(readFileSync(url, "utf8")) : undefined);
  try {
    const map = read(m.map);
    if (map === undefined) return { ok: false, errors: [`level ${id}: no map at maps/${mapId}.json`] };
    const mission = read(u.mission);
    return mergeLevel(mission !== undefined ? { id, map, mission, design: read(m.design) } : { id, map, story: read(u.story), design: read(m.design) });
  } catch (e) {
    return { ok: false, errors: [`level ${id}: ${e instanceof Error ? e.message : String(e)}`] };
  }
}
