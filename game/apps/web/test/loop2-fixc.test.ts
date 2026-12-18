import { describe, expect, it } from "vitest";
import { CLIENT_BINDINGS, DEFAULT_BINDINGS } from "@llmstealth/input";
import { TAP_TURN_MS, TapTurn } from "../src/facing-rule.ts";
import { FALLBACK_MAX_TILES, planRoute, type Nav, type Pt } from "../src/iso/click-path.ts";
import { BODY_COST, CONE_COST, bodyAhead, dangerGrid, type Watcher } from "../src/iso/route-danger.ts";
import { NearMissTracker, hearingReachTiles } from "../src/iso/noise-ring.ts";
import { frontFloor } from "../src/iso/pick.ts";
import { BarkGate, stageSafeLine } from "../src/bark-gate.ts";
import { FIRST_MINUTE, controlsTable } from "../src/controls-table.ts";

// Loop 2 fixer C: click routes into guards, the long fallback, taps, the bark, the controls list.

// An open W x H floor with blocked tiles and closed doors (an orthogonal side between two tiles).
function floor(W: number, H: number, blocks: [number, number][] = [], doors: [number, number, number, number][] = [], cost?: Float32Array): Nav {
  const b = new Set(blocks.map(([x, y]) => `${x},${y}`));
  const shut = new Set(doors.flatMap(([x, y, dx, dy]) => [`${x},${y},${dx},${dy}`, `${x + dx},${y + dy},${-dx},${-dy}`]));
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !b.has(`${x},${y}`);
  const orth = (x: number, y: number, dx: number, dy: number) => open(x + dx, y + dy) && !shut.has(`${x},${y},${dx},${dy}`);
  return {
    w: W,
    h: H,
    open,
    ...(cost ? { cost: (x: number, y: number) => cost[y * W + x] ?? 1 } : {}),
    door: (x, y, dx, dy) => shut.has(`${x},${y},${dx},${dy}`) && open(x + dx, y + dy),
    step: (x, y, dx, dy) => (dx === 0 || dy === 0 ? orth(x, y, dx, dy) : orth(x, y, dx, 0) && orth(x + dx, y, 0, dy) && orth(x, y, 0, dy) && orth(x, y + dy, dx, 0)),
  };
}

// Densely sampled points of a route, from its start.
function samples(from: Pt, pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  let a = from;
  for (const b of pts) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05));
    for (let k = 0; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
    a = b;
  }
  return out;
}

