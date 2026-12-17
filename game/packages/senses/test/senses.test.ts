import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, stateHash, type ComponentType, type EntityId, type GameEvent } from "@llmstealth/core";
import { Light, Mover, Role, Solid, Transform, Wearable, actorsPlugin, basePlugin, bindOccupancy, objectsPlugin, solidPlugin, moverPlugin, type OccupancyMap } from "@llmstealth/gameplay-base";
import {
  Detection,
  Observer,
  advanceMeter,
  createSensesPlugin,
  detectionOf,
  exposure,
  lightAt,
  stageOf,
  type Awareness,
  type DetectionConfig,
  type Difficulty,
  type MeterState,
  type ObserverKind,
} from "../src/index.ts";

interface Example {
  id: string;
  observer: ObserverKind;
  vigilance: number;
  awareness: Awareness;
  difficulty: Difficulty;
  player: { x: number; y: number; light: number; speed: number; visibleRays: number; lowRays?: number; crouched?: boolean; lowCover: boolean; disguise: string };
  expect: { inSight: boolean; fillPerTick: number; ticksToSpotted: number | null };
}
interface Sequence {
  id: string;
  observer: ObserverKind;
  fillPerTick: number;
  inTicks: number;
  outTicks: number;
  expect: { peak: number; peakStage: string; end: number; endStage: string };
}

const raw = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig & { examples: Example[]; sequences: Sequence[] };
const cfg: DetectionConfig = raw;
const M = cfg.units.meterMax;
const U = 256;

describe("detection.json examples", () => {
  for (const ex of raw.examples) {
    it(ex.id, () => {
      const o = cfg.observers[ex.observer];
      const p = ex.player;
      const r = exposure(cfg, {
        kind: ex.observer,
        dx: p.x,
        dy: p.y,
        heading: 0,
        rangeUnits: o.rangeUnits,
        cosHalf: o.cosHalf,
        light: p.light,
        speed: p.speed,
        visibleRays: p.visibleRays,
        lowRays: p.lowRays,
        crouched: p.crouched,
        lowCover: p.lowCover,
        disguised: p.disguise === "valid",
        vigilance: ex.vigilance,
        awareness: ex.awareness,
        difficulty: ex.difficulty,
      });
      expect(r.inSight).toBe(ex.expect.inSight);
      expect(r.fill).toBe(ex.expect.fillPerTick);
      expect(r.fill > 0 ? Math.ceil(M / r.fill) : null).toBe(ex.expect.ticksToSpotted);
    });
  }

  for (const s of raw.sequences) {
    it(`sequence ${s.id}`, () => {
      const det: MeterState = { meter: 0, outTicks: 0, latched: false, inSight: false, awareness: "calm" };
      let peak = 0;
      for (let t = 0; t < s.inTicks; t++) {
        advanceMeter(cfg, s.observer, det, { inSight: true, fill: s.fillPerTick, disguisedNoFill: false });
        peak = det.meter;
      }
      for (let t = 0; t < s.outTicks; t++) advanceMeter(cfg, s.observer, det, { inSight: false, fill: 0, disguisedNoFill: false });
      expect([peak, stageOf(cfg, peak).id, det.meter, stageOf(cfg, det.meter).id]).toEqual([s.expect.peak, s.expect.peakStage, s.expect.end, s.expect.endStage]);
    });
  }
});

