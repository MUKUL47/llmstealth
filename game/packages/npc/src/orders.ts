import { UNITS_PER_TILE, headingOf, tileToUnits, type EntityId, type World } from "@llmstealth/core";
import { Health, Mover, Switch, Transform } from "@llmstealth/gameplay-base";
import { Brain, NPC_EVENTS, enter, startLook, stop, type Ctx, type NpcUseEvent } from "./brain.js";
import { isAlive, sq, standTile, tileOfUnits } from "./common.js";
import type { Tile } from "./path.js";
import { checkContainer } from "./search.js";

// The director's order port (packages/director README, types.ts). The shapes are repeated here, structurally equal,
// so npc needs no dependency on director. Points are in units (256 per tile).
export interface OrderPoint {
  x: number;
  y: number;
}
export type OrderTask =
  | { kind: "post"; x: number; y: number; face: OrderPoint; hurry?: boolean }
  | { kind: "hold"; x: number; y: number }
  | { kind: "sweep"; room: string; points: OrderPoint[] }
  | { kind: "restore"; target: EntityId; x: number; y: number }
  | { kind: "check"; room: string; targets: EntityId[] };
export type OrderStatus = "working" | "done" | "interrupted" | "idle" | "down";
export interface NpcOrderPort {
  assign(world: World, guard: EntityId, task: OrderTask, tick: number): boolean;
  release(world: World, guard: EntityId): void;
  status(world: World, guard: EntityId): OrderStatus;
}

export const ORDER_KINDS = ["post", "hold", "sweep", "restore", "check"] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];
// The stored part of the status; "down" is read off the guard, and "interrupted" reads as "idle" once it is calm.
export const ORDER_STATUSES = ["idle", "working", "done", "interrupted"] as const;
export type OrderState = (typeof ORDER_STATUSES)[number];

const BUSY = new Set(["chase", "detain"]);
const RESTORE_REACH = 2 * UNITS_PER_TILE;

// world-rules' fuse component, read by id so npc does not depend on world-rules.
function fuseOf(world: World, box: EntityId): { checkFirst?: EntityId; fixer?: EntityId } | undefined {
  const t = world.componentType("fuse");
  return t && world.isAlive(box) && world.has(box, t) ? (world.get(box, t) as { checkFirst?: EntityId; fixer?: EntityId }) : undefined;
}

// The order is a goal for the guard's route states (patrol, return): curious glances come and go over it, while
// noises, doors, lights, radio calls and reports are ignored (brain, reactions, stimulus check `order`).
export const npcOrderPort: NpcOrderPort = {
  assign(world, guard, task) {
    const b = world.isAlive(guard) ? world.get(guard, Brain) : undefined;
    if (!b || b.down || !isAlive(world, guard) || BUSY.has(b.state)) return false;
    const pts: number[] = [];
    const ids: number[] = [];
    let face = 0;
    delete b.orderHurry;
    switch (task.kind) {
      case "post":
        pts.push(task.x, task.y);
        face = headingOf(task.face.x - task.x, task.face.y - task.y);
        if (task.hurry) b.orderHurry = true;
        break;
      case "hold":
        pts.push(task.x, task.y);
        break;
      case "sweep":
        for (const p of task.points) pts.push(p.x, p.y);
        break;
      case "restore": {
        const fuse = fuseOf(world, task.target);
        // The rota names who fixes this box; anyone else turns the order down.
        if (fuse?.fixer && fuse.fixer !== guard && world.isAlive(fuse.fixer) && isAlive(world, fuse.fixer)) return false;
        const first = fuse?.checkFirst && world.isAlive(fuse.checkFirst) ? world.get(fuse.checkFirst, Transform) : undefined;
        if (first) {
          pts.push(tileToUnits(first.x), tileToUnits(first.y));
          ids.push(fuse!.checkFirst!);
        }
        pts.push(task.x, task.y);
        ids.push(task.target);
        break;
      }
      case "check":
        for (const k of task.targets) {
          const kt = world.isAlive(k) ? world.get(k, Transform) : undefined;
          if (!kt) continue;
          pts.push(tileToUnits(kt.x), tileToUnits(kt.y));
          ids.push(k);
        }
        break;
    }
    if (pts.length === 0) return false;
    b.order = task.kind;
    b.orderStatus = "working";
    b.orderPts = pts;
    b.orderIds = ids;
    b.orderFace = face;
    b.orderStep = -1;
    return true;
  },
  release(world, guard) {
    const b = world.isAlive(guard) ? world.get(guard, Brain) : undefined;
    if (!b) return;
    clearOrder(b);
    b.orderStatus = "idle";
    // Back to the route from wherever the order left it; the brain plans the walk.
    b.goal = false;
    b.path = [];
    b.hold = 0;
  },
  status(world, guard) {
    const b = world.isAlive(guard) ? world.get(guard, Brain) : undefined;
    const h = b ? world.get(guard, Health) : undefined;
    if (!b || b.down || (h && h.state !== "alive")) return "down";
    if (b.orderStatus === "interrupted" && (b.state === "patrol" || b.state === "return")) return "idle";
    return b.orderStatus;
  },
};