describe("A* keeps off guards and out of cones (C1)", () => {
  const W = 16;
  const H = 10;
  // A guard in the middle of the room facing +x (toward the click), cone 60 degrees each side, 5 tiles.
  const guard: Watcher = { x: 8.5, y: 4.5, rot: 0, cosHalf: Math.cos(Math.PI / 3), range: 5, body: true };

  it("costs: his tile and a 1-tile ring at BODY_COST, his cone at CONE_COST, behind him free", () => {
    const g = dangerGrid({ w: W, h: H, watchers: [guard] });
    expect(g[4 * W + 8]).toBe(BODY_COST);
    expect(g[5 * W + 9]).toBe(BODY_COST);
    expect(g[4 * W + 12]).toBe(CONE_COST);
    expect(g[4 * W + 5]).toBe(1);
  });

  it("a cone stops at a wall the sim's sight rules block", () => {
    const wall = new Set(["11,4"]);
    const g = dangerGrid({ w: W, h: H, watchers: [guard], sightStep: (x, y, dx, dy) => !wall.has(`${x + dx},${y + dy}`) });
    expect(g[4 * W + 10]).toBe(CONE_COST);
    expect(g[4 * W + 12]).toBe(1);
  });

  it("a route across the room goes round the guard, never within 1 tile, and out of his cone", () => {
    const nav = floor(W, H, [], [], dangerGrid({ w: W, h: H, watchers: [guard] }));
    const from = { x: 1.5, y: 4.5 };
    const r = planRoute(nav, from, { x: 14.5, y: 4.5 })!;
    expect(r.reached).toBe(true);
    for (const p of samples(from, r.waypoints)) expect(Math.hypot(p.x - guard.x, p.y - guard.y)).toBeGreaterThanOrEqual(1.0);
    const plain = planRoute(floor(W, H), from, { x: 14.5, y: 4.5 })!;
    // Without costs the same click walks straight through him.
    expect(samples(from, plain.waypoints).some((p) => Math.hypot(p.x - guard.x, p.y - guard.y) < 0.7)).toBe(true);
  });

  it("smoothing never pulls the route back through the cone it went round", () => {
    const g = dangerGrid({ w: W, h: H, watchers: [guard] });
    const nav = floor(W, H, [], [], g);
    const from = { x: 9.5, y: 0.5 };
    const r = planRoute(nav, from, { x: 9.5, y: 9.5 })!;
    for (const p of samples(from, r.waypoints)) expect(g[Math.floor(p.y) * W + Math.floor(p.x)]).toBeLessThan(BODY_COST);
  });

  it("a guard who steps into the path ahead is caught by the look-ahead; walking away from one is not", () => {
    const path = [{ x: 6, y: 4.5 }, { x: 12, y: 4.5 }];
    expect(bodyAhead({ x: 6, y: 4.5 }, path, [guard], 1.2, 1.0)).toBeUndefined();
    expect(bodyAhead({ x: 7, y: 4.5 }, path.slice(1), [guard], 1.2, 1.0)).toBe(guard);
    expect(bodyAhead({ x: 9.2, y: 4.5 }, [{ x: 12, y: 4.5 }], [guard], 1.2, 1.0)).toBeUndefined();
  });
});

describe("unreachable clicks (C2, C3)", () => {
  it("a stand-in tile near the click is taken; one past FALLBACK_MAX_TILES is refused", () => {
    // A 3x3 block in the middle; a click on its centre is 1.5 tiles from the nearest open floor.
    const blocks: [number, number][] = [];
    for (let y = 4; y <= 6; y++) for (let x = 4; x <= 6; x++) blocks.push([x, y]);
    const nav = floor(12, 12, blocks);
    const near = planRoute(nav, { x: 1.5, y: 5.5 }, { x: 5.5, y: 5.5 })!;
    expect(near.reached).toBe(false);
    expect(Math.hypot(near.waypoints.at(-1)!.x - 5.5, near.waypoints.at(-1)!.y - 5.5)).toBeLessThanOrEqual(FALLBACK_MAX_TILES);
    // A 7x7 block: the centre is 3.5 tiles from open floor.
    const big: [number, number][] = [];
    for (let y = 2; y <= 8; y++) for (let x = 2; x <= 8; x++) big.push([x, y]);
    expect(planRoute(floor(12, 12, big), { x: 0.5, y: 5.5 }, { x: 5.5, y: 5.5 })).toBeUndefined();
  });

  it("a stand-in reached only by a long detour is refused (the passage click that walked him back into Lowell)", () => {
    // A wall at x = 6 with its only gap far down at y = 11; the click lands on a sealed patch just past the wall.
    const blocks: [number, number][] = [];
    for (let y = 0; y <= 10; y++) blocks.push([6, y]);
    for (const [x, y] of [[7, 0], [7, 1], [7, 2], [8, 0], [8, 1], [8, 2]] as const) blocks.push([x, y]);
    const nav = floor(12, 12, blocks);
    const click = { x: 7.2, y: 1.5 };
    // From the near side the stand-in (5, 1) is 1.7 tiles from the click and a straight 2-tile walk: taken.
    expect(planRoute(nav, { x: 5.5, y: 3.5 }, click)!.waypoints.at(-1)).toEqual({ x: 5.5, y: 1.5 });
    // From the far side the same stand-in is 5 tiles away in a line and about 17 by the gap: refused, no walk.
    expect(planRoute(nav, { x: 9.5, y: 4.5 }, click)).toBeUndefined();
  });

  it("a click behind a closed door walks to the door and stops there, naming it", () => {
    // Two rooms split at x = 6, joined only by a door between (5, 4) and (6, 4).
    const blocks: [number, number][] = [];
    for (let y = 0; y < 10; y++) if (y !== 4) blocks.push([6, y]);
    const nav = floor(14, 10, blocks, [[5, 4, 1, 0]]);
    const r = planRoute(nav, { x: 1.5, y: 1.5 }, { x: 11.5, y: 7.5 })!;
    expect(r.reached).toBe(false);
    expect(r.door).toEqual({ x: 5, y: 4, dx: 1, dy: 0 });
    const end = r.waypoints.at(-1)!;
    expect(Math.floor(end.x)).toBe(5);
    expect(Math.floor(end.y)).toBe(4);
    expect(end.x).toBeGreaterThan(5.5);
  });

  it("a click just past a locked door stops at the door when the open way round is far longer, not when it is short", () => {
    // A wall at x = 6 with a door at y = 1 and a gap at the far end (y = 19).
    const blocks: [number, number][] = [];
    for (let y = 0; y < 19; y++) if (y !== 1) blocks.push([6, y]);
    const nav = floor(14, 20, blocks, [[5, 1, 1, 0]]);
    const far = planRoute(nav, { x: 4.5, y: 1.5 }, { x: 8.5, y: 1.5 })!;
    expect(far.door).toEqual({ x: 5, y: 1, dx: 1, dy: 0 });
    const near = planRoute(nav, { x: 4.5, y: 17.5 }, { x: 8.5, y: 17.5 })!;
    expect(near.reached).toBe(true);
    expect(near.door).toBeUndefined();
  });

  it("a click on a wall top resolves to the open floor in front of it (toward the camera)", () => {
    const open = (x: number, y: number) => !(x >= 4 && x <= 5 && y >= 4 && y <= 5);
    const p = frontFloor({ x: 4.6, y: 4.6 }, open)!;
    expect(open(Math.floor(p.x), Math.floor(p.y))).toBe(true);
    // The camera sits toward +x +y, so the floor in front is on that side.
    expect(p.x + p.y).toBeGreaterThan(4.6 + 4.6);
    expect(frontFloor({ x: 1.5, y: 1.5 }, open)).toEqual({ x: 1.5, y: 1.5 });
  });
});

