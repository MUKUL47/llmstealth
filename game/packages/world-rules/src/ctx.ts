import type { ComponentType, EntityId, EventBus, GameEvent, World } from "@llmstealth/core";
import { Health, Inventory, Lockable, Solid, occupancyOf, type Mover } from "@llmstealth/gameplay-base";
import { Codelock, Codes, DEFAULT_FACILITY_CONFIG, type FacilityConfig } from "./components.js";

export interface WorldRulesOptions {
  // Item or key id the actor must carry for an exit to count; "" means any arrival counts.
  requiredItem?: string;
  // Asset or live tag that marks an exit, read through the bound Lookup.
  exitTag?: string;
}

export interface RulesCtx {
  world: World;
  bus: EventBus;
  opts: Required<WorldRulesOptions>;
  // Pickups taken earlier in the same batch; destroy is deferred to the end of the phase, so they still look alive.
  taken: Set<EntityId>;
  parent?: GameEvent;
  // Codes components added earlier in this phase; add is deferred, so `get` would not see them yet.
  codes?: Map<EntityId, Codes>;
  facility?: FacilityConfig;
}

export const emit = <P>(c: RulesCtx, type: string, payload: P) => c.bus.emit(type, { ...payload, tick: c.world.tick }, c.parent);
export const resync = (w: World) => occupancyOf(w)?.sync(w);

export function moverType(w: World): ComponentType<Mover> | undefined {
  return w.componentType("mover") as ComponentType<Mover> | undefined;
}

// The C08 components belong to an optional plugin, and `has` on an unregistered type throws.
export const registered = (w: World, t: ComponentType<unknown>) => w.componentType(t.id) !== undefined;
export function getIf<T>(w: World, e: EntityId, t: ComponentType<T>): T | undefined {
  return registered(w, t as ComponentType<unknown>) ? w.get(e, t) : undefined;
}

export const facilityOf = (c: RulesCtx): FacilityConfig => c.facility ?? DEFAULT_FACILITY_CONFIG;

export function carries(w: World, actor: EntityId, id: string): boolean {
  const inv = w.get(actor, Inventory);
  return !!inv && id !== "" && (inv.keys.includes(id) || inv.items.includes(id));
}

export function codesOf(c: RulesCtx, actor: EntityId): Codes | undefined {
  return c.codes?.get(actor) ?? getIf(c.world, actor, Codes);
}

export function knowsCode(c: RulesCtx, actor: EntityId, code: string): boolean {
  return code !== "" && (codesOf(c, actor)?.known.includes(code) ?? false);
}

// The key, or the code of a codelock on the same entity.
export function canUnlock(c: RulesCtx, actor: EntityId, target: EntityId, key: string): boolean {
  if (carries(c.world, actor, key)) return true;
  const cl = getIf(c.world, target, Codelock);
  return !!cl && knowsCode(c, actor, cl.code);
}

export const isDoor = (w: World, e: EntityId) => w.has(e, Solid) && w.has(e, Lockable);

export function isDown(w: World, e: EntityId): boolean {
  const h = w.get(e, Health);
  return !!h && h.state !== "alive";
}