function clearOrder(b: Brain): void {
  b.order = "";
  b.orderPts = [];
  b.orderIds = [];
  b.orderFace = 0;
  b.orderStep = 0;
  delete b.orderHurry;
}

export function interruptOrder(b: Brain): void {
  clearOrder(b);
  b.orderStatus = "interrupted";
}

// First tick of a new order: drop whatever the guard was doing (a look, an investigation) and walk the order.
export function startOrder(c: Ctx, e: EntityId, b: Brain): void {
  b.orderStep = 0;
  if (b.state === "patrol" || b.state === "return") {
    b.goal = false;
    b.path = [];
    b.hold = 0;
    b.working = false;
  } else enter(c, e, b, "return");
}

const tileOf = (b: Brain): Tile => tileOfUnits(b.orderPts[2 * b.orderStep]!, b.orderPts[2 * b.orderStep + 1]!);

export function orderGoal(c: Ctx, e: EntityId, b: Brain, here: Tile): Tile | undefined {
  if (b.orderStatus === "working" && b.order === "restore" && 2 * b.orderStep >= b.orderPts.length) {
    const target = b.orderIds[b.orderIds.length - 1]!;
    if (c.world.isAlive(target)) c.bus.emit(NPC_EVENTS.use, { npc: e, target, verb: c.world.has(target, Switch) ? "switch" : "restore", tick: c.tick } satisfies NpcUseEvent);
    b.orderStatus = "done";
    return undefined;
  }
  if (b.orderStatus !== "working" || 2 * b.orderStep >= b.orderPts.length) return undefined;
  const t = c.world.get(e, Transform)!;
  const at = tileOf(b);
  // Fuse boxes, switches and containers are solid: stand beside them.
  const goal = b.order === "restore" || b.order === "check" ? standTile(c.pf, t.floor, at, here) : at;
  if (!goal) {
    b.orderStep++;
    return undefined;
  }
  if (goal.x === here.x && goal.y === here.y) {
    orderArrive(c, e, b, c.world.get(e, Mover)!);
    return undefined;
  }
  return goal;
}

export function orderArrive(c: Ctx, e: EntityId, b: Brain, m: Mover): void {
  stop(m);
  b.goal = false;
  b.path = [];
  if (b.orderStatus !== "working") return;
  const t = c.world.get(e, Transform)!;
  const toward = (x: number, y: number) => headingOf(x - tileToUnits(t.x), y - tileToUnits(t.y));
  switch (b.order) {
    case "post":
      startLook(c, b, b.orderFace);
      return;
    case "hold":
      startLook(c, b, m.heading);
      return;
    case "sweep":
      startLook(c, b, m.heading);
      if (2 * ++b.orderStep >= b.orderPts.length) b.orderStatus = "done";
      return;
    case "restore": {
      if (2 * (b.orderStep + 1) < b.orderPts.length) {
        // The panel the crew believes in (fuse.checkFirst): a look round, then on to the real box.
        b.orderStep++;
        startLook(c, b, m.heading);
        return;
      }
      const target = b.orderIds[b.orderStep]!;
      const tt = c.world.isAlive(target) ? c.world.get(target, Transform) : undefined;
      // arrive() also runs when no path was found: a fix only happens within reach of the box (critic round 3 L3-5).
      if (!tt || sq(tileToUnits(tt.x) - tileToUnits(t.x)) + sq(tileToUnits(tt.y) - tileToUnits(t.y)) > sq(RESTORE_REACH)) {
        b.orderStatus = "interrupted";
        return;
      }
      // Rewiring takes time at the box (distractions.json power_cut reset.ticks); orderGoal fixes it once the hold ends.
      b.orderStep++;
      b.hold = c.world.has(target, Switch) ? 0 : Math.max(0, c.env.stimuli?.["power_cut"]?.reset.ticks ?? 0);
      b.sweep = false;
      b.holdHeading = headingOf(tileToUnits(tt.x) - tileToUnits(t.x), tileToUnits(tt.y) - tileToUnits(t.y));
      return;
    }
    case "check": {
      const k = b.orderIds[b.orderStep]!;
      const kx = b.orderPts[2 * b.orderStep]!;
      const ky = b.orderPts[2 * b.orderStep + 1]!;
      b.orderStep++;
      if (checkContainer(c, e, b, k)) {
        clearOrder(b);
        b.orderStatus = "done";
        return;
      }
      startLook(c, b, toward(kx, ky));
      if (2 * b.orderStep >= b.orderPts.length) b.orderStatus = "done";
      return;
    }
  }
}

