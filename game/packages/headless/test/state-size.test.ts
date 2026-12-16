import { World, serializeState } from "@llmstealth/core";
import { actorsPlugin, basePlugin, furniturePlugin, objectsPlugin, solidPlugin, spawnMap } from "@llmstealth/gameplay-base";
import { parseMap } from "@llmstealth/schema";
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { loadContent } from "../src/content-host.ts";

// Measured 1026 bytes for the 3 entities of maps/test-map.json; about 2x headroom. Raise it on purpose, with a reason, when state grows.
const BUDGET = 2048;
const PER_ENTITY = 700;

it("serialises the spawned test map under the size budget", () => {
  const r = loadContent();
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const w = new World(1);
  const host = { registerComponent: (t: never) => w.register(t), registerSystem() {} };
  for (const p of [basePlugin, solidPlugin, actorsPlugin, furniturePlugin, objectsPlugin]) p.install(host as never);
  const m = parseMap(JSON.parse(readFileSync(new URL("../../../maps/test-map.json", import.meta.url), "utf8")));
  const s = spawnMap(w, m, r.registry, (id) => w.componentType(id));
  if (!s.ok) throw new Error(s.errors.join("\n"));
  const bytes = Buffer.byteLength(serializeState(w));
  expect(bytes).toBeLessThan(BUDGET);
  expect(bytes / s.entities.length).toBeLessThan(PER_ENTITY);
});
