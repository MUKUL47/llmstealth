import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseMap } from "@llmstealth/schema";
import { bindOccupancy, lineBlocked, occupancyOf } from "@llmstealth/gameplay-base";
import { FADE_IN_S, FADE_OUT_S, HIDE_AFTER_S, PlayerView, applyPlayerView, bodySeen, bootContent, entityView, isCharacter, peekViewOf } from "../src/index.ts";
import { DEFAULT_CONTENT_PLUGINS } from "../../headless/src/content-host.ts";

const hearing = () => JSON.parse(readFileSync(new URL("../../../../content/audio/sounds.json", import.meta.url), "utf8")).rules.spatial;

const map = parseMap(JSON.parse(readFileSync(new URL("../../../maps/harbour-4.json", import.meta.url), "utf8")));

// harbour-4: the player one tile north of the break-room door, a guard 1.5 tiles south of it, behind it while shut.
function setup() {
  const b = bootContent(map as never, DEFAULT_CONTENT_PLUGINS);
  if (b.failed) throw new Error(b.failed.errors.join("\n"));
  const w = b.world;
  bindOccupancy(w, map);
  const tr = w.componentType("transform")!;
  const role = w.componentType("role")!;
  const solid = w.componentType("solid")!;
  const door = b.index.get("door-break")!;
  const edge = entityView(w, door)!.edge!;
  expect(edge.axis).toBe("h");
  const gx = edge.x + edge.len / 2;
  const player = w.create();
  w.add(player, tr, { x: gx, y: edge.y - 1, floor: 0, rot: 90 });
  w.add(player, role, { kind: "player" });
  const guard = b.index.get("guard-patrol")!;
  const gt = w.get(guard, tr) as { x: number; y: number; rot: number };
  Object.assign(gt, { x: gx + 0.3, y: edge.y + 1.5, rot: 200 });
  // Every other character far behind walls, so only this guard matters.
  const setDoor = (open: boolean) => {
    (w.get(door, solid) as { active: boolean }).active = !open;
    occupancyOf(w)!.sync(w);
  };
  setDoor(false);
  const pt = w.get(player, tr) as { x: number; y: number };
  return { w, player, guard, gt, setDoor, door, edge, pt };
}

