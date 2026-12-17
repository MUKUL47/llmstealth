import type { EntityId } from "@llmstealth/core";
import type { ArtPack, ManifestEntry } from "./art.js";

// What the mission marks this frame (client fills it from the missions package); everything else is classed by tags.
export interface MissionView {
  // Items of the current step; the exits once the step is "escape".
  current?: readonly EntityId[];
  // Items of unfinished optional steps.
  optional?: readonly EntityId[];
  // The level's exits.
  exits?: readonly EntityId[];
}

export interface InteractClassToken {
  id: string;
  dynamic?: "mission.current" | "mission.optional" | "mission.exits";
  tags?: string[];
  color: string;
  badge: string | null;
  emphasis: string;
  label?: string;
}

export interface EmphasisToken {
  halo: number;
  haloAlpha: number;
  breath: boolean;
  ping: boolean;
  lift: boolean;
  badgeAlpha: number;
  iconAlpha?: number;
}

export interface InteractClass {
  id: string;
  // Token key in colors, so a palette patch still applies.
  color: string;
  badge: string | null;
  emphasis: EmphasisToken;
  label?: string;
}

const dynamicIds = (m: MissionView | undefined, d: InteractClassToken["dynamic"]): readonly EntityId[] | undefined =>
  d === "mission.current" ? m?.current : d === "mission.optional" ? m?.optional : d === "mission.exits" ? m?.exits : undefined;

// tokens.interactive.classes, first match wins: the mission's dynamic classes first, then by icon tags. Undefined for
// anything that is not interactive at all. The prompt card colours its name with the same class.
export function interactClass(art: ArtPack, entry: ManifestEntry | undefined, id: EntityId, mission?: MissionView): InteractClass | undefined {
  const I = art.tokens.interactive as { classes?: InteractClassToken[]; emphasis?: Record<string, EmphasisToken>; skipTags?: string[] } | undefined;
  if (!I?.classes || !I.emphasis) return undefined;
  for (const c of I.classes) {
    const hit = c.dynamic ? !!dynamicIds(mission, c.dynamic)?.includes(id) : !!entry && !!c.tags?.some((t) => entry.tags.includes(t));
    if (!hit) continue;
    // Tagged classes only apply to things the pack marks interactive, so a radio prop on a shelf is not a lure.
    if (!c.dynamic && entry && !entry.tags.includes((art.tokens.interactive as { tag?: string }).tag ?? "interactive")) continue;
    if (!c.dynamic && entry && I.skipTags?.some((t) => entry.tags.includes(t))) continue;
    const emphasis = I.emphasis[c.emphasis];
    if (!emphasis) continue;
    return { id: c.id, color: c.color, badge: c.badge, emphasis, ...(c.label ? { label: c.label } : {}) };
  }
  return undefined;
}

// A detection palette from tokens.palettes.sets applied as a patch over colors; unknown ids leave the pack as is.
export function withPalette(art: ArtPack, setId: string): ArtPack {
  const P = art.tokens.palettes as { sets?: Record<string, Record<string, string>> } | undefined;
  const patch = P?.sets?.[setId];
  if (!patch || !Object.keys(patch).length) return art;
  return { ...art, tokens: { ...art.tokens, colors: { ...art.tokens.colors, ...patch } } };
}
