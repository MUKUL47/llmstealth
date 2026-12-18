import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, stateHash, type ComponentType, type EntityId, type GameEvent } from "@llmstealth/core";
import { Health, Light, Role, Solid, Transform, actorsPlugin, basePlugin, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
// Config files only: senses does not depend on these packages, and the rest of them need not compile for this test.
import { DEFAULT_ACTIONS_CONFIG } from "../../actions/src/config.ts";
import { DEFAULT_COMBAT_CONFIG } from "../../combat/src/config.ts";
import { GUARD_SPEC } from "../../npc/src/spec.ts";
import { Observer, bindSurfaces, createHearingPlugin, createSensesPlugin, detectionOf, observerBlind, surfaceFactor, type DetectionConfig, type HideSeenEvent, type LostTrackEvent, type NoiseEvent, type ObserverKind } from "../src/index.ts";

const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;
const h = cfg.hearing!;
const U = 256;
const centre = (t: number) => t * U + U / 2;

// Stand-ins for components other packages own, found by id.
const Hidden: ComponentType<{ container: number }> = { id: "hidden", defaults: () => ({ container: 0 }), schema: { container: { kind: "number", int: true, min: 0 } } };
const Action: ComponentType<{ mode: string }> = { id: "action", defaults: () => ({ mode: "walk" }), schema: { mode: { kind: "string" } } };

function rig() {
  const w = new World(3);
  const sched = new Scheduler(w);
  const pm = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem: (s, order) => sched.addSystem(s, order) });
  const r = pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createHearingPlugin(cfg)]);
  expect(r.ok, JSON.stringify(r)).toBe(true);
  w.register(Hidden as ComponentType<unknown>);
  w.register(Action as ComponentType<unknown>);
  const events: GameEvent[] = [];
  sched.bus.on("*", (e) => events.push(e));
  const of = <P>(type: string) => events.filter((e) => e.type === type).map((e) => e.payload as P);
  return { w, sched, events, of, bind: () => bindOccupancy(w, { size: { w: 40, h: 24 }, floors: [{ id: 0, blocks: [] }] }) };
}

function addObserver(w: World, kind: ObserverKind, ux: number, uy: number, rot: number): EntityId {
  const e = w.create();
  w.add(e, Transform, { x: ux / U, y: uy / U, floor: 0, rot });
  const o = cfg.observers[kind];
  w.add(e, Observer, { kind, cosHalf: o.cosHalf, range: o.rangeUnits, active: true });
  w.add(e, Health);
  return e;
}

function addPlayer(w: World, ux: number, uy: number, mode = "walk"): EntityId {
  const e = w.create();
  w.add(e, Transform, { x: ux / U, y: uy / U, floor: 0, rot: 0 });
  w.add(e, Role, { kind: "player" });
  w.add(e, Solid, { blocks: "move", shape: "circle", radius: 90 });
  w.add(e, Action, { mode });
  return e;
}

// A guard 2 tiles west of a lit player, facing it.
function facing() {
  const r = rig();
  const lamp = r.w.create();
  r.w.add(lamp, Transform, { x: 12, y: 12, floor: 0, rot: 0 });
  r.w.add(lamp, Light, { radius: 768, intensity: 90 });
  const obs = addObserver(r.w, "guard", centre(10), centre(12), 0);
  const player = addPlayer(r.w, centre(12), centre(12));
  r.bind();
  return { ...r, obs, player };
}

describe("knocked-out observers (F4)", () => {
  it("a KO'd observer never raises any meter, by sight or by sound", () => {
    const r = facing();
    r.w.get(r.obs, Health)!.state = "knockedOut";
    r.sched.step();
    for (let i = 0; i < 40; i++) {
      r.sched.bus.emit<NoiseEvent>("noise", { x: centre(11), y: centre(12), source: "pistol" });
      r.w.get(r.player, Transform)!.x += 31 / U;
      r.sched.step();
    }
    expect(observerBlind(r.w, r.obs)).toBe(true);
    expect(detectionOf(cfg, r.w, r.obs)).toMatchObject({ meter: 0, inSight: false });
    expect(r.events.filter((e) => (e.payload as { observer?: number }).observer === r.obs)).toEqual([]);
  });

  it("going down clears a meter that was already filling", () => {
    const r = facing();
    r.sched.run(5);
    expect(detectionOf(cfg, r.w, r.obs)!.meter).toBeGreaterThan(0);
    r.w.get(r.obs, Health)!.state = "knockedOut";
    r.sched.run(3);
    expect(detectionOf(cfg, r.w, r.obs)).toMatchObject({ meter: 0, inSight: false });
  });
});

