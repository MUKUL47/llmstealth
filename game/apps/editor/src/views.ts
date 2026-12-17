import type { ArtPack, EntityView, LightView } from "@llmstealth/render-canvas2d";
import type { EntityData, FloorData } from "@llmstealth/schema";
import type { Catalog } from "./catalog.js";
import { edgeSpan } from "./model.js";

// Sim units per tile (core's TILE); light radii in assets and overrides are in units.
const UNITS = 256;
// The light component's defaults, which live in gameplay-base; only used to preview lamps.
const LIGHT_DEFAULTS = { radius: 768, color: "light.office", intensity: 100, flicker: "steady", on: true };

export interface Placed {
  // Tile box the entity covers, for picking and the selection outline.
  box: [number, number, number, number];
  view: EntityView;
}

const pick = (ov: EntityData["overrides"], comps: Record<string, unknown> | undefined, key: string, field: string): unknown =>
  ov?.[key] ?? comps?.[field];

// Mirrors the client's entityView placement, read from map data instead of a World: edge solids on their grid line,
// tile props centred on their footprint (w and h swapped at 90/270), characters at their tile centre.
export function placeEntity(e: EntityData, id: number, floorId: number, cat: Catalog, art: ArtPack): Placed {
  const a = cat.get(e.asset);
  const sprite = a ? (art.entries.has(a.id) ? a.id : a.editor.palette?.icon) : undefined;
  const view: EntityView = { id: id as EntityView["id"], x: e.at.x + 0.5, y: e.at.y + 0.5, floor: floorId, rot: e.rot, ...(sprite ? { sprite } : {}) };
  let box: Placed["box"] = [e.at.x, e.at.y, 1, 1];
  if (a) {
    const ov = e.overrides;
    const solid = a.components.solid;
    if (solid) {
      view.active = true;
      const b = solid.blocks;
      if (b === "move" || b === "sight" || b === "both") view.blocks = b;
    }
    const lock = a.components.lockable;
    if (lock) view.locked = pick(ov, lock, "lockable.locked", "locked") === true;
    const light = a.components.light;
    if (light) {
      const v = (k: keyof typeof LIGHT_DEFAULTS) => pick(ov, light, `light.${k}`, k) ?? LIGHT_DEFAULTS[k];
      const lv: LightView = {
        radius: Number(v("radius")) / UNITS,
        color: String(v("color")),
        intensity: Number(v("intensity")) / 100,
        flicker: String(v("flicker")),
        on: v("on") !== false,
      };
      view.light = lv;
    }
    const fp = a.editor.footprint;
    const swap = e.rot === 90 || e.rot === 270;
    if (a.editor.snap === "edge") {
      const s = edgeSpan(e, fp.w);
      const len = s.to - s.from;
      view.edge = s.axis === "h" ? { axis: "h", x: s.from, y: s.line, len } : { axis: "v", x: s.line, y: s.from, len };
      view.x = s.axis === "h" ? s.from + len / 2 : s.line;
      view.y = s.axis === "h" ? s.line : s.from + len / 2;
      box = s.axis === "h" ? [s.from, s.line - 0.25, len, 0.5] : [s.line - 0.25, s.from, 0.5, len];
    } else if (a.category !== "character") {
      const [w, h] = swap ? [fp.h, fp.w] : [fp.w, fp.h];
      view.x = e.at.x + w / 2;
      view.y = e.at.y + h / 2;
      box = [e.at.x, e.at.y, w, h];
    }
  }
  return { box, view };
}

export function floorViews(floor: FloorData, cat: Catalog, art: ArtPack, showLights: boolean): Placed[] {
  return (floor.entities ?? []).map((e, i) => {
    const p = placeEntity(e, i + 1, floor.id, cat, art);
    if (!showLights) delete p.view.light;
    return p;
  });
}
