import { isqrt, tileToUnits, type ComponentType, type EntityId, type GameEvent } from "@llmstealth/core";
import { Health, Light, Pickup, Role, Solid, Switch, Transform } from "@llmstealth/gameplay-base";
import { Brain, NPC_EVENTS, investigate, type Ctx } from "./brain.js";
import { interruptOrder } from "./orders.js";
import type { MemoryCause } from "./spec.js";
import { NpcMark, clearLine, isAlive, isBodyVisible, isDoor, isNpc, markOf, sees, sq, standTile, tileCentre, tileOfUnits, unitsOf } from "./common.js";
import { awareness, observerKind, raiseTo } from "./senses-adapter.js";

// Events from other packages, matched by name so this package imports none of them.
export const WORLD_LISTENS = ["door_opened", "door_closed", "lights_switched", "power_cut", "power_restored", "report"] as const;

export interface BodyFoundEvent {
  npc: EntityId;
  body: EntityId;
  x: number;
  y: number;
  tick: number;
}
export interface RadioCallEvent {
  npc: EntityId;
  x: number;
  y: number;
  to: EntityId[];
  tick: number;
}
export interface ReportEvent {
  npc: EntityId;
  to: EntityId;
  x: number;
  y: number;
  tick: number;
}


// The director's door trigger: a guard on its route found a door left open and goes to close it.
export const DOOR_NOTICED_EVENT = "door_noticed";
export interface DoorNoticedEvent {
  npc: EntityId;
  door: EntityId;
  tick: number;
}

const CALLERS = new Set(["guard", "captain", "drone"]);

export function worldEvents(c: Ctx, guards: readonly EntityId[], senses: readonly GameEvent[], box: readonly GameEvent[]): void {
  const { world } = c;
  markAll(c);
  for (const ev of box) {
    const p = ev.payload as Record<string, unknown>;
    switch (ev.type) {
      case "door_opened":
      case "door_closed": {
        const door = p.door as EntityId;
        if (world.isAlive(door) && world.has(door, NpcMark)) world.get(door, NpcMark)!.byNpc = isNpc(world, p.actor as EntityId);
        break;
      }
      case "lights_switched":
        for (const l of lightsOf(c, p.group as string)) world.get(l, NpcMark)!.byNpc = isNpc(world, p.actor as EntityId);
        break;
      // A dead circuit is not tampering a switch can fix: excuse every light until power is back.
      case "power_cut":
      case "power_restored":
        for (const l of world.query(Light as ComponentType<unknown>, NpcMark as ComponentType<unknown>)) world.get(l, NpcMark)!.byNpc = ev.type === "power_cut";
        break;
      case "report": {
        const r = p as unknown as ReportEvent;
        const b = world.isAlive(r.to) ? world.get(r.to, Brain) : undefined;
        if (b && investigate(c, r.to, b, r.x, r.y, ev)) awareness(world, r.to, "searching");
        break;
      }
    }
  }
  for (const ev of senses) if (ev.type === "spot") radio(c, guards, ev);
}

