import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { artPackFrom, type ArtPack, type IconDrawer } from "../packages/render-api/src/index.ts";
import { GAME_ROOT, readJson } from "./fixtures.ts";

export const ART_DIR = join(GAME_ROOT, "..", "packs", "art");

// The node twin of apps/web/src/art.ts: same files, read from disk; symbol.js is UMD, so require gives its exports.
export function loadArtFiles() {
  const icons = readdirSync(join(ART_DIR, "icons"))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => readJson(join(ART_DIR, "icons", f)));
  const drawer = createRequire(import.meta.url)(join(ART_DIR, "symbol.js")) as IconDrawer;
  return {
    id: "packs/art",
    tokens: readJson(join(ART_DIR, "tokens.json")),
    states: readJson(join(ART_DIR, "states.json")),
    manifest: readJson(join(ART_DIR, "manifest.json")),
    icons,
    drawer,
  };
}

export function loadArtPack(): ArtPack {
  const res = artPackFrom(loadArtFiles());
  if (!res.ok) throw new Error(res.errors.join("\n"));
  return res.pack;
}
