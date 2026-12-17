import type { ComponentType, EntityId, World } from "@llmstealth/core";
import { Health, Light, Lockable, Solid, Transform, lookupOf } from "@llmstealth/gameplay-base";
import {
  WORLD_EVENTS as EV,
  type AlarmLevelEvent,
  type CodeLearnedEvent,
  type FloorChangedEvent,
  type LockdownEvent,
  type PortalLockedEvent,
  type PowerEvent,
} from "./events.js";
import { Alarm, Circuit, Codelock, Codes, Fuse, Hidden, Portal, fuseCircuits, type AlarmLevel } from "./components.js";
import { canUnlock, codesOf, emit, facilityOf, getIf, isDoor, moverType, registered, resync, type RulesCtx } from "./ctx.js";
import { closeDoor, doorBlocker } from "./doors.js";

// ---- power

export function setCircuit(c: RulesCtx, circuit: string, powered: boolean): void {
  const w = c.world;
  for (const f of w.query(Fuse as ComponentType<unknown>)) {
    const fuse = w.get(f, Fuse)!;
    if (fuse.circuit === circuit) fuse.powered = powered;
  }
  for (const e of w.query(Circuit as ComponentType<unknown>)) {
    const m = w.get(e, Circuit)!;
    if (m.id !== circuit || m.powered === powered) continue;
    m.powered = powered;
    const light = w.get(e, Light);
    if (!light) continue;
    if (powered) light.on = m.lightOn;
    else {
      m.lightOn = light.on;
      light.on = false;
    }
  }
}

// One power event per circuit, so listeners keyed on a circuit (cameras, lights) need no list handling.
export function cutPower(c: RulesCtx, actor: EntityId, box: EntityId): boolean {
  const fuse = c.world.get(box, Fuse)!;
  const circuits = fuseCircuits(fuse);
  if (circuits.length === 0 || !fuse.powered) return false;
  fuse.left = fuse.autoRestoreTicks;
  for (const circuit of circuits) setCircuit(c, circuit, false);
  for (const circuit of circuits) emit<PowerEvent>(c, EV.powerCut, { circuit, box, actor });
  return true;
}

export function restorePower(c: RulesCtx, actor: EntityId, box: EntityId): boolean {
  const fuse = c.world.get(box, Fuse)!;
  const circuits = fuseCircuits(fuse);
  if (circuits.length === 0 || fuse.powered) return false;
  fuse.left = 0;
  for (const circuit of circuits) setCircuit(c, circuit, true);
  for (const circuit of circuits) emit<PowerEvent>(c, EV.powerRestored, { circuit, box, actor });
  return true;
}

// Breakers that reset themselves; actor 0 marks the restore as nobody's.
export function tickFuses(c: RulesCtx): void {
  const w = c.world;
  for (const f of w.query(Fuse as ComponentType<unknown>)) {
    const fuse = w.get(f, Fuse)!;
    if (fuse.powered || fuse.left <= 0) continue;
    if (--fuse.left === 0) restorePower(c, 0, f);
  }
}

export function fuseVerb(c: RulesCtx, actor: EntityId, box: EntityId, verb: string): void {
  if (verb === "cut") cutPower(c, actor, box);
  else if (verb === "restore") restorePower(c, actor, box);
  else if (c.world.get(box, Fuse)!.powered) cutPower(c, actor, box);
  else restorePower(c, actor, box);
}

export function isPowered(w: World, e: EntityId): boolean {
  return getIf(w, e, Circuit)?.powered ?? true;
}

// ---- alarm and lockdown

const alarmCache = new WeakMap<World, { e: EntityId; a: Alarm }>();

// The singleton is created on first use; the cache covers the rest of the phase, when the deferred add is not visible.
export function alarmOf(w: World): Alarm {
  const hit = alarmCache.get(w);
  if (hit && w.isAlive(hit.e)) return w.get(hit.e, Alarm) ?? hit.a;
  const found = w.query(Alarm as ComponentType<unknown>)[0];
  if (found !== undefined) {
    const a = w.get(found, Alarm)!;
    alarmCache.set(w, { e: found, a });
    return a;
  }
  const e = w.create();
  const a = w.add(e, Alarm);
  alarmCache.set(w, { e, a });
  return a;
}

function setLevel(c: RulesCtx, a: Alarm, level: AlarmLevel, cause: string, actor: EntityId): void {
  const prev = a.level;
  if (prev === level) return;
  a.level = level;
  emit<AlarmLevelEvent>(c, EV.alarmLevel, { level, prev, cause, actor });
}

function lockdownDoors(c: RulesCtx): EntityId[] {
  const w = c.world;
  const look = lookupOf(w);
  if (!look) return [];
  return look.withTag(facilityOf(c).lockdownTag).filter((e) => w.isAlive(e) && isDoor(w, e));
}

function startLockdown(c: RulesCtx, a: Alarm, cause: string, actor: EntityId): void {
  const w = c.world;
  const doors = lockdownDoors(c);
  a.relock = [];
  for (const d of doors) {
    const lock = w.get(d, Lockable)!;
    if (!lock.locked) a.relock.push(d);
    lock.locked = true;
  }
  a.ticks = facilityOf(c).lockdownTicks;
  setLevel(c, a, "lockdown", cause, actor);
  emit<LockdownEvent>(c, EV.lockdownStarted, { doors });
  shutLockdownDoors(c);
}

function endLockdown(c: RulesCtx, a: Alarm): void {
  const w = c.world;
  for (const d of a.relock) if (w.isAlive(d)) w.get(d, Lockable)!.locked = false;
  a.relock = [];
  emit<LockdownEvent>(c, EV.lockdownEnded, { doors: lockdownDoors(c) });
}

