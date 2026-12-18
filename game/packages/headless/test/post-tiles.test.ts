import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assetFiles } from "@llmstealth/content-base";
import { solidCells, type Solid } from "../../gameplay-base/src/solid.ts";

// 3D critic: a guard posted on a chair tile stands on the chair, because no clip sits him down. Every place a guard
// stands still (a patrol stop, a clock or objective guard_post, each seeded option) must be clear of furniture with a
// tile footprint, even furniture made walk-through with `solid.active: false`.
const LEVELS = ["harbour-4b", "c1-l1", "c1-l2", "c1-l3"];

type Obj = Record<string, unknown>;
type Asset = { id: string; category?: string; extends?: string; components?: Obj };
const assets = new Map<string, Asset>();
for (const a of Object.values(assetFiles) as Asset[]) if (a && typeof a.id === "string") assets.set(a.id, a);

function solidOf(id: string): Partial<Solid> | undefined {
  for (let a = assets.get(id); a; a = a.extends ? assets.get(a.extends) : undefined) {
    const s = a.components?.solid as Partial<Solid> | undefined;
    if (s) return s;
  }
  return undefined;
}

const json = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));

export function postsOnProps(map: string): string[] {
  const raw = json(`../../../maps/${map}.json`) as { floors: Array<{ entities: Array<{ asset: string; at: { x: number; y: number }; rot?: number; id?: string }> }>; routes?: Array<{ id: string; waypoints: Array<{ at: { x: number; y: number }; pause?: number }> }> };
  const design = json(`../../../tools/maps/${map}.design.json`) as { clock?: { steps?: Obj[] }; onObjective?: Obj[] };
  const taken = new Map<string, string>();
  for (const f of raw.floors) {
    for (const e of f.entities) {
      const s = solidOf(e.asset);
      const cat = assets.get(e.asset)?.category;
      if (!s || cat === "character" || cat === "item" || s.shape === "edge" || e.asset.startsWith("door.") || /door/.test(e.asset)) continue;
      const solid = { blocks: "both", active: true, shape: "tiles", w: 1, h: 1, radius: 64, ...s } as Solid;
      for (const [x, y] of solidCells({ x: e.at.x, y: e.at.y, rot: e.rot ?? 0 }, solid)) taken.set(`${x},${y}`, `${e.asset}${e.id ? ` ${e.id}` : ""}`);
    }
  }
  const stands: Array<[string, number, number]> = [];
  for (const r of raw.routes ?? []) for (const [i, w] of r.waypoints.entries()) if ((w.pause ?? 0) > 0) stands.push([`route ${r.id} stop ${i}`, w.at.x, w.at.y]);
  const spots = (label: string, h: Obj, at: unknown) => {
    const list = [at, ...(Array.isArray(h.options) ? h.options.map((o: Obj) => (o.at ?? o)) : [])];
    for (const p of list) if (p && typeof p === "object") stands.push([label, Number((p as Obj).x), Number((p as Obj).y)]);
  };
  for (const st of design.clock?.steps ?? []) if (st.do === "guard_post") spots(`clock ${String(st.id)}`, st, st.spot);
  for (const h of design.onObjective ?? []) if (h.do === "guard_post") spots(`onObjective ${String(h.objective)} ${String(h.guard)}`, h, h.at);
  return stands.filter(([, x, y]) => taken.has(`${x},${y}`)).map(([what, x, y]) => `${map}: ${what} at (${x},${y}) is on ${taken.get(`${x},${y}`)}`);
}

describe("guards never stand on furniture", () => {
  for (const map of LEVELS) it(map, () => expect(postsOnProps(map)).toEqual([]));
});