describe("meter rules", () => {
  it("emits sight, notice, full once, latches, then loses track to afterLoseTrack and searching", () => {
    const det: MeterState = { meter: 0, outTicks: 0, latched: false, inSight: false, awareness: "calm" };
    const seen: string[] = [];
    for (let t = 0; t < 20; t++) seen.push(...advanceMeter(cfg, "guard", det, { inSight: true, fill: 125000, disguisedNoFill: false }).events);
    expect(seen).toEqual(["sight", "notice", "full"]);
    expect(det.meter).toBe(M);
    const g = cfg.observers.guard;
    const out: string[] = [];
    for (let t = 0; t < g.loseTrackTicks - 1; t++) out.push(...advanceMeter(cfg, "guard", det, { inSight: false, fill: 0, disguisedNoFill: false }).events);
    expect(out).toEqual(["lost_sight"]);
    expect([det.meter, det.latched]).toEqual([M, true]);
    expect(advanceMeter(cfg, "guard", det, { inSight: false, fill: 0, disguisedNoFill: false }).events).toEqual(["lost_track"]);
    expect([det.meter, det.latched, det.awareness]).toEqual([g.afterLoseTrack, false, "searching"]);
    // The hold counts from when sight broke, so the drain starts holdTicks after that, not after losing track.
    for (let t = g.loseTrackTicks; t < g.holdTicks; t++) advanceMeter(cfg, "guard", det, { inSight: false, fill: 0, disguisedNoFill: false });
    expect(det.meter).toBe(g.afterLoseTrack);
    advanceMeter(cfg, "guard", det, { inSight: false, fill: 0, disguisedNoFill: false });
    expect(det.meter).toBe(g.afterLoseTrack - g.drainPerTick);
  });

  it("a disguise at distance drains with no hold", () => {
    const det: MeterState = { meter: 100000, outTicks: 0, latched: false, inSight: false, awareness: "calm" };
    advanceMeter(cfg, "guard", det, { inSight: true, fill: 0, disguisedNoFill: true });
    expect(det.meter).toBe(100000 - cfg.observers.guard.drainPerTick);
  });

  it("caps fill at meterMax / minTicksToSpot", () => {
    const o = cfg.observers.guard;
    const r = exposure(cfg, { kind: "guard", dx: 100, dy: 0, heading: 0, rangeUnits: o.rangeUnits, cosHalf: o.cosHalf, light: 1000, speed: 80, visibleRays: 3, lowCover: false, disguised: false, vigilance: 100, awareness: "searching", difficulty: "hard" });
    expect(r.fill).toBe(Math.trunc(M / cfg.minTicksToSpot));
  });
});

// --- world setup -------------------------------------------------------------------------------------------------

function emptyMap(edges: OccupancyMap["floors"][number]["edges"] = [], w = 24, h = 24): OccupancyMap {
  return { size: { w, h }, floors: [{ id: 0, blocks: [], edges }] };
}

interface Rig {
  w: World;
  sched: Scheduler;
  events: GameEvent[];
}

function rig(extra: ComponentType<unknown>[] = []): Rig {
  const w = new World(7);
  const sched = new Scheduler(w);
  const pm = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem: (s, order) => sched.addSystem(s, order) });
  const r = pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg)]);
  expect(r.ok, JSON.stringify(r)).toBe(true);
  for (const t of extra) w.register(t);
  const events: GameEvent[] = [];
  sched.bus.on("*", (e) => events.push(e));
  return { w, sched, events };
}

const at = (ux: number, uy: number) => ({ x: ux / U, y: uy / U, floor: 0, rot: 0 });

function addPlayer(w: World, ux: number, uy: number): EntityId {
  const e = w.create();
  w.add(e, Transform, at(ux, uy));
  w.add(e, Role, { kind: "player" });
  w.add(e, Solid, { blocks: "move", shape: "circle", radius: 90 });
  return e;
}

function addObserver(w: World, kind: ObserverKind, ux: number, uy: number, rot = 0): EntityId {
  const e = w.create();
  w.add(e, Transform, { ...at(ux, uy), rot });
  const o = cfg.observers[kind];
  w.add(e, Observer, { kind, cosHalf: o.cosHalf, range: o.rangeUnits, active: true });
  return e;
}

function addLamp(w: World, tx: number, ty: number, l: Partial<Light>): EntityId {
  const e = w.create();
  w.add(e, Transform, { x: tx, y: ty, floor: 0, rot: 0 });
  w.add(e, Light, { radius: 768, intensity: 100, ...l });
  return e;
}

const centre = (t: number) => t * U + U / 2;