describe("player view (owner decision B)", () => {
  it("hides a guard behind a closed door and shows him through the open door", () => {
    const { w, player, guard, setDoor } = setup();
    const pv = new PlayerView();
    expect(pv.update(w, player).has(guard)).toBe(false);
    setDoor(true);
    expect(pv.update(w, player).has(guard)).toBe(true);
  });

  // Hidden only after HIDE_AFTER_S out of view, then a FADE_OUT_S fade; visible again at once, fading in.
  const HIDE = Math.round(HIDE_AFTER_S * 20);
  const OUT = Math.round(FADE_OUT_S * 20);

  it("a peek reveals him, then he stays HIDE_AFTER_S, fades out and leaves a ghost", () => {
    const { w, player, guard, door } = setup();
    const pv = new PlayerView();
    const ev = { door, side: "north" as const, ticks: 40, tick: w.tick };
    const at = (t: number) => {
      while (w.tick < t) w.tick++;
      const p = peekViewOf(ev, w.tick);
      return pv.update(w, player, p ? [p] : []);
    };
    expect(at(ev.tick).has(guard)).toBe(true);
    expect(at(ev.tick + 39).alpha.get(guard)).toBe(1);
    expect(at(ev.tick + 40 + HIDE - 2).alpha.get(guard)).toBe(1);
    const mid = at(ev.tick + 39 + HIDE + OUT / 2).alpha.get(guard)!;
    expect(mid).toBeGreaterThan(0.3);
    expect(mid).toBeLessThan(0.7);
    expect(pv.ghostOf(guard)).toBeDefined();
    expect(at(ev.tick + 40 + HIDE + OUT).has(guard)).toBe(false);
  });

  it("does not flip on one-tick glimpses: hides after the delay, shows at once and fades in", () => {
    const { w, player, guard, setDoor } = setup();
    const pv = new PlayerView();
    setDoor(true);
    pv.update(w, player);
    for (let i = 0; i < HIDE - 1; i++) {
      w.tick++;
      setDoor(i % 2 === 1);
      expect(pv.update(w, player).alpha.get(guard)).toBe(1);
    }
    setDoor(false);
    for (let i = 0; i < HIDE + OUT; i++) {
      w.tick++;
      pv.update(w, player);
    }
    expect(pv.update(w, player).has(guard)).toBe(false);
    w.tick++;
    setDoor(true);
    const a0 = pv.update(w, player).alpha.get(guard)!;
    expect(a0).toBeGreaterThanOrEqual(0);
    expect(a0).toBeLessThan(0.01);
    w.tick += Math.round(FADE_IN_S * 20);
    expect(pv.update(w, player).alpha.get(guard)).toBeCloseTo(1, 6);
    expect(pv.ghostOf(guard)).toBeUndefined();
  });

  it("walking past desks never hides a guard; only walls and closed doors do", () => {
    const { w, player, guard, gt, pt } = setup();
    const pv = new PlayerView();
    // open-plan rows 1-3 are full of desks and chairs: player at its west end, guard at the east, desks between.
    Object.assign(gt, { x: 12.5, y: 2.5 });
    for (let x = 1.5; x < 10; x += 0.25) {
      Object.assign(pt, { x, y: 2.4 });
      w.tick++;
      expect(pv.update(w, player).alpha.get(guard)).toBe(1);
    }
  });

  it("a guard whose shoulder shows round a door jamb counts as visible", () => {
    const { w, setDoor, edge } = setup();
    setDoor(true);
    const occ = occupancyOf(w)!;
    const U = 256;
    const ex = (edge.x + edge.len / 2) * U;
    // In the corridor, 2.3 tiles from him: past the always-visible range.
    const ey = (edge.y - 1.9) * U;
    const tx = (edge.x + edge.len + 0.25) * U;
    const ty = (edge.y + 0.29) * U;
    expect(lineBlocked(occ, 0, ex, ey, tx, ty, "sight", () => false)).toBe(true);
    expect(bodySeen(occ, 0, ex, ey, tx, ty)).toBe(true);
    expect(bodySeen(occ, 0, ex, ey, tx + 2 * U, ty)).toBe(false);
  });

  it("the same zone or within NEAR_TILES is always visible", () => {
    const { w, player, guard, gt, pt, edge } = setup();
    const near = new PlayerView();
    Object.assign(gt, { x: pt.x, y: edge.y + 0.6 });
    Object.assign(pt, { x: pt.x, y: edge.y - 1.2 });
    expect(near.update(w, player).has(guard)).toBe(true);
    const room = new PlayerView({ map: map as never });
    Object.assign(pt, { x: 1.5, y: 12.5 });
    Object.assign(gt, { x: 8.5, y: 15.5 });
    expect(room.update(w, player).has(guard)).toBe(true);
    expect(new PlayerView().update(w, player).has(guard)).toBe(new PlayerView().update(w, player).has(guard));
  });

  it("heard but not seen: a hidden guard's steps the player can hear leave pulses, others none", () => {
    const { w, player, guard, gt, setDoor } = setup();
    const pv = new PlayerView({ hearing: hearing() });
    pv.update(w, player);
    const step = (x: number, y: number, source = "footstep.walk") =>
      pv.onEvent("noise", { x: x * 256, y: y * 256, level: 40, radius: 230, source, actor: guard, floor: 0, audience: "player" }, w, player);
    // 2.5 tiles behind the closed door: far past the step's gameplay radius, well inside audio reach.
    step(gt.x, gt.y);
    step(gt.x + 0.5, gt.y, "footstep.run");
    // Past spatial.maxTiles from the player.
    step(23.5, 15.5);
    pv.onEvent("noise", { x: gt.x * 256, y: gt.y * 256, level: 40, radius: 1e6, actor: guard, floor: 0, audience: "guards" }, w, player);
    const h = pv.heardViews();
    expect(h.map((p) => [p.x, p.run])).toEqual([[gt.x, false], [gt.x + 0.5, true]]);
    w.tick += 20;
    pv.update(w, player);
    expect(pv.heardViews()).toEqual([]);
    setDoor(true);
    pv.update(w, player);
    step(gt.x, gt.y);
    expect(pv.heardViews()).toEqual([]);
  });

  it("the wall cut makes a step behind a closed door quieter, as the audio engine plays it", () => {
    const { w, player, guard, gt, setDoor } = setup();
    const level = (open: boolean) => {
      setDoor(open);
      const pv = new PlayerView({ hearing: hearing() });
      pv.onEvent("noise", { x: gt.x * 256, y: gt.y * 256, level: 40, radius: 230, actor: guard, floor: 0, audience: "player" }, w, player);
      return pv.heardViews()[0]!.level;
    };
    const shut = level(false);
    expect(shut / level(true)).toBeCloseTo(10 ** (hearing().occlusion.gainDb / 20), 6);
  });

  it("a guard first met mid-level fades in; only level start shows at once", () => {
    const { w, player, guard, setDoor } = setup();
    const pv = new PlayerView();
    expect(pv.update(w, player).has(guard)).toBe(false);
    w.tick++;
    setDoor(true);
    expect(pv.update(w, player).alpha.get(guard)).toBe(0);
    w.tick += 2;
    const a = pv.update(w, player).alpha.get(guard)!;
    expect(a).toBeGreaterThan(0.5);
    expect(a).toBeLessThan(1);
  });

  it("leaves the ghost at his last-seen pose, fading, and drops it when he is seen again", () => {
    const { w, player, guard, gt, setDoor } = setup();
    const pv = new PlayerView({ ghostS: 20 });
    setDoor(true);
    pv.update(w, player);
    const seen = { x: gt.x, y: gt.y, rot: gt.rot };
    const lastSeen = w.tick;
    setDoor(false);
    gt.x += 1;
    gt.rot = 0;
    for (let i = 0; i < HIDE + OUT; i++) {
      w.tick++;
      pv.update(w, player);
    }
    expect(pv.ghostOf(guard)).toMatchObject({ ...seen, tick: lastSeen });
    const g = pv.ghostViews(lastSeen + 200, () => "guard.basic").find((x) => x.id === guard)!;
    expect(g.fade).toBeCloseTo(1 - 200 / 20 / 20, 6);
    gt.x -= 1;
    setDoor(true);
    pv.update(w, player);
    expect(pv.ghostOf(guard)).toBeUndefined();
  });

  it("drops hidden characters and their cones; show-all keeps everyone", () => {
    const { w, player, guard } = setup();
    const pv = new PlayerView();
    const vis = pv.update(w, player);
    const ents = [{ id: guard }, { id: 999 }];
    const detect = { stages: [], observers: [{ id: guard }] } as never;
    const r = applyPlayerView(ents, detect, vis, (id) => isCharacter(w, id, player));
    expect(r.entities.map((e) => e.id)).toEqual([999]);
    expect(r.detect!.observers).toEqual([]);
    pv.showAll = true;
    expect(pv.update(w, player).has(guard)).toBe(true);
  });
});