// Doors and lights remember how the level started, so a level's own dark rooms or open doors never look tampered.
function markAll(c: Ctx): void {
  const { world } = c;
  for (const e of world.query(Solid as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    if (!world.has(e, NpcMark) && isDoor(world, e)) markOf(world, e, () => world.get(e, Solid)!.active);
  }
  for (const e of world.query(Light as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    if (!world.has(e, NpcMark)) markOf(world, e, () => world.get(e, Light)!.on);
  }
  // Bodies need their mark before anyone can find them, so two finders in one tick still give one body_found.
  for (const e of world.query(Health as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    if (!world.has(e, NpcMark) && isNpc(world, e)) markOf(world, e, () => false);
  }
}

const lightsOf = (c: Ctx, group: string): EntityId[] =>
  c.world.query(Light as ComponentType<unknown>, NpcMark as ComponentType<unknown>).filter((l) => group !== "" && c.world.get(l, Light)!.group === group);


// A guard or drone that spots calls every guard in radio range: they learn the point, become searching and come to
// look, with their meter just past suspicious so they still need their own eyes to spot.
function radio(c: Ctx, guards: readonly EntityId[], ev: GameEvent): void {
  const { world, spec } = c;
  const p = ev.payload as { observer: EntityId; x: number; y: number };
  const caller = p.observer;
  if (!world.isAlive(caller) || !isAlive(world, caller)) return;
  const kind = world.get(caller, Role)?.kind ?? observerKind(world, caller);
  if (!kind || !CALLERS.has(kind)) return;
  const ct = world.get(caller, Transform);
  if (!ct) return;
  const at = unitsOf(ct);
  const to: EntityId[] = [];
  for (const g of guards) {
    if (g === caller) continue;
    const t = world.get(g, Transform)!;
    const b = world.get(g, Brain)!;
    if (b.down || t.floor !== ct.floor) continue;
    const u = unitsOf(t);
    if (sq(u.x - at.x) + sq(u.y - at.y) > sq(spec.radio.radiusUnits)) continue;
    to.push(g);
    raiseTo(c.env.detection, world, g, spec.radio.meterPermille, { x: p.x, y: p.y, tick: c.tick });
    if (investigate(c, g, b, p.x, p.y, ev)) awareness(world, g, "searching");
  }
  if (to.length > 0) c.bus.emit(NPC_EVENTS.radioCall, { npc: caller, x: p.x, y: p.y, to, tick: c.tick } satisfies RadioCallEvent, ev);
}

// What a guard notices with its eyes besides the player: bodies always; lights off and doors left open only on its
// route (patrol or return), so a chase is never sidetracked by housekeeping.
export function perceive(c: Ctx, e: EntityId, b: Brain, t: Transform, heading: number): void {
  const { world, spec, occ } = c;
  const eye = unitsOf(t);
  const r = spec.reactions;
  for (const body of bodies(c)) {
    const bt = world.get(body, Transform)!;
    const at = unitsOf(bt);
    if (bt.floor !== t.floor || body === e || !sees(occ, t.floor, eye.x, eye.y, heading, at.x, at.y, r.bodyUnits, r.bodyCosHalf)) continue;
    bodyFound(c, e, b, body, at.x, at.y);
  }
  // A held order is not sidetracked by housekeeping either.
  if ((b.state !== "patrol" && b.state !== "return") || b.order) return;
  if (b.state === "return" && c.tick - b.since < spec.fixDwellTicks) return;
  const near = (x: number, y: number) => sq(x - eye.x) + sq(y - eye.y) <= sq(r.noticeUnits) && clearLine(occ, t.floor, eye.x, eye.y, x, y);
  if (noticeClue(c, e, b, t.floor, near)) return;
  for (const d of world.query(NpcMark as ComponentType<unknown>, Solid as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    const m = world.get(d, NpcMark)!;
    const dt = world.get(d, Transform)!;
    if (!isDoor(world, d) || world.get(d, Solid)!.active || !m.start || m.byNpc || claimed(c, d, m) || dt.floor !== t.floor) continue;
    const tile = { x: Math.floor(dt.x), y: Math.floor(dt.y) };
    if (!near(tileCentre(tile.x), tileCentre(tile.y))) continue;
    makeWary(c, e, b, "door");
    if (fix(c, e, b, d, m, tile, "door")) {
      c.bus.emit(DOOR_NOTICED_EVENT, { npc: e, door: d, tick: c.tick } satisfies DoorNoticedEvent);
      return;
    }
  }
  for (const l of world.query(Light as ComponentType<unknown>, NpcMark as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    const light = world.get(l, Light)!;
    const lm = world.get(l, NpcMark)!;
    const lt = world.get(l, Transform)!;
    if (light.on || !lm.start || lm.byNpc || light.group === "" || lt.floor !== t.floor) continue;
    if (!near(tileCentre(Math.floor(lt.x)), tileCentre(Math.floor(lt.y)))) continue;
    const sw = nearestSwitch(c, light.group, eye.x, eye.y, t.floor);
    if (sw === undefined) continue;
    const sm = markOf(world, sw, () => true);
    makeWary(c, e, b, "lights");
    if (claimed(c, sw, sm)) continue;
    const st = world.get(sw, Transform)!;
    if (fix(c, e, b, sw, sm, { x: Math.floor(st.x), y: Math.floor(st.y) }, "lights")) return;
  }
}

export function bodies(c: Pick<Ctx, "world">): EntityId[] {
  const { world } = c;
  return world.query(Role as ComponentType<unknown>, Health as ComponentType<unknown>, Transform as ComponentType<unknown>).filter((x) => {
    if (world.get(x, Role)!.kind === "player" || !isBodyVisible(world, x)) return false;
    return !world.get(x, NpcMark)?.found;
  });
}

// One body gives one alarm: the finder emits body_found and looks; every guard turns lastingly wary.
function bodyFound(c: Ctx, e: EntityId, b: Brain, body: EntityId, x: number, y: number): void {
  const { world } = c;
  markOf(world, body, () => false).found = true;
  if (b.order) interruptOrder(b);
  const ev = c.bus.emit(NPC_EVENTS.bodyFound, { npc: e, body, x, y, tick: c.tick } satisfies BodyFoundEvent);
  for (const g of world.query(Brain as ComponentType<unknown>)) {
    const gb = world.get(g, Brain)!;
    gb.wary = true;
    if (gb.state === "patrol" || gb.state === "return") awareness(world, g, "wary");
  }
  investigate(c, e, b, x, y, ev);
}

function claimed(c: Ctx, target: EntityId, m: NpcMark): boolean {
  if (m.claim === 0) return false;
  const b = c.world.isAlive(m.claim) ? c.world.get(m.claim, Brain) : undefined;
  if (b && !b.down && b.state === "investigate" && b.taskTarget === target) return true;
  m.claim = 0;
  return false;
}

function fix(c: Ctx, e: EntityId, b: Brain, target: EntityId, m: NpcMark, tile: { x: number; y: number }, kind: "door" | "lights"): boolean {
  const t = c.world.get(e, Transform)!;
  const here = tileOfUnits(tileToUnits(t.x), tileToUnits(t.y));
  const stand = standTile(c.pf, t.floor, tile, here);
  if (!stand || !investigate(c, e, b, tileCentre(stand.x), tileCentre(stand.y), undefined, { kind, target })) return false;
  m.claim = e;
  return true;
}

function nearestSwitch(c: Ctx, group: string, x: number, y: number, floor: number): EntityId | undefined {
  const { world } = c;
  let best: EntityId | undefined;
  let bestD = Infinity;
  for (const s of world.query(Switch as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    const st = world.get(s, Transform)!;
    if (world.get(s, Switch)!.group !== group || st.floor !== floor) continue;
    const u = unitsOf(st);
    const d = isqrt(sq(u.x - x) + sq(u.y - y));
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

// World memory (owner, critic round 1). A cause in the spec makes the guard lastingly wary.
function makeWary(c: Ctx, e: EntityId, b: Brain, cause: MemoryCause): void {
  if (!c.spec.memory.causes.includes(cause) || b.wary) return;
  b.wary = true;
  if (b.state === "patrol" || b.state === "return") awareness(c.world, e, "wary");
}

// Marks the cause as noticed; true the first time this mission, which is when it earns a checking detour.
export function remember(c: Ctx, e: EntityId, b: Brain, cause: MemoryCause): boolean {
  if (!c.spec.memory.causes.includes(cause)) return false;
  makeWary(c, e, b, cause);
  if (b.memo.includes(cause)) return false;
  b.memo.push(cause);
  return true;
}

// Pickups the guard knows from the start of the mission (coins, cans by item id), as id, x, y, floor.
export function recordClues(c: Ctx, b: Brain): void {
  const { world } = c;
  if (c.spec.memory.items.length === 0) return;
  for (const p of world.query(Pickup as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    if (!c.spec.memory.items.includes(world.get(p, Pickup)!.item)) continue;
    const u = unitsOf(world.get(p, Transform)!);
    b.clues.push(p, u.x, u.y, world.get(p, Transform)!.floor);
  }
}

function noticeClue(c: Ctx, e: EntityId, b: Brain, floor: number, near: (x: number, y: number) => boolean): boolean {
  const { world } = c;
  for (let i = 0; i + 3 < b.clues.length; i += 4) {
    const [id, x, y, f] = [b.clues[i]!, b.clues[i + 1]!, b.clues[i + 2]!, b.clues[i + 3]!];
    if (f !== floor || !near(x, y)) continue;
    const there = world.isAlive(id) && world.has(id, Pickup) ? world.get(id, Transform) : undefined;
    const u = there ? unitsOf(there) : undefined;
    if (u && sq(u.x - x) + sq(u.y - y) <= sq(c.spec.memory.movedUnits)) continue;
    b.clues.splice(i, 4);
    const cause: MemoryCause = u ? "moved" : "missing";
    if (!remember(c, e, b, cause)) {
      i -= 4;
      continue;
    }
    if (investigate(c, e, b, x, y)) {
      b.nextSearch = c.spec.memory.detourTicks;
      return true;
    }
    return false;
  }
  return false;
}

// F29: a woken guard radios the nearest other guard, who comes to search where it went down.
export function reportWake(c: Ctx, e: EntityId, x: number, y: number): void {
  const { world } = c;
  const t = world.get(e, Transform)!;
  let best: EntityId | undefined;
  let bestD = Infinity;
  for (const g of world.query(Brain as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    const gt = world.get(g, Transform)!;
    if (g === e || gt.floor !== t.floor || !isAlive(world, g) || world.get(g, Brain)!.down) continue;
    const u = unitsOf(gt);
    const d = sq(u.x - x) + sq(u.y - y);
    if (d < bestD) {
      bestD = d;
      best = g;
    }
  }
  if (best !== undefined) c.bus.emit(NPC_EVENTS.report, { npc: e, to: best, x, y, tick: c.tick } satisfies ReportEvent);
}