describe("light level", () => {
  it("falls off with distance per the falloff table and sums capped at 1000", () => {
    const { w } = rig();
    addLamp(w, 5, 5, { intensity: 100 });
    bindOccupancy(w, emptyMap());
    expect(lightAt(w, 0, centre(5), centre(5))).toBe(1000);
    expect(lightAt(w, 0, centre(5) + 384, centre(5))).toBe(455);
    expect(lightAt(w, 0, centre(5) + 768, centre(5))).toBe(0);
    // Second lamp 128 units away: 50 * (1000 - 500 * 166 / 450) / 100 = 408, added to the first.
    addLamp(w, 6, 5, { intensity: 50 });
    expect(lightAt(w, 0, centre(5) + 384, centre(5))).toBe(863);
    addLamp(w, 7, 5, { intensity: 100 });
    expect(lightAt(w, 0, centre(5) + 384, centre(5))).toBe(1000);
  });

  it("is stopped by walls and closed doors, and ignores mood and switched-off lights", () => {
    const { w } = rig();
    addLamp(w, 5, 5, { intensity: 60 });
    addLamp(w, 5, 9, { intensity: 60, flicker: "screen" });
    addLamp(w, 9, 9, { intensity: 60, on: false });
    bindOccupancy(w, emptyMap([{ x: 6, y: 0, len: 6, axis: "v", blocks: "both" }]));
    expect(lightAt(w, 0, centre(5), centre(5))).toBe(600);
    expect(lightAt(w, 0, centre(6), centre(5))).toBe(0);
    expect(lightAt(w, 0, centre(5), centre(9))).toBe(0);
    expect(lightAt(w, 0, centre(9), centre(9))).toBe(0);
  });
});

describe("line of sight", () => {
  // Guard at tile (2, 6) centre facing east, player 5 tiles east under a lamp; the ray runs along row 6.
  function scene(setup: (w: World) => void, map: OccupancyMap = emptyMap()) {
    const r = rig();
    const g = addObserver(r.w, "guard", centre(2), centre(6));
    addPlayer(r.w, centre(5), centre(6));
    addLamp(r.w, 5, 6, { intensity: 100 });
    setup(r.w);
    bindOccupancy(r.w, map);
    r.sched.step();
    return { ...r, g, state: detectionOf(cfg, r.w, g)! };
  }
  const tile = (w: World, tx: number, blocks: "both" | "move") => {
    const e = w.create();
    w.add(e, Transform, { x: tx, y: 6, floor: 0, rot: 0 });
    w.add(e, Solid, { blocks, shape: "tiles", w: 1, h: 1 });
    return e;
  };

  it("open floor: 3 rays, fills", () => {
    const { state } = scene(() => {});
    expect([state.visibleRays, state.inSight, state.meter > 0]).toEqual([3, true, true]);
  });
  it("blocked by an edge wall", () => {
    const { state } = scene(() => {}, emptyMap([{ x: 4, y: 4, len: 4, axis: "v", blocks: "both" }]));
    expect([state.visibleRays, state.inSight, state.meter]).toEqual([0, false, 0]);
  });
  it("blocked by a closed door, not by an open one", () => {
    const door = (active: boolean) => (w: World) => {
      const e = w.create();
      w.add(e, Transform, { x: 4, y: 6, floor: 0, rot: 90 });
      w.add(e, Solid, { blocks: "both", shape: "edge", w: 1, active });
    };
    expect(scene(door(true)).state.visibleRays).toBe(0);
    expect(scene(door(false)).state.visibleRays).toBe(3);
  });
  it("blocked by a tall prop; a low prop gives cover but not a wall", () => {
    expect(scene((w) => tile(w, 4, "both")).state.visibleRays).toBe(0);
    const low = scene((w) => tile(w, 4, "move"));
    expect(low.state.visibleRays).toBe(3);
    const o = cfg.observers.guard;
    const base = { kind: "guard" as const, dx: 3 * U, dy: 0, heading: 0, rangeUnits: o.rangeUnits, cosHalf: o.cosHalf, light: 1000, speed: 0, visibleRays: 3, disguised: false, vigilance: 50, awareness: "calm" as const, difficulty: "normal" as const };
    expect(low.state.meter).toBe(exposure(cfg, { ...base, lowCover: true }).fill);
    expect(scene(() => {}).state.meter).toBe(exposure(cfg, { ...base, lowCover: false }).fill);
  });
  describe("stance and vantage", () => {
    const Stance: ComponentType<{ crouched: boolean }> = { id: "stance", defaults: () => ({ crouched: false }), schema: { crouched: { kind: "bool" } } };
    // Observer 3 tiles west of the player on row 6, a table on tile (4, 6) right in front of the player.
    function tableScene(kind: ObserverKind, crouched: boolean | undefined, withTable = true) {
      const r = rig([Stance as ComponentType<unknown>]);
      const obs = addObserver(r.w, kind, centre(2), centre(6));
      const p = addPlayer(r.w, centre(5), centre(6));
      if (crouched !== undefined) r.w.add(p, Stance, { crouched });
      addLamp(r.w, 5, 6, { intensity: 100 });
      if (withTable) tile(r.w, 4, "move");
      bindOccupancy(r.w, emptyMap());
      r.sched.step();
      return detectionOf(cfg, r.w, obs)!;
    }
    const still = (kind: ObserverKind, lowCover: boolean) => {
      const o = cfg.observers[kind];
      return exposure(cfg, { kind, dx: 3 * U, dy: 0, heading: 0, rangeUnits: o.rangeUnits, cosHalf: o.cosHalf, light: 1000, speed: 0, visibleRays: 3, lowCover, disguised: false, vigilance: 50, awareness: "calm", difficulty: "normal" }).fill;
    };

    it("crouched behind a table: hidden from a guard, seen by a camera", () => {
      const guard = tableScene("guard", true);
      expect([guard.visibleRays, guard.inSight, guard.meter]).toEqual([0, false, 0]);
      const cam = tableScene("camera", true);
      expect([cam.visibleRays, cam.inSight, cam.meter]).toEqual([3, true, still("camera", false)]);
    });

    it("standing behind the table: the guard sees all rays, slowed by the low-prop cover", () => {
      for (const stance of [undefined, false]) {
        const st = tableScene("guard", stance);
        expect([st.visibleRays, st.inSight, st.meter]).toEqual([3, true, still("guard", true)]);
      }
    });

    it("a low prop between a camera and a standing player is ignored", () => {
      expect(tableScene("camera", false).meter).toBe(tableScene("camera", false, false).meter);
      expect(tableScene("camera", false).meter).toBe(still("camera", false));
    });

    it("crouching in the open hides nothing", () => {
      expect(tableScene("guard", true, false).visibleRays).toBe(3);
    });
  });

  it("a tall prop covering one shoulder leaves 2 rays", () => {
    const r = rig();
    const g = addObserver(r.w, "guard", centre(2), 6 * U);
    addPlayer(r.w, centre(5), 6 * U);
    addLamp(r.w, 5, 5, { intensity: 100, radius: 2048 });
    const e = r.w.create();
    r.w.add(e, Transform, { x: 4, y: 5, floor: 0, rot: 0 });
    r.w.add(e, Solid, { blocks: "both", shape: "tiles", w: 1, h: 1 });
    bindOccupancy(r.w, emptyMap());
    r.sched.step();
    expect(detectionOf(cfg, r.w, g)!.visibleRays).toBe(2);
  });
});