describe("escape window (F2)", () => {
  it("out of sight for loseTrackTicks after a spot: lost_track at the last seen point, meter to afterLoseTrack, searching", () => {
    const r = facing();
    r.sched.run(40);
    expect(r.of("spot")).toHaveLength(1);
    const seenAt = { x: centre(12), y: centre(12) };
    r.w.get(r.player, Transform)!.x = 2.5;
    r.w.get(r.player, Transform)!.y = 2.5;
    const g = cfg.observers.guard;
    r.sched.run(g.loseTrackTicks - 1);
    expect(r.of("lost_track")).toEqual([]);
    r.sched.step();
    expect(r.of<LostTrackEvent>("lost_track")).toEqual([{ observer: r.obs, target: r.player, ...seenAt, tick: expect.any(Number) }]);
    expect(detectionOf(cfg, r.w, r.obs)!.meter).toBe(g.afterLoseTrack);
    // The data: a guard gives up the hunt after 2 s out of sight (loop 3 S5; was 1 s).
    expect(g.loseTrackTicks).toBe(40);
  });

  it("hiding unseen while hunted works: no hide_seen, and the hunt ends in lost_track", () => {
    const r = facing();
    r.sched.run(40);
    // Out of sight first (behind the guard, past his 6-tile track), then into a container.
    r.w.get(r.player, Transform)!.x = 2.5;
    r.sched.step();
    r.w.add(r.player, Hidden, { container: 99 });
    r.sched.run(cfg.observers.guard.loseTrackTicks);
    expect(r.of("hide_seen")).toEqual([]);
    expect(r.of("lost_track")).toHaveLength(1);
  });

  // Loop 3 S5: a chased runner lost the guard at 3-4 tiles only by reaching a dark yard.
  it("a spotted target stays in sight within trackUnits in the dark and behind his back, until a wall breaks the line", () => {
    const r = facing();
    r.sched.run(40);
    expect(r.of("spot")).toHaveLength(1);
    const g = cfg.observers.guard;
    expect(g.trackUnits).toBe(6 * U);
    // 5 tiles behind him, far from the lamp: out of his cone and past his dark range.
    r.w.get(r.player, Transform)!.x = 5.5;
    r.sched.run(g.loseTrackTicks + 5);
    expect(r.of("lost_sight")).toEqual([]);
    expect(detectionOf(cfg, r.w, r.obs)!.inSight).toBe(true);
    // Past the track: the line is not enough.
    r.w.get(r.player, Transform)!.x = 3.5;
    r.sched.run(g.loseTrackTicks);
    expect(r.of("lost_track")).toHaveLength(1);
  });

  it("a wall breaks the track at any distance", () => {
    const r = rig();
    const obs = addObserver(r.w, "guard", centre(10), centre(12), 0);
    const player = addPlayer(r.w, centre(11), centre(12));
    const lamp = r.w.create();
    r.w.add(lamp, Transform, { x: 12, y: 12, floor: 0, rot: 0 });
    r.w.add(lamp, Light, { radius: 768, intensity: 90 });
    bindOccupancy(r.w, { size: { w: 40, h: 24 }, floors: [{ id: 0, blocks: [{ x: 12, y: 10, w: 1, h: 5 }] }] });
    r.sched.run(40);
    expect(r.of("spot")).toHaveLength(1);
    // Two tiles away, behind the wall column.
    r.w.get(player, Transform)!.x = 13.5;
    r.sched.run(cfg.observers.guard.loseTrackTicks + 1);
    expect(r.of<LostTrackEvent>("lost_track").map((e) => e.observer)).toEqual([obs]);
  });

  it("hiding in sight of an observer emits hide_seen with the spot and the container", () => {
    const r = facing();
    r.sched.run(40);
    r.w.add(r.player, Hidden, { container: 99 });
    r.sched.run(3);
    expect(r.of<HideSeenEvent>("hide_seen")).toEqual([{ observer: r.obs, target: r.player, container: 99, x: centre(12), y: centre(12), meter: cfg.units.meterMax, tick: expect.any(Number) }]);
  });
});

