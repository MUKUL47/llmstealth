import { byId, distSq, type EntityId } from "@llmstealth/core";
import { checkOption } from "./validate.js";
import type { DirectorWorld, GuardView, OptionKind, OrderOption, Point, RoomView, TriggerHit, TriggerKind } from "./types.js";

export interface ShortlistInput {
  view: DirectorWorld;
  hit: TriggerHit;
  // Tags already held by a running order, and the guards holding one.
  takenTags: ReadonlySet<string>;
  ordered: ReadonlySet<EntityId>;
}

// Per trigger, the order kinds worth offering, best first. Hold is not listed: it is always appended last.
export const PRIORITY: Readonly<Record<TriggerKind, readonly OptionKind[]>> = {
  body_found: ["pair_sweep", "search", "check_containers", "restore", "post_objective", "post_exit"],
  guard_missing: ["search", "check_containers", "pair_sweep", "post_objective", "post_exit", "restore"],
  power_out: ["restore", "post_objective", "pair_sweep", "post_exit", "search"],
  door_left_open: ["search", "post_exit", "post_objective", "pair_sweep"],
  disguise_suspected: ["post_exit", "post_objective", "pair_sweep", "search"],
};

export const SHORTLIST_MAX = 4;

const byIdNum = (a: { id: EntityId }, b: { id: EntityId }) => a.id - b.id;

function free(inp: ShortlistInput, exclude: readonly EntityId[]): GuardView[] {
  return inp.view
    .guards()
    .filter((g) => !g.down && !g.seeing && !exclude.includes(g.id))
    .sort(byIdNum);
}

// Prefer guards without an order, then the nearest; ties by id so the pick never depends on iteration order.
function nearest(inp: ShortlistInput, p: Point, n: number, exclude: readonly EntityId[] = []): GuardView[] {
  return free(inp, exclude)
    .map((g) => ({ g, busy: inp.ordered.has(g.id) ? 1 : 0, d: distSq(g.x, g.y, p.x, p.y) }))
    .sort((a, b) => a.busy - b.busy || a.d - b.d || a.g.id - b.g.id)
    .slice(0, n)
    .map((x) => x.g);
}

const roomOf = (inp: ShortlistInput, id: string): RoomView | undefined => inp.view.rooms().find((r) => r.id === id);

function sitesNearest<T extends Point>(list: T[], p: Point): T[] {
  return [...list].sort((a, b) => distSq(a.x, a.y, p.x, p.y) - distSq(b.x, b.y, p.x, p.y) || a.x - b.x || a.y - b.y);
}

type Builder = (inp: ShortlistInput, alert: number) => Omit<OrderOption, "id"> | undefined;