describe("vision system in a world", () => {
  // Places the observer so the player sits at a tile centre under a lamp of the example's light, facing east.
  function exampleWorld(id: string, extra: ComponentType<unknown>[] = []) {
    const ex = raw.examples.find((x) => x.id === id)!;
    const r = rig(extra);
    const px = centre(12);
    const py = centre(12);
    const obs = addObserver(r.w, ex.observer, px - ex.player.x, py - ex.player.y);
    const player = addPlayer(r.w, px, py);
    addLamp(r.w, 12, 12, { intensity: ex.player.light / 10 });
    bindOccupancy(r.w, emptyMap());
    return { ...r, ex, obs, player };
  }

  for (const id of ["camera-standing-still", "dark-corner-cone-edge"]) {
    it(`${id}: one tick fills exactly the example's fill and emits sight`, () => {
      const { sched, w, obs, ex, events } = exampleWorld(id);
      sched.step();
      expect(detectionOf(cfg, w, obs)!.meter).toBe(ex.expect.fillPerTick);
      expect(events.map((e) => e.type).filter((t) => t !== "stage")).toEqual(["sight"]);
      sched.step();
      expect(detectionOf(cfg, w, obs)!.meter).toBe(2 * ex.expect.fillPerTick);
    });
  }

  it("fills to spot with notice on the way, stores the last seen point, and emits lost_sight", () => {
    const { sched, w, obs, player, events, ex } = exampleWorld("camera-standing-still");
    sched.run(ex.expect.ticksToSpotted!);
    const types = events.map((e) => e.type).filter((t) => t !== "stage");
    expect(types).toEqual(["sight", "notice", "spot"]);
    const spot = events.find((e) => e.type === "spot")!.payload as { observer: number; target: number; x: number; y: number };
    expect(spot).toMatchObject({ observer: obs, target: player, x: centre(12), y: centre(12) });
    const st = detectionOf(cfg, w, obs)!;
    expect([st.stage, st.pips, st.lastSeen?.x, st.lastSeen?.y]).toEqual(["spotted", 3, centre(12), centre(12)]);
    w.get(player, Transform)!.x = 2;
    sched.step();
    expect(events.at(-1)!.type).toBe("lost_sight");
    expect(events.at(-1)!.payload).toMatchObject({ lastX: centre(12), lastY: centre(12) });
  });

  it("emits one stage event per stage change on the way up, alerting included", () => {
    const { sched, events, ex, obs } = exampleWorld("camera-standing-still");
    sched.run(ex.expect.ticksToSpotted!);
    const stages = events.filter((e) => e.type === "stage").map((e) => e.payload as { observer: number; from: string; to: string });
    expect(stages.map((p) => `${p.from}>${p.to}`)).toEqual(["unaware>curious", "curious>suspicious", "suspicious>alerting", "alerting>spotted"]);
    expect(stages.every((p) => p.observer === obs)).toBe(true);
  });

  it("an inactive observer never fills", () => {
    const { sched, w, obs } = exampleWorld("camera-standing-still");
    w.get(obs, Observer)!.active = false;
    sched.run(5);
    expect(detectionOf(cfg, w, obs)!.meter).toBe(0);
  });

  it("a target with a `hidden` component is not seen", () => {
    const Hidden: ComponentType<{ in: number }> = { id: "hidden", defaults: () => ({ in: 0 }), schema: { in: { kind: "number" } } };
    const { sched, w, obs, player } = exampleWorld("camera-standing-still", [Hidden as ComponentType<unknown>]);
    w.add(player, Hidden);
    sched.run(5);
    expect(detectionOf(cfg, w, obs)!.inSight).toBe(false);
  });

  it("player speed is the displacement per tick", () => {
    const { sched, w, obs, player } = exampleWorld("lit-centre-close-running");
    w.add(player, Mover, { speed: 51, ix: 0, iy: 0, heading: 12, moving: true, radius: 90 });
    sched.step();
    const first = detectionOf(cfg, w, obs)!.meter;
    sched.step();
    const second = detectionOf(cfg, w, obs)!.meter - first;
    // Tick 0 has no previous position (still); tick 1 moved 51 units north, so the run factor applies (up to the cap).
    expect(second).toBeGreaterThan(first * 1.9);
  });

  it("a valid disguise far away does not fill; close it fills and full blows it", () => {
    const { sched, w, obs, player, events } = exampleWorld("disguised-passing-guard");
    w.add(player, Wearable, { disguise: "staff", faction: "staff" });
    sched.step();
    const o = cfg.observers.guard;
    // First tick the player has no previous position, so it reads as still.
    const still = exposure(cfg, { kind: "guard", dx: 384, dy: 0, heading: 0, rangeUnits: o.rangeUnits, cosHalf: o.cosHalf, light: 1000, speed: 0, visibleRays: 3, lowCover: false, disguised: true, vigilance: 50, awareness: "calm", difficulty: "normal" });
    expect(detectionOf(cfg, w, obs)!.meter).toBe(still.fill);
    sched.run(Math.ceil(M / still.fill));
    expect(events.map((e) => e.type).filter((t) => t !== "stage")).toEqual(["sight", "notice", "disguise_blown"]);
    const far = exampleWorld("lit-centre-close-running");
    far.w.add(far.player, Wearable, { disguise: "staff", faction: "staff" });
    const t = far.w.get(far.obs, Transform)!;
    t.x -= 2;
    far.sched.run(5);
    expect(detectionOf(cfg, far.w, far.obs)!.meter).toBe(0);
  });

  it("is deterministic: same script, same events and state hash", () => {
    const run = () => {
      const { sched, w, player, events } = exampleWorld("lit-centre-close-running");
      w.add(player, Mover, { speed: 20, heading: 12, moving: true, radius: 90 });
      sched.run(60);
      return { hash: stateHash(w), ev: events.map((e) => `${e.tick}:${e.type}:${JSON.stringify(e.payload)}`) };
    };
    const a = run();
    expect(run()).toEqual(a);
    expect(a.ev.length).toBeGreaterThan(1);
  });

  it("registers the detection component on observers", () => {
    const { sched, w, obs } = exampleWorld("camera-standing-still");
    sched.step();
    expect(w.has(obs, Detection)).toBe(true);
  });
});
