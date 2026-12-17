import type { ComponentType, EntityId } from "@llmstealth/core";
import { Container, Interactable, Inventory, Light, Pickup, Solid, Switch, Transform, lookupOf } from "@llmstealth/gameplay-base";
import type { InteractEvent } from "@llmstealth/actions";
import {
  WORLD_EVENTS as EV,
  type ExitEvent,
  type HideEvent,
  type ItemPickedEvent,
  type LightsSwitchedEvent,
  type NoPowerEvent,
} from "./events.js";
import { AlarmPanel, Circuit, CodeNote, Fuse, Hidden, Portal } from "./components.js";
import { carries, emit, getIf, isDoor, isDown, moverType, resync, type RulesCtx } from "./ctx.js";
import { closeDoor, doorVerb, openDoor } from "./doors.js";
import { fuseVerb, learnCode, panelVerb, restorePower, usePortal } from "./facility.js";

export function pickUp(c: RulesCtx, actor: EntityId, target: EntityId): boolean {
  const w = c.world;
  const inv = w.get(actor, Inventory);
  const p = w.get(target, Pickup)!;
  if (!inv || c.taken.has(target) || p.item === "") return false;
  if (p.kind === "key") {
    if (!inv.keys.includes(p.item)) inv.keys.push(p.item);
  } else {
    if (inv.items.length >= inv.capacity) return false;
    inv.items.push(p.item);
  }
  c.taken.add(target);
  w.destroy(target);
  emit<ItemPickedEvent>(c, EV.itemPicked, { actor, pickup: target, item: p.item, kind: p.kind });
  return true;
}

export function switchLights(c: RulesCtx, actor: EntityId, sw: EntityId): boolean {
  const w = c.world;
  const group = w.get(sw, Switch)!.group;
  if (group === "") return false;
  const lights = w.query(Light as ComponentType<unknown>).filter((e) => w.get(e, Light)!.group === group);
  // An unpowered light keeps its switch state in circuit.lightOn, so the switch still works blind and power restores it.
  const cut = (e: EntityId) => {
    const m = getIf(w, e, Circuit);
    return m && !m.powered ? m : undefined;
  };
  const isOn = (e: EntityId) => cut(e)?.lightOn ?? w.get(e, Light)!.on;
  // A mixed group goes all off, so one press always leaves the group in a single state.
  const on = !lights.some(isOn);
  for (const e of lights) {
    const m = cut(e);
    if (m) m.lightOn = on;
    else w.get(e, Light)!.on = on;
  }
  emit<LightsSwitchedEvent>(c, EV.lightsSwitched, { group, on, switch: sw, actor });
  return true;
}

export function hide(c: RulesCtx, actor: EntityId, box: EntityId): boolean {
  const w = c.world;
  const cont = w.get(box, Container)!;
  const at = w.get(actor, Transform);
  const bt = w.get(box, Transform);
  if (!cont.hidesPerson || !at || !bt || w.has(actor, Hidden)) return false;
  const inside = w.query(Hidden as ComponentType<unknown>).filter((e) => w.get(e, Hidden)!.container === box).length;
  if (inside >= cont.capacity) return false;
  const sol = w.get(actor, Solid);
  w.add(actor, Hidden, { container: box, x: at.x, y: at.y, solid: sol?.active ?? false });
  if (sol) sol.active = false;
  const mt = moverType(w);
  const m = mt ? w.get(actor, mt) : undefined;
  if (m) m.moving = false;
  // Parked on the centre of the container's anchor tile: inside its box, so nothing else can stand there.
  at.x = Math.floor(bt.x) + 0.5;
  at.y = Math.floor(bt.y) + 0.5;
  at.floor = bt.floor;
  resync(w);
  emit<HideEvent>(c, EV.hid, { actor, container: box });
  return true;
}

export function unhide(c: RulesCtx, actor: EntityId): boolean {
  const w = c.world;
  const h = w.get(actor, Hidden);
  const at = w.get(actor, Transform);
  if (!h || !at) return false;
  at.x = h.x;
  at.y = h.y;
  const sol = w.get(actor, Solid);
  if (sol) sol.active = h.solid;
  w.remove(actor, Hidden);
  resync(w);
  emit<HideEvent>(c, EV.unhid, { actor, container: h.container });
  return true;
}

export function isExit(c: RulesCtx, e: EntityId): boolean {
  return lookupOf(c.world)?.tagsOf(e).includes(c.opts.exitTag) ?? false;
}

