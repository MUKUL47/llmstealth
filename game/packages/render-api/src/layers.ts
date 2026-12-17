// Every layer a renderer knows. The art pack's tokens.draw.order decides their order; a renderer may leave a layer empty.
export const LAYER_IDS = [
  "bg",
  "floor.tint",
  "floor.texture",
  // Named by the art pack's draw order before any renderer draws them; see RESERVED_LAYERS.
  "shadow.contact",
  "props.under",
  "decals",
  "light.multiply",
  "light.screen",
  "emissive",
  "blocks",
  "edges",
  "doors",
  "props.over",
  "cones",
  "noise",
  "fx.ground",
  "bodies",
  "characters",
  "fx.air",
  "labels",
  // Detection rings around observers (tokens.detect); drawn in world tiles above the labels.
  "detect.arcs",
  "hud",
] as const;

export type LayerId = (typeof LAYER_IDS)[number];

// Layers the art pack's draw order already names but no renderer draws into yet.
export const RESERVED_LAYERS: ReadonlySet<LayerId> = new Set<LayerId>(["shadow.contact", "decals", "fx.ground", "bodies", "fx.air"]);

// Drawn in CSS pixels, not tile units, so they do not move or scale with the camera.
export const SCREEN_LAYERS: ReadonlySet<LayerId> = new Set<LayerId>(["hud"]);

export const isLayerId = (s: string): s is LayerId => (LAYER_IDS as readonly string[]).includes(s);

export type DrawOrderResult = { ok: true; order: LayerId[] } | { ok: false; errors: string[] };

// Every known layer must appear exactly once: a pack that forgets one would silently stop drawing it.
export function resolveDrawOrder(order: readonly string[]): DrawOrderResult {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const id of order) {
    if (!isLayerId(id)) errors.push(`draw.order: unknown layer "${id}"`);
    else if (seen.has(id)) errors.push(`draw.order: layer "${id}" listed twice`);
    seen.add(id);
  }
  for (const id of LAYER_IDS) if (!seen.has(id)) errors.push(`draw.order: layer "${id}" missing`);
  return errors.length ? { ok: false, errors } : { ok: true, order: order as LayerId[] };
}

export interface SpriteClass {
  category: string;
  tags: readonly string[];
}

// Which layer an entity's sprite goes in, from its manifest entry only, so no renderer keeps a list of asset ids.
// Structure pieces (doors, vents, stairs) sit with the walls; tagged interactables draw over the light.
export function spriteLayer(entry: SpriteClass | undefined, overLightTag: string): LayerId {
  if (!entry) return "props.under";
  if (entry.category === "character") return "characters";
  if (entry.category === "structure") return "doors";
  return entry.tags.includes(overLightTag) ? "props.over" : "props.under";
}