// Open lockdown doors close as soon as nobody stands in them; a blocked one is retried each tick without a refusal event.
function shutLockdownDoors(c: RulesCtx): void {
  const w = c.world;
  for (const d of lockdownDoors(c)) {
    if (!w.get(d, Solid)!.active && doorBlocker(w, d) === undefined) closeDoor(c, 0, d);
  }
}

export function raiseAlarm(c: RulesCtx, cause: string, actor: EntityId, lockdown = false): void {
  const a = alarmOf(c.world);
  const cfg = facilityOf(c);
  if (a.level === "lockdown") {
    a.ticks = cfg.lockdownTicks;
    return;
  }
  a.raises = a.level === "alert" ? a.raises + 1 : 1;
  a.ticks = cfg.alertTicks;
  setLevel(c, a, "alert", cause, actor);
  if (lockdown || a.raises >= cfg.raisesToLockdown) startLockdown(c, a, cause, actor);
}

export function silenceAlarm(c: RulesCtx, cause: string, actor: EntityId): void {
  const a = alarmOf(c.world);
  if (a.level === "calm") return;
  if (a.level === "lockdown") endLockdown(c, a);
  a.ticks = 0;
  a.spots = 0;
  a.raises = 0;
  setLevel(c, a, "calm", cause, actor);
}

export function panelVerb(c: RulesCtx, actor: EntityId, verb: string): void {
  const calm = alarmOf(c.world).level === "calm";
  if (verb === "raise" || (verb !== "silence" && calm)) raiseAlarm(c, "panel", actor);
  else silenceAlarm(c, "panel", actor);
}

export function countSpot(c: RulesCtx): void {
  const a = alarmOf(c.world);
  const now = c.world.tick;
  if (a.spotTick >= 0 && now - a.spotTick < facilityOf(c).spotMergeTicks) return;
  a.spotTick = now;
  a.spots++;
  if (a.spots < facilityOf(c).spotsToAlarm) return;
  a.spots = 0;
  raiseAlarm(c, "spots", 0);
}

// One spot's worth towards the next raise, never merged with a real spot: the nudge is its own reason.
export function nudgeAlarm(c: RulesCtx, cause: string): void {
  const a = alarmOf(c.world);
  a.spots++;
  if (a.spots < facilityOf(c).spotsToAlarm) return;
  a.spots = 0;
  raiseAlarm(c, cause, 0);
}

// A guard reported missing who is still down: the count stays short, so the alert cannot time out (critic round 4
// G4-3). npc's brain is read by id so this package never imports npc.
export function guardMissing(w: World): boolean {
  const bt = w.componentType("brain") as ComponentType<{ reported?: boolean }> | undefined;
  if (!bt) return false;
  return w.query(bt as ComponentType<unknown>).some((e) => w.get(e, bt)!.reported === true && (w.get(e, Health)?.state ?? "alive") !== "alive");
}

export function tickAlarm(c: RulesCtx): void {
  const a = alarmOf(c.world);
  if (a.level === "calm") return;
  if (a.level === "lockdown") shutLockdownDoors(c);
  if (a.ticks > 0) a.ticks--;
  if (a.ticks > 0) return;
  if (a.level === "alert" && guardMissing(c.world)) return;
  if (a.level === "lockdown") {
    endLockdown(c, a);
    a.raises = 0;
    a.ticks = facilityOf(c).alertTicks;
    setLevel(c, a, "alert", "timer", 0);
  } else {
    a.raises = 0;
    setLevel(c, a, "calm", "timer", 0);
  }
}

// ---- bodies

// Combat owns the body lifecycle (its `body` component and the wake countdown); this only answers whether a downed
// actor is in plain sight: not stowed. A carried body counts (critic round 4 G4-4). Combat's component is read by id so
// this package never imports combat.
export function isBodyVisible(w: World, e: EntityId): boolean {
  const h = w.get(e, Health);
  if (!h || h.state === "alive" || !w.isAlive(e) || w.has(e, Hidden)) return false;
  const bodyType = w.componentType("body") as ComponentType<{ hidden?: boolean }> | undefined;
  const body = bodyType ? w.get(e, bodyType) : undefined;
  return !body?.hidden;
}

// ---- floors and codes

export function usePortal(c: RulesCtx, actor: EntityId, portal: EntityId): boolean {
  const w = c.world;
  const p = w.get(portal, Portal)!;
  const t = w.get(actor, Transform);
  if (!t) return false;
  const code = getIf(w, portal, Codelock)?.code ?? "";
  if ((p.key !== "" || code !== "") && !canUnlock(c, actor, portal, p.key)) {
    emit<PortalLockedEvent>(c, EV.portalLocked, { actor, portal, key: p.key, code });
    return false;
  }
  const from = t.floor;
  t.x = p.toX + 0.5;
  t.y = p.toY + 0.5;
  t.floor = p.toFloor;
  const mt = moverType(w);
  const m = mt ? w.get(actor, mt) : undefined;
  if (m) m.moving = false;
  resync(w);
  emit<FloorChangedEvent>(c, EV.floorChanged, { actor, portal, from, to: p.toFloor });
  return true;
}

export function learnCode(c: RulesCtx, actor: EntityId, source: EntityId, code: string): boolean {
  const w = c.world;
  if (code === "" || !registered(w, Codes as ComponentType<unknown>)) return false;
  let codes = codesOf(c, actor);
  if (codes?.known.includes(code)) return false;
  if (!codes) {
    codes = w.add(actor, Codes);
    (c.codes ??= new Map()).set(actor, codes);
  }
  codes.known.push(code);
  emit<CodeLearnedEvent>(c, EV.codeLearned, { actor, source, code });
  return true;
}
