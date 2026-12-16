import type { ComponentType, Plugin } from "@llmstealth/core";

// A closed list on purpose: later systems switch on it and the editor offers it as a dropdown. Growing it is one
// line here plus the asset that uses it. The story's "handler" is never an entity, so it is not a role.
export const ROLES = ["player", "guard", "captain", "civilian", "vip", "operator", "drone"] as const;
export type RoleKind = (typeof ROLES)[number];

export interface Role {
  kind: RoleKind;
}
export const Role: ComponentType<Role> = {
  id: "role",
  defaults: () => ({ kind: "civilian" }),
  schema: { kind: { kind: "string", enum: ROLES } },
};

// An id, not an enum: factions come from maps and levels, so the list of valid ids lives with the later
// NPC-behaviour code that knows the campaign, not in this schema. Empty means "no faction".
export interface Faction {
  id: string;
}
export const Faction: ComponentType<Faction> = {
  id: "faction",
  defaults: () => ({ id: "" }),
  schema: { id: { kind: "string" } },
};

export const RANK_MAX = 9;
export interface Rank {
  value: number;
}
export const Rank: ComponentType<Rank> = {
  id: "rank",
  defaults: () => ({ value: 0 }),
  schema: { value: { kind: "number", int: true, min: 0, max: RANK_MAX } },
};

export const TRAIT_MAX = 100;
// Integers 0..100, not the 0..1 floats in DESIGN.md: the sim stays integer-only, and 50 is a neutral NPC.
export interface Traits {
  /** How fast suspicion builds when something looks wrong. */
  vigilance: number;
  /** How likely to leave the routine and investigate a noise or an oddity. */
  curiosity: number;
  /** Fight versus flee-and-call when a threat is close. */
  courage: number;
  /** How closely orders and the routine are followed instead of slacking. */
  discipline: number;
  /** How readily and how far information is passed on. */
  chattiness: number;
}
const traitField = { kind: "number", int: true, min: 0, max: TRAIT_MAX } as const;
export const Traits: ComponentType<Traits> = {
  id: "traits",
  defaults: () => ({ vigilance: 50, curiosity: 50, courage: 50, discipline: 50, chattiness: 50 }),
  schema: { vigilance: traitField, curiosity: traitField, courage: traitField, discipline: traitField, chattiness: traitField },
};

export const HEALTH_STATES = ["alive", "knockedOut", "dead"] as const;
export type HealthState = (typeof HEALTH_STATES)[number];
// 90 s at 20 Hz (accepted rule: knocked-out guards wake after about 90 s unless hidden).
export const KO_WAKE_TICKS = 1800;

export interface Health {
  state: HealthState;
  // Length of a knock-out for this NPC; a dart can set a longer one (about 180 s) through an override.
  koTicks: number;
  // Ticks left until waking; 0 while not knocked out. The countdown and the "hidden bodies do not wake" rule
  // belong to the later body system, which owns the hidden flag.
  wakeIn: number;
}
export const Health: ComponentType<Health> = {
  id: "health",
  defaults: () => ({ state: "alive", koTicks: KO_WAKE_TICKS, wakeIn: 0 }),
  schema: {
    state: { kind: "string", enum: HEALTH_STATES },
    koTicks: { kind: "number", int: true, min: 1, max: 20 * 600 },
    wakeIn: { kind: "number", int: true, min: 0, max: 20 * 600 },
  },
};

// Data only: which route the NPC walks. The id is checked against the map's routes when the level loads, since the
// component cannot see the map. Empty means no route.
export interface Routine {
  route: string;
}
export const Routine: ComponentType<Routine> = {
  id: "routine",
  defaults: () => ({ route: "" }),
  schema: { route: { kind: "string" } },
};

export const actorComponents: ComponentType<unknown>[] = [Role, Faction, Rank, Traits, Health, Routine] as ComponentType<unknown>[];

export const actorsPlugin: Plugin = {
  manifest: {
    id: "base.actors",
    version: "0.1.0",
    kind: "gameplay",
    requires: { "base.core": "^0.1.0" },
    provides: { components: actorComponents.map((c) => c.id) },
  },
  install: (ctx) => {
    for (const c of actorComponents) ctx.registerComponent(c);
  },
};
