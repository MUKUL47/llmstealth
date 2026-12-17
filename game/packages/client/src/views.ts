import { unitsToTile, type ComponentType, type EntityId, type World } from "@llmstealth/core";
import { solidEdges, type Interactable, type Light, type Lockable, type Solid, type Transform } from "@llmstealth/gameplay-base";
import type { EntityView } from "@llmstealth/render-api";
import type { ResolvedAsset } from "@llmstealth/schema";

// What a view needs from the entity's asset, looked up once per entity, not per frame.
export interface ViewInfo {
  sprite?: string;
  category?: ResolvedAsset["category"];
  snap?: ResolvedAsset["editor"]["snap"];
  footprint?: { w: number; h: number };
}

export function viewInfoOf(asset: ResolvedAsset | undefined, hasIcon: (id: string) => boolean): ViewInfo {
  if (!asset) return {};
  // An icon named like the asset beats the palette icon: the palette may borrow a look (desk.monitor -> desk.basic).
  const sprite = hasIcon(asset.id) ? asset.id : asset.editor.palette?.icon;
  return { ...(sprite ? { sprite } : {}), ...(asset.category ? { category: asset.category } : {}), snap: asset.editor.snap, footprint: asset.editor.footprint };
}

// Component types by id, so a profile without solid or lockable still gets views.
const typeOf = <T>(world: World, id: string) => world.componentType(id) as ComponentType<T> | undefined;

// Read from live components every call, so a door that opens or locks draws so on the next frame.
// Placement: an edge solid sits on its grid line; a tile-snapped prop is centred on its footprint (anchored top-left,
// w and h swapped at 90/270); characters and circle solids are drawn where their transform is.
export function entityView(world: World, id: EntityId, info: ViewInfo = {}): EntityView | undefined {
  const TransformT = typeOf<Transform>(world, "transform");
  const t = TransformT && world.get(id, TransformT);
  if (!t) return undefined;
  const SolidT = typeOf<Solid>(world, "solid");
  const LockT = typeOf<Lockable>(world, "lockable");
  const s = SolidT && world.get(id, SolidT);
  const lock = LockT && world.get(id, LockT);
  const LightT = typeOf<Light>(world, "light");
  const light = LightT && world.get(id, LightT);
  const view: EntityView = { id, x: t.x, y: t.y, floor: t.floor, rot: t.rot, ...(info.sprite ? { sprite: info.sprite } : {}) };
  if (s) {
    view.active = s.active;
    view.blocks = s.blocks;
    // Mirrors the sim's sight grid: an active tile solid that blocks sight stops a cone over its whole tiles.
    if (s.active && s.shape === "tiles") {
      const swap = t.rot % 180 === 90 || t.rot % 180 === -90;
      const box = [t.x, t.y, swap ? s.h : s.w, swap ? s.w : s.h] as const;
      if (s.blocks === "move") view.coverBox = box;
      else view.sightBox = box;
    }
  }
  if (lock) view.locked = lock.locked;
  const it = typeOf<Interactable>(world, "interactable");
  if (it && world.get(id, it)?.enabled === false) view.disabled = true;
  // Centred on the drawn position below, so a lamp sits at its tile centre and a screen on its desk's footprint.
  if (light) view.light = { radius: unitsToTile(light.radius), color: light.color, intensity: light.intensity / 100, flicker: light.flicker, on: light.on, ...(light.group ? { group: light.group } : {}) };

  const edges = s ? solidEdges(t, s) : [];
  if (edges.length > 0) {
    const [axis, ex, ey] = edges[0]!;
    view.edge = { axis, x: ex, y: ey, len: edges.length };
    view.x = axis === "h" ? ex + edges.length / 2 : ex;
    view.y = axis === "h" ? ey : ey + edges.length / 2;
  } else if (info.category !== "character" && s?.shape !== "circle" && info.snap === "tile") {
    const fp = s?.shape === "tiles" ? { w: s.w, h: s.h } : (info.footprint ?? { w: 1, h: 1 });
    const swap = t.rot % 180 === 90 || t.rot % 180 === -90;
    view.x = t.x + (swap ? fp.h : fp.w) / 2;
    view.y = t.y + (swap ? fp.w : fp.h) / 2;
  }
  return view;
}
