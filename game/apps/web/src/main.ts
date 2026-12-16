import { createGame, start } from "@llmstealth/client";
import { Canvas2DRenderer } from "@llmstealth/render-canvas2d";
import { parseMap } from "@llmstealth/schema";
import { profileFromJson } from "@llmstealth/plugins";
import { loadArtPack } from "./art.js";
import pluginsJson from "../../../config/plugins.json?raw";
import mapUrl from "../../../maps/test-map.json?url";

async function main(): Promise<void> {
  const res = await fetch(mapUrl);
  if (!res.ok) throw new Error(`map request failed: ${res.status}`);
  const map = parseMap(await res.json());
  // ?profile=minimal in the page URL picks another install list from config/plugins.json.
  const profile = profileFromJson(pluginsJson, new URLSearchParams(location.search).get("profile") ?? undefined);
  if (!profile.ok) throw new Error(profile.errors.join("\n"));
  start(createGame(map, profile.plugins), new Canvas2DRenderer(), document.getElementById("stage")!, loadArtPack());
}

main().catch((e: unknown) => {
  document.getElementById("err")!.textContent = e instanceof Error ? e.message : String(e);
});