describe("tap = turn in place (C6)", () => {
  it("from a standstill, a tap that asks for a reversal never lets the step through", () => {
    const t = new TapTurn();
    const down = 1000;
    for (const now of [1010, 1060, 1110]) expect(t.allow(true, true, 180, down, now)).toBe(false);
    // Key up at 1120: the next tick sees no move.
    expect(t.allow(false, true, 0, down, 1160)).toBe(true);
  });

  it("a held key walks once TAP_TURN_MS has passed; a small turn or a move already under way walks at once", () => {
    const t = new TapTurn();
    expect(t.allow(true, true, 180, 1000, 1010)).toBe(false);
    expect(t.allow(true, true, 180, 1000, 1000 + TAP_TURN_MS)).toBe(true);
    expect(t.allow(true, false, 180, 1000, 1200)).toBe(true);
    const u = new TapTurn();
    expect(u.allow(true, true, 30, 2000, 2005)).toBe(true);
    const v = new TapTurn();
    expect(v.allow(true, false, 180, 3000, 3005)).toBe(true);
  });
});

describe("the bark (C9)", () => {
  it("a wary guard's line never claims he sees you, and a line that says both says neither", () => {
    expect(stageSafeLine("Lowell: Who's there? I can see you. I can't see you.", 1)).toBe("Lowell: Who's there?");
    expect(stageSafeLine("Lowell: Who's there? I can see you. I can't see you.", 2)).toBe("Lowell: Who's there?");
    expect(stageSafeLine("Sable: I see you!", 2)).toBe("Sable: I see you!");
    expect(stageSafeLine("Sable: I see you!", 1)).toBeUndefined();
    expect(stageSafeLine("Sable: Stand where I can see you. Then you sign.", 0)).toBe("Sable: Stand where I can see you. Then you sign.");
  });

  it("one bark per stage change: a same or lower stage inside 3 s is dropped, a rise passes", () => {
    const g = new BarkGate();
    expect(g.allow(7, 1, 10)).toBe(true);
    expect(g.allow(7, 1, 11)).toBe(false);
    expect(g.allow(7, 0, 12)).toBe(false);
    expect(g.allow(7, 2, 12.5)).toBe(true);
    expect(g.allow(7, 1, 14)).toBe(false);
    expect(g.allow(7, 1, 15.6)).toBe(true);
    // Another guard is his own speaker.
    expect(g.allow(8, 1, 15.7)).toBe(true);
  });
});