describe("gaits against a walking guard (F3a)", () => {
  // Guard walks east along row 12 at its walk speed; the player follows from 2 tiles behind.
  function follow(mode: "sneak" | "crouch" | "walk", ticks: number) {
    const r = rig();
    const speed = DEFAULT_ACTIONS_CONFIG.move.speeds[mode];
    const guard = addObserver(r.w, "guard", centre(6), centre(12), 0);
    const player = addPlayer(r.w, centre(4), centre(12), mode);
    r.bind();
    let closest = Infinity;
    for (let i = 0; i < ticks; i++) {
      r.w.get(guard, Transform)!.x += GUARD_SPEC.walkSpeed / U;
      r.w.get(player, Transform)!.x += speed / U;
      r.sched.step();
      closest = Math.min(closest, Math.round((r.w.get(guard, Transform)!.x - r.w.get(player, Transform)!.x) * U));
    }
    return { closest, heard: r.of("heard") };
  }

  it("the sneak is faster than a guard's walk and the crouch is not", () => {
    expect(DEFAULT_ACTIONS_CONFIG.move.speeds.sneak).toBeGreaterThan(GUARD_SPEC.walkSpeed);
    expect(DEFAULT_ACTIONS_CONFIG.move.speeds.crouch).toBeLessThan(GUARD_SPEC.walkSpeed);
    expect(cfg.stance!.sneakSpeed).toBe(DEFAULT_ACTIONS_CONFIG.move.speeds.sneak);
  });

  it("sneaking closes from 2 tiles to the takedown reach behind a walking guard, unheard", () => {
    const reach = DEFAULT_COMBAT_CONFIG.takedown.reach;
    const ticks = Math.ceil((2 * U - reach) / (DEFAULT_ACTIONS_CONFIG.move.speeds.sneak - GUARD_SPEC.walkSpeed)) + 1;
    const s = follow("sneak", ticks);
    expect(s.closest).toBeLessThanOrEqual(reach);
    expect(s.heard).toEqual([]);
  });

  // Critic round 3 G3-5 and loop 2 S2: stalking into reach is a sneak's job, so a walk is heard there on every floor.
  it("at the takedown reach a walk is heard on every surface, a sneak on none", () => {
    const reach = DEFAULT_COMBAT_CONFIG.takedown.reach;
    const on = (id: string, surface: string) => {
      const s = h.sources[id]!;
      return Math.max(Math.trunc((s.radius * h.surfaces!.factor[surface]!) / 1000), s.minRadius ?? 0);
    };
    for (const surface of Object.keys(h.surfaces!.factor)) {
      expect(on("footstep.walk", surface), `walk on ${surface}`).toBeGreaterThanOrEqual(reach);
      expect(on("footstep.sneak", surface), `sneak on ${surface}`).toBeLessThan(reach);
    }
  });
});

describe("surfaces", () => {
  it("multiplies footstep reach by the floor: carpet 0.6, tile 1.0, raised and metal 1.4; kinds map to surfaces", () => {
    expect(surfaceFactor(h.surfaces, "carpet")).toBe(600);
    expect(surfaceFactor(h.surfaces, "tile")).toBe(1000);
    expect(surfaceFactor(h.surfaces, "raised")).toBe(1400);
    expect(surfaceFactor(h.surfaces, "metal")).toBe(1400);
    expect(surfaceFactor(h.surfaces, "office")).toBe(600);
    expect(surfaceFactor(h.surfaces, "stairwell")).toBe(1400);
    expect(surfaceFactor(h.surfaces, undefined)).toBe(1000);
    expect(surfaceFactor(h.surfaces, "no-such-kind")).toBe(1000);
  });

  it("the bound lookup sets the radius of the player's footstep noise", () => {
    const radii = (surface: string | undefined) => {
      const r = rig();
      const p = addPlayer(r.w, centre(4), centre(4));
      r.bind();
      if (surface) bindSurfaces(r.w, () => surface);
      r.sched.step();
      for (let i = 0; i < 10; i++) {
        r.w.get(p, Transform)!.x += 31 / U;
        r.sched.step();
      }
      return r.of<NoiseEvent>("noise").map((n) => n.radius);
    };
    const walk = h.sources["footstep.walk"]!.radius;
    expect(radii(undefined)).toEqual([walk]);
    // Carpet alone would cut a walk to 0.94 tiles; the walk's minRadius holds it at take-down reach.
    expect(radii("office")).toEqual([Math.max(Math.trunc((walk * 600) / 1000), h.sources["footstep.walk"]!.minRadius!)]);
    expect(radii("office")).toEqual([DEFAULT_COMBAT_CONFIG.takedown.reach]);
    expect(radii("metal")).toEqual([Math.trunc((walk * 1400) / 1000)]);
  });
});

it("noises for the player's ears only are never heard by observers", () => {
  const r = rig();
  addObserver(r.w, "guard", centre(6), centre(6), 180);
  r.bind();
  r.sched.bus.emit<NoiseEvent>("noise", { x: centre(5), y: centre(6), source: "footstep.run", audience: "player" });
  r.sched.bus.emit<NoiseEvent>("noise", { x: centre(5), y: centre(6), source: "footstep.run" });
  r.sched.run(2);
  expect(r.of("heard")).toHaveLength(1);
});

it("is deterministic with the escape rules: same script, same events and hash", () => {
  const run = () => {
    const r = facing();
    r.sched.run(40);
    r.w.get(r.player, Transform)!.x = 2.5;
    r.sched.run(50);
    return { hash: stateHash(r.w), ev: r.events.map((e) => `${e.tick}:${e.type}:${JSON.stringify(e.payload)}`) };
  };
  const a = run();
  expect(run()).toEqual(a);
  expect(a.ev.some((e) => e.includes(":lost_track:"))).toBe(true);
});