const BUILDERS: Readonly<Record<Exclude<OptionKind, "hold">, Builder>> = {
  restore(inp) {
    const src = sitesNearest(inp.view.powerOff(), inp.hit.at)[0];
    if (!src) return undefined;
    const g = nearest(inp, src, 1)[0];
    if (!g) return undefined;
    return { kind: "restore", tag: `restore:${src.id}`, text: `${g.name} restores the power in the ${src.room}`, assignments: [{ guard: g.id, task: { kind: "restore", target: src.id, x: src.x, y: src.y } }] };
  },
  post_exit(inp) {
    const ex = sitesNearest(inp.view.exits(), inp.hit.at).find((e) => !inp.takenTags.has(`post:${e.id}`));
    if (!ex) return undefined;
    const g = nearest(inp, ex, 1)[0];
    if (!g) return undefined;
    const face = roomOf(inp, ex.room)?.centre ?? inp.hit.at;
    return { kind: "post_exit", tag: `post:${ex.id}`, text: `${g.name} posts at the exit in the ${ex.room}`, assignments: [{ guard: g.id, task: { kind: "post", x: ex.x, y: ex.y, face } }] };
  },
  post_objective(inp) {
    const ob = sitesNearest(inp.view.objectives(), inp.hit.at).find((o) => !inp.takenTags.has(`post:${o.id}`));
    if (!ob) return undefined;
    const g = nearest(inp, ob, 1)[0];
    if (!g) return undefined;
    const face = roomOf(inp, ob.room)?.centre ?? inp.hit.at;
    return { kind: "post_objective", tag: `post:${ob.id}`, text: `${g.name} posts at the objective in the ${ob.room}`, assignments: [{ guard: g.id, task: { kind: "post", x: ob.x, y: ob.y, face } }] };
  },
  // With guards already chasing, the pair sweeps toward the objective; otherwise the hub next to where it happened.
  pair_sweep(inp, alert) {
    const here = roomOf(inp, inp.hit.room);
    let target: RoomView | undefined;
    const ob = sitesNearest(inp.view.objectives(), inp.hit.at)[0];
    if (alert >= 2 && ob) target = roomOf(inp, ob.room);
    if (!target && here) {
      target = here.neighbours
        .map((n) => roomOf(inp, n))
        .filter((r): r is RoomView => !!r)
        .sort((a, b) => b.neighbours.length - a.neighbours.length || (a.id < b.id ? -1 : 1))[0];
    }
    if (!target || target.sweep.length === 0 || inp.takenTags.has(`sweep:${target.id}`)) return undefined;
    const pair = nearest(inp, target.centre, 2);
    if (pair.length < 2) return undefined;
    const [a, b] = pair as [GuardView, GuardView];
    // Opposite directions, so the room is covered from both ends.
    return {
      kind: "pair_sweep",
      tag: `sweep:${target.id}`,
      text: `${a.name} and ${b.name} sweep the ${target.id} together`,
      assignments: [
        { guard: a.id, task: { kind: "sweep", room: target.id, points: [...target.sweep] } },
        { guard: b.id, task: { kind: "sweep", room: target.id, points: [...target.sweep].reverse() } },
      ],
    };
  },
  search(inp) {
    const here = roomOf(inp, inp.hit.room);
    if (!here) return undefined;
    const occupied = (r: string) => inp.view.guards().some((g) => !g.down && g.room === r);
    const name = [...here.neighbours].sort(byId).find((r) => !occupied(r)) ?? here.id;
    const room = roomOf(inp, name);
    if (!room || room.sweep.length === 0 || inp.takenTags.has(`sweep:${room.id}`)) return undefined;
    const g = nearest(inp, room.centre, 1, inp.hit.finder ? [inp.hit.finder] : [])[0];
    if (!g) return undefined;
    return { kind: "search", tag: `sweep:${room.id}`, text: `${g.name} searches the ${room.id}`, assignments: [{ guard: g.id, task: { kind: "sweep", room: room.id, points: [...room.sweep] } }] };
  },
  check_containers(inp) {
    const rooms = inp.view
      .rooms()
      .filter((r) => r.containers.length > 0 && !inp.takenTags.has(`check:${r.id}`))
      .sort((a, b) => distSq(a.centre.x, a.centre.y, inp.hit.at.x, inp.hit.at.y) - distSq(b.centre.x, b.centre.y, inp.hit.at.x, inp.hit.at.y) || (a.id < b.id ? -1 : 1));
    const room = rooms[0];
    if (!room) return undefined;
    const g = nearest(inp, room.centre, 1)[0];
    if (!g) return undefined;
    return { kind: "check_containers", tag: `check:${room.id}`, text: `${g.name} checks the containers in the ${room.id}`, assignments: [{ guard: g.id, task: { kind: "check", room: room.id, targets: [...room.containers].sort((a, b) => a - b) } }] };
  },
};

export function holdOption(inp: ShortlistInput): Omit<OrderOption, "id"> {
  const gs = free(inp, []).filter((g) => !inp.ordered.has(g.id));
  return { kind: "hold", tag: "hold", text: "everyone holds position for 30 s and radios in", assignments: gs.map((g) => ({ guard: g.id, task: { kind: "hold", x: g.x, y: g.y } })) };
}

export function buildShortlist(inp: ShortlistInput): OrderOption[] {
  let pri: readonly OptionKind[] = PRIORITY[inp.hit.kind];
  const alert = inp.view.guards().filter((g) => !g.down && g.state === "alert").length;
  // With most guards already chasing, more chasing adds nothing; positional moves change the plan instead.
  if (alert >= 2) pri = [...new Set<OptionKind>([pri[0]!, "post_objective", "post_exit", "pair_sweep", ...pri])];
  const out: Omit<OrderOption, "id">[] = [];
  for (const k of pri) {
    if (out.length >= SHORTLIST_MAX - 1) break;
    if (k === "hold") continue;
    const o = BUILDERS[k](inp, alert);
    if (o && !checkOption(inp.view, o, inp.takenTags)) out.push(o);
  }
  out.push(holdOption(inp));
  return out.map((o, i) => ({ id: `o${i + 1}`, ...o }));
}