describe("stealth feedback (C4)", () => {
  it("the ring is the sim's hearing reach: a walk 1.56 tiles on tile, 0.94 on carpet; a crouch none", () => {
    expect(hearingReachTiles(400, 1000, 256)).toBeCloseTo(1.5625, 4);
    expect(hearingReachTiles(240, 1000, 256)).toBeCloseTo(0.9375, 4);
    expect(hearingReachTiles(0, 1000, 256)).toBe(0);
  });

  it("a near miss is a meter that rose past suspicious and drained without a spot", () => {
    const t = new NearMissTracker();
    expect(t.update([{ id: 1, meter: 0.5, stage: "suspicious" }])).toEqual([]);
    expect(t.update([{ id: 1, meter: 0, stage: "unaware" }])).toEqual([1]);
    t.update([{ id: 2, meter: 1, stage: "spotted" }]);
    expect(t.update([{ id: 2, meter: 0, stage: "unaware" }])).toEqual([]);
    t.update([{ id: 3, meter: 0.1, stage: "curious" }]);
    expect(t.update([{ id: 3, meter: 0, stage: "unaware" }])).toEqual([]);
  });
});

describe("the controls list matches the bindings (C7, C8)", () => {
  const rows = controlsTable();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const action: Record<string, string[]> = {
    run: DEFAULT_BINDINGS.keys.run!,
    crouch: DEFAULT_BINDINGS.keys.crouch!,
    interact: DEFAULT_BINDINGS.keys.interact!,
    sneak: DEFAULT_BINDINGS.keys.sneak!,
    kill: DEFAULT_BINDINGS.keys.takedown!,
    pause: DEFAULT_BINDINGS.keys.pause!,
    throw: [...DEFAULT_BINDINGS.keys.gadget!, "KeyG"],
    overview: CLIENT_BINDINGS.overview.keys,
    routeGhost: CLIENT_BINDINGS.routeGhost.keys,
    wait: CLIENT_BINDINGS.wait.keys,
    rewind: CLIENT_BINDINGS.rewind.keys,
    mute: CLIENT_BINDINGS.mute.keys,
    photo: CLIENT_BINDINGS.photo.keys,
    help: CLIENT_BINDINGS.help.keys,
  };

  it("every listed key is the key that action is bound to", () => {
    for (const [id, keys] of Object.entries(action)) expect(byId.get(id)?.keys).toEqual(keys);
    expect(byId.get("walkTo")?.keys).toEqual(["mouse.left"]);
    expect(byId.get("cancel")?.keys).toEqual([...CLIENT_BINDINGS.cancel.keys, "mouse.right"]);
  });

  it("the basics are click, WASD, Shift, C and E; the mouse never aims; steer is 2D only", () => {
    expect(rows.filter((r) => r.section === "basic").map((r) => r.id)).toEqual(["walkTo", "move", "run", "crouch", "interact", "overview"]);
    expect(rows.some((r) => /aim/i.test(r.label))).toBe(false);
    expect(byId.has("steer")).toBe(false);
    expect(controlsTable(DEFAULT_BINDINGS, CLIENT_BINDINGS, "2d").some((r) => r.id === "steer")).toBe(true);
    expect([...FIRST_MINUTE]).toEqual(["walkTo", "run", "crouch", "interact"]);
  });
});
