import type { EntityId, World } from "@llmstealth/core";
import { Detection, HEARING_EVENTS, Observer, SENSES_EVENTS, bumpMeter, detectionOf, raiseMeter, setAwareness, type Awareness, type DetectionConfig, type DetectionState, type ObserverKind } from "@llmstealth/senses";

// The brain's glue to the senses package: which events it listens to, how it reads a meter and how it gives guards an
// observer. Kept in one file so the brain never reaches into senses internals.

export const BRAIN_LISTENS = [SENSES_EVENTS.sight, SENSES_EVENTS.notice, SENSES_EVENTS.spot, SENSES_EVENTS.lostSight, SENSES_EVENTS.lostTrack, SENSES_EVENTS.hideSeen, HEARING_EVENTS.heard] as const;

export function readDetection(cfg: DetectionConfig | undefined, world: World, e: EntityId): DetectionState | undefined {
  return cfg && world.componentType(Observer.id) ? detectionOf(cfg, world, e) : undefined;
}

// Going calm only undoes the brain's own "searching": a lasting "wary" set by others (body found) stays.
export function awareness(world: World, e: EntityId, a: Awareness): void {
  if (!world.componentType(Observer.id)) return;
  if (a === "calm" && world.get(e, Detection)?.awareness !== "searching") return;
  setAwareness(world, e, a);
}

// Guard assets carry no observer yet; until they do, the brain gives one from the detection config (or the senses
// defaults) when the senses plugin is installed.
export function ensureObserver(cfg: DetectionConfig | undefined, world: World, e: EntityId, kind: ObserverKind, active = true): void {
  if (!world.componentType(Observer.id) || world.has(e, Observer)) return;
  const oc = cfg?.observers[kind];
  world.add(e, Observer, oc ? { kind, cosHalf: oc.cosHalf, range: oc.rangeUnits, active } : { kind, active });
}

// Radio call: the meter rises to at least `permille` of full and the observer learns the point (DETECTION.md).
export function raiseTo(cfg: DetectionConfig | undefined, world: World, e: EntityId, permille: number, at: { x: number; y: number; tick: number }): void {
  if (!world.componentType(Observer.id)) return;
  const max = cfg?.units.meterMax ?? 1_000_000;
  raiseMeter(world, e, Math.floor((max * permille) / 1000), at);
}

export function observerKind(world: World, e: EntityId): ObserverKind | undefined {
  return world.componentType(Observer.id) ? world.get(e, Observer)?.kind : undefined;
}

// Docked drones and dead feeds never fill; the flag is the senses' own.
export function setObserverActive(world: World, e: EntityId, active: boolean): void {
  const o = world.componentType(Observer.id) ? world.get(e, Observer) : undefined;
  if (o) o.active = active;
}

export function observerActive(world: World, e: EntityId): boolean {
  return !world.componentType(Observer.id) || (world.get(e, Observer)?.active ?? true);
}

// Contact with an observer that has not spotted: its meter goes to the brink, so its own eyes spot next tick.
export function bump(cfg: DetectionConfig, world: World, e: EntityId, target: EntityId): boolean {
  return world.componentType(Observer.id) ? bumpMeter(cfg, world, e, target) : false;
}

// Sets the awareness outright, down as well as up (the alarm tier's floor follows the tier back down).
export function setAwarenessTo(world: World, e: EntityId, a: Awareness): void {
  if (world.componentType(Observer.id)) setAwareness(world, e, a);
}

export function awarenessOf(world: World, e: EntityId): Awareness | undefined {
  return world.componentType(Observer.id) ? world.get(e, Detection)?.awareness : undefined;
}