// 60 s soak per map: the player walks a loop through the map while the guards patrol; no character may change
// between drawn and not drawn faster than every HIDE_AFTER_S.
describe("player view soak", () => {
  for (const id of ["c1-l2", "harbour-4"]) {
    it(`${id}: no visible/hidden flip within 0.4 s`, async () => {
      const { startPlay } = await import("../../headless/src/play.ts");
      const { loadDetection, loadProfile } = await import("../../headless/src/profile.ts");
      const raw = JSON.parse(readFileSync(new URL(`../../../maps/${id}.json`, import.meta.url), "utf8"));
      const prof = loadProfile("play");
      const det = loadDetection();
      if (!prof.ok || !det.ok) throw new Error("profile or detection failed to load");
      const r = startPlay(prof.plugins, raw, { seed: 1, detection: det.config, difficulty: "normal" });
      if (!r.ok) throw new Error(r.errors.join("\n"));
      const s = r.session;
      const w = s.world;
      const T = w.componentType("transform")!;
      const pt = w.get(s.player, T) as { x: number; y: number };
      const spots: [number, number][] = [];
      for (let y = 1; y < raw.size.h; y += 3) for (let x = 1; x < raw.size.w; x += 3) spots.push([x + 0.5, y + 0.5]);
      const pv = new PlayerView({ map: raw });
      const last = new Map<number, { v: boolean; t: number }>();
      const fast: string[] = [];
      let flips = 0;
      let si = 0;
      for (let t = 0; t < 1200; t++) {
        s.sched.step();
        if (t % 150 === 149) si = (si + 7) % spots.length;
        const [gx, gy] = spots[si]!;
        const d = Math.hypot(gx - pt.x, gy - pt.y);
        if (d > 0.12) Object.assign(pt, { x: pt.x + ((gx - pt.x) / d) * 0.12, y: pt.y + ((gy - pt.y) / d) * 0.12 });
        const vis = pv.update(w, s.player);
        for (const e of w.query(w.componentType("role")!, T)) {
          if (e === s.player) continue;
          const v = vis.has(e);
          const prev = last.get(e);
          if (prev && prev.v !== v) {
            flips++;
            if (t - prev.t < Math.round(HIDE_AFTER_S * 20)) fast.push(`${e}@${t} ${v ? "shown" : "hidden"} after ${t - prev.t}`);
          }
          if (!prev || prev.v !== v) last.set(e, { v, t });
        }
      }
      expect(flips).toBeGreaterThan(0);
      expect(fast).toEqual([]);
    }, 30000);
  }
});