export function reachExit(c: RulesCtx, actor: EntityId, exit: EntityId): boolean {
  const item = c.opts.requiredItem;
  const ok = item === "" || carries(c.world, actor, item);
  emit<ExitEvent>(c, ok ? EV.exitReached : EV.exitDenied, { actor, exit, item });
  return ok;
}

// One completed interaction. Targets are matched by component, first match wins: door, switch, fuse box, alarm panel,
// portal, pickup, hiding spot, exit. A hidden actor can only leave its own container; a downed one does nothing.
export function applyInteract(c: RulesCtx, ev: InteractEvent): void {
  const w = c.world;
  const { actor, target, verb } = ev;
  if (!w.isAlive(actor) || !w.isAlive(target) || isDown(w, actor)) return;
  const hidden = w.get(actor, Hidden);
  if (hidden) {
    if (hidden.container === target) unhide(c, actor);
    return;
  }
  const ia = w.get(target, Interactable);
  if (ia && !ia.enabled) return;
  const circuit = getIf(w, target, Circuit);
  if (circuit && !circuit.powered) {
    emit<NoPowerEvent>(c, EV.noPower, { actor, target, circuit: circuit.id });
    return;
  }
  const note = getIf(w, target, CodeNote);
  if (note && (verb === "read" || w.has(target, Pickup))) learnCode(c, actor, target, note.code);
  if (isDoor(w, target)) doorVerb(c, actor, target, verb);
  else if (w.has(target, Switch)) switchLights(c, actor, target);
  else if (getIf(w, target, Fuse)) fuseVerb(c, actor, target, verb);
  else if (getIf(w, target, AlarmPanel)?.enabled) panelVerb(c, actor, verb);
  else if (getIf(w, target, Portal) && verb !== "peek") usePortal(c, actor, target);
  else if (w.has(target, Pickup)) pickUp(c, actor, target);
  else if (w.has(target, Container) && verb !== "search") hide(c, actor, target);
  else if (isExit(c, target)) reachExit(c, actor, target);
}

export interface DoorRequest {
  npc: EntityId;
  door: EntityId;
}

// An NPC asks to pass a closed door: it opens when unlocked or when the NPC carries the key, through the same openDoor
// the player uses. NPCs never close doors here, so the close-refused-on-overlap rule is untouched.
export function applyDoorRequest(c: RulesCtx, ev: DoorRequest): void {
  const w = c.world;
  if (!w.isAlive(ev.npc) || !w.isAlive(ev.door) || !isDoor(w, ev.door) || isDown(w, ev.npc)) return;
  const ia = w.get(ev.door, Interactable);
  if (ia && !ia.enabled) return;
  openDoor(c, ev.npc, ev.door);
}

export interface NpcUse {
  npc: EntityId;
  target: EntityId;
  verb: string;
}

// An NPC putting the world right: the same handlers as a player interact, with no reach check (the NPC already stands
// at the target). Each verb only moves toward the fixed state, so two guards sent to one switch do not undo each
// other. Verbs world-rules does not own (device resets) are another plugin's.
export function applyNpcUse(c: RulesCtx, ev: NpcUse): void {
  const w = c.world;
  const { npc, target, verb } = ev;
  if (!w.isAlive(npc) || !w.isAlive(target) || isDown(w, npc) || w.has(npc, Hidden)) return;
  const ia = w.get(target, Interactable);
  if (ia && !ia.enabled) return;
  // relight is the generic reset verb: a switch back on, or a fuse box back to powered.
  if (verb === "restore" || (verb === "relight" && getIf(w, target, Fuse))) {
    if (getIf(w, target, Fuse)) restorePower(c, npc, target);
    return;
  }
  const circuit = getIf(w, target, Circuit);
  if (circuit && !circuit.powered) {
    emit<NoPowerEvent>(c, EV.noPower, { actor: npc, target, circuit: circuit.id });
    return;
  }
  if (verb === "close" && isDoor(w, target)) closeDoor(c, npc, target);
  else if ((verb === "switch" || verb === "relight") && w.has(target, Switch) && !groupLit(c, target)) switchLights(c, npc, target);
}

function groupLit(c: RulesCtx, sw: EntityId): boolean {
  const w = c.world;
  const group = w.get(sw, Switch)!.group;
  return w.query(Light as ComponentType<unknown>).some((e) => {
    if (w.get(e, Light)!.group !== group) return false;
    const m = getIf(w, e, Circuit);
    return m && !m.powered ? m.lightOn : w.get(e, Light)!.on;
  });
}
