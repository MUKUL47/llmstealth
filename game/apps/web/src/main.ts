import { createGame, start } from "@llmstealth/client";
import { Canvas2DRenderer } from "@llmstealth/render-canvas2d";
import { parseMap } from "@llmstealth/schema";
import mapUrl from "../../../maps/test-map.json?url";

async function main(): Promise<void> {
  const res = await fetch(mapUrl);
  if (!res.ok) throw new Error(`map request failed: ${res.status}`);
  const map = parseMap(await res.json());
  start(createGame(map), new Canvas2DRenderer(), document.getElementById("stage")!);
}

main().catch((e: unknown) => {
  document.getElementById("err")!.textContent = e instanceof Error ? e.message : String(e);
});
