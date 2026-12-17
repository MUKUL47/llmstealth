import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EventBus } from "@llmstealth/core";
import {
  AudioDirector,
  FOOTSTEP_ECHO_MAX,
  footstepEcho,
  VoiceGate,
  ambienceInstances,
  falloff,
  occlusionFor,
  panFor,
  reachRadii,
  REACH_RAYS,
  pickRule,
  recipeLength,
  spatialize,
  type AudioBackend,
  type AmbienceDef,
  type AudioListener,
  type Layer,
  type PlayRequest,
  type SoundsData,
} from "../src/index.ts";
import { render, shareAbove } from "./render.ts";

const data = JSON.parse(readFileSync(new URL("../../../../content/audio/sounds.json", import.meta.url), "utf8")) as SoundsData;
const T = data.rules.spatial.unitsPerTile;
const PLAYER = 1;

class Recorder implements AudioBackend {
  plays: PlayRequest[] = [];
  stops: number[] = [];
  loops: string[] = [];
  stopped: string[] = [];
  ducks: string[] = [];
  hidden: boolean[] = [];
  tension = 0;
  musicCmds: string[] = [];
  play(r: PlayRequest) { this.plays.push(r); }
  stop(v: number) { this.stops.push(v); }
  startLoop(key: string, sound: string) { this.loops.push(`${key}=${sound}`); }
  updateLoop() {}
  stopLoop(key: string) { this.stopped.push(key); }
  duck(bus: string, db: number) { this.ducks.push(`${bus}${db}`); }
  setHidden(on: boolean) { this.hidden.push(on); }
  setTension(t: number) { this.tension = t; }
  music(c: "start" | "stop") { this.musicCmds.push(c); }
  caughtMix(on: boolean) { this.musicCmds.push(on ? "caught" : "uncaught"); }
  listens: boolean[] = [];
  listen(on: boolean) { this.listens.push(on); }
  frame() {}
}
function rig(listener: Partial<AudioListener> = {}) {
  let now = 100;
  const be = new Recorder();
  const positions: Record<number, { x: number; y: number }> = { 7: { x: 4 * T, y: 0 }, 8: { x: -4 * T, y: 0 } };
  const l: AudioListener = {
    player: () => ({ x: 0, y: 0 }),
    playerId: () => PLAYER,
    positionOf: (e) => positions[e],
    zoneKindAt: () => "office",
    ...listener,
  };
  const dir = new AudioDirector(data, be, l, () => now);
  return { be, dir, advance: (s: number) => (now += s), played: () => be.plays.map((p) => p.sound) };
}

describe("mapping table", () => {
  const ctx = { playerId: PLAYER, assetOf: (e: number) => (e === 50 ? "terminal.basic" : "desk") };
  const pick = (type: string, payload: unknown) => pickRule(data.events[type], payload, ctx)?.play ?? pickRule(data.events[type], payload, ctx)?.loop;
  it.each([
    ["noise", { source: "footstep.sneak", x: 0, y: 0 }, "foot.sneak"],
    ["noise", { source: "footstep.walk", x: 0, y: 0 }, "foot.walk"],
    ["noise", { source: "footstep.run", x: 0, y: 0 }, "foot.run"],
    ["noise", { source: "subdue", x: 0, y: 0 }, undefined],
    ["door_opened", { door: 3, actor: 1 }, "door.open"],
    ["door_closed", { door: 3, actor: 1 }, "door.close"],
    ["door_locked", { door: 3, actor: 1, key: "k" }, "door.locked"],
    ["lights_switched", { on: false, switch: 2, group: "g", actor: 1 }, "lights.off"],
    ["item_picked", { item: "stub-book", kind: "objective" }, "item.pickup.book"],
    ["item_picked", { item: "card-1", kind: "key" }, "item.pickup.keycard"],
    ["item_picked", { item: "coin", kind: "throwable" }, "item.pickup"],
    ["thrown", { item: "coin", actor: 1 }, "throw.whoosh"],
    ["landed", { item: "coin", broke: false }, "coin.land"],
    ["landed", { item: "bottle", broke: true }, "bottle.smash"],
    ["device_started", { kind: "phone", device: 9 }, "device.phone"],
    ["device_started", { kind: "coffee_machine", device: 9 }, "device.coffee_machine"],
    ["takedown", { kind: "kill" }, "takedown.kill"],
    ["takedown", { kind: "subdue" }, "takedown.subdue"],
    ["body_dropped", { body: 4 }, "body.drop"],
    ["shot", { hit: false }, "shot.fire"],
    ["state", { npc: 7, from: "patrol", to: "curious" }, "bark.curious"],
    ["state", { npc: 7, from: "curious", to: "investigate" }, "bark.investigate"],
    ["state", { npc: 7, from: "investigate", to: "search" }, "bark.search"],
    ["state", { npc: 7, from: "search", to: "chase" }, "bark.chase"],
    ["state", { npc: 7, from: "chase", to: "patrol" }, undefined],
    ["notice", { observer: 7 }, "sting.suspicious"],
    ["spot", { observer: 7 }, "sting.spotted"],
    ["caught", { npc: 7 }, "sting.caught"],
    ["alarm_level", { level: "alert", prev: "calm" }, "alarm.up"],
    ["alarm_level", { level: "lockdown", prev: "alert" }, "alarm.siren"],
    ["lockdown_started", { doors: [] }, "lockdown.slam"],
    ["objective_done", { id: "o" }, "objective.done"],
    ["mission_won", {}, "mission.won"],
    ["mission_failed", { reason: "caught" }, "mission.failed"],
    ["interact", { verb: "read", target: 50 }, "terminal.read"],
    ["interact", { verb: "read", target: 51 }, undefined],
  ])("%s %j -> %s", (type, payload, want) => {
    expect(pick(type, payload)).toBe(want);
  });

  it("every mapped id names a real sound", () => {
    for (const rules of Object.values(data.events))
      for (const r of rules) for (const id of [r.play, r.loop]) if (id) expect(data.sounds[id], id).toBeDefined();
  });
});

describe("spatial maths", () => {
  const S = data.rules.spatial;
  it("full gain inside the reference distance, inverse beyond, silent past max", () => {
    expect(falloff(0, S)).toBe(1);
    expect(falloff(S.refTiles, S)).toBe(1);
    expect(falloff(S.refTiles * 2, S)).toBeCloseTo(0.5);
    expect(falloff(S.maxTiles, S)).toBe(0);
    expect(falloff(S.maxTiles * 0.9, S)).toBeLessThan(S.refTiles / (S.maxTiles * 0.9));
  });
  it("pans by horizontal offset and clamps", () => {
    expect(panFor(0, S)).toBe(0);
    expect(panFor(S.panWidthTiles / 2, S)).toBeCloseTo(0.5);
    expect(panFor(-100, S)).toBe(-1);
  });
  it("muffles a source behind a wall", () => {
    const open = spatialize({ x: 3 * T, y: 0 }, { x: 0, y: 0 }, S);
    const shut = spatialize({ x: 3 * T, y: 0 }, { x: 0, y: 0 }, S, true);
    expect(open.lowpassHz).toBeUndefined();
    expect(shut.lowpassHz).toBe(S.occlusion.lowpassHz);
    expect(shut.gain).toBeCloseTo(open.gain * 10 ** (S.occlusion.gainDb / 20));
  });
});

describe("voice gate", () => {
  it("blocks within the cooldown, allows after it", () => {
    const g = new VoiceGate(24);
    const req = { sound: "a", length: 0.1, cooldown: 0.5, maxPerSound: 4, priority: 5 };
    expect(g.admit({ ...req, now: 0 }).ok).toBe(true);
    expect(g.admit({ ...req, now: 0.3 })).toEqual({ ok: false, why: "cooldown" });
    expect(g.admit({ ...req, now: 0.6 }).ok).toBe(true);
  });
  it("steals its own oldest voice when the sound is full", () => {
    const g = new VoiceGate(24);
    const req = { sound: "step", length: 5, cooldown: 0, maxPerSound: 2, priority: 3 };
    const a = g.admit({ ...req, now: 0 });
    g.admit({ ...req, now: 1 });
    const c = g.admit({ ...req, now: 2 });
    expect(c.ok && a.ok && c.steal).toEqual(a.ok ? [a.voice.id] : []);
    expect(g.active(2).length).toBe(2);
  });
  it("a full mix only gives way to a higher priority", () => {
    const g = new VoiceGate(2);
    g.admit({ sound: "x", now: 0, length: 5, cooldown: 0, maxPerSound: 4, priority: 3 });
    g.admit({ sound: "y", now: 0, length: 5, cooldown: 0, maxPerSound: 4, priority: 5 });
    expect(g.admit({ sound: "z", now: 1, length: 5, cooldown: 0, maxPerSound: 4, priority: 3 })).toEqual({ ok: false, why: "busy" });
    const hi = g.admit({ sound: "s", now: 1, length: 5, cooldown: 0, maxPerSound: 4, priority: 8 });
    expect(hi.ok && hi.steal.length).toBe(1);
  });
  it("frees voices when they end", () => {
    const g = new VoiceGate(1);
    g.admit({ sound: "x", now: 0, length: 0.2, cooldown: 0, maxPerSound: 4, priority: 5 });
    expect(g.admit({ sound: "y", now: 0.3, length: 0.2, cooldown: 0, maxPerSound: 4, priority: 1 }).ok).toBe(true);
  });
  it("recipe length covers delays and repeats", () => {
    expect(recipeLength(data.sounds["door.locked"]!)).toBeGreaterThan(0.2);
    expect(recipeLength(data.sounds["exit.release"]!)).toBeGreaterThan(3);
  });
});

describe("director", () => {
  it("places a guard bark by its entity: right of the player pans right", () => {
    const { be, dir } = rig();
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "curious", tick: 1 } });
    expect(be.plays[0]!.sound).toBe("bark.curious");
    expect(be.plays[0]!.pan).toBeGreaterThan(0);
    expect(be.plays[0]!.gain).toBeLessThan(1);
  });
  it("footsteps carry the surface of the zone under them", () => {
    const { be, dir } = rig({ zoneKindAt: () => "server" });
    dir.handle({ type: "noise", payload: { source: "footstep.run", x: 0, y: 0, actor: PLAYER } });
    expect(be.plays[0]!.surface).toBe("raised");
    expect(be.plays[0]!.surfaceGain).toBe(data.footsteps.surfaceGain.run);
  });
  it("a payload muffled flag lowpasses the cue", () => {
    const { be, dir } = rig();
    dir.handle({ type: "door_opened", payload: { door: 7, actor: 7, muffled: true } });
    expect(be.plays[0]!.lowpassHz).toBe(data.rules.spatial.occlusion.lowpassHz);
  });
  it("sound cooldown holds back a rattle spam", () => {
    const { dir, advance, played } = rig();
    expect(dir.handle({ type: "door_locked", payload: { door: 7 } })).toBe("played");
    advance(0.1);
    expect(dir.handle({ type: "door_locked", payload: { door: 7 } })).toBe("cooldown");
    advance(1);
    dir.handle({ type: "door_locked", payload: { door: 7 } });
    expect(played()).toEqual(["door.locked", "door.locked"]);
  });
  it("stingers: a lower stage is held back while a higher one holds; spotted always plays", () => {
    const { dir, advance, played } = rig();
    dir.handle({ type: "spot", payload: { observer: 7 } });
    advance(2);
    expect(dir.handle({ type: "sight", payload: { observer: 8 } })).toBe("stinger-gated");
    advance(0.2);
    expect(dir.handle({ type: "spot", payload: { observer: 8 } })).toBe("played");
    advance(20);
    expect(dir.handle({ type: "sight", payload: { observer: 8 } })).toBe("played");
    advance(0.5);
    expect(dir.handle({ type: "sight", payload: { observer: 7 } })).toBe("stinger-gated");
    expect(played().filter((x) => !x.startsWith("bark."))).toEqual(["sting.spotted", "sting.spotted", "sting.curious"]);
  });
  it("music tension follows the highest stage and the alarm, and caught pins it", () => {
    const { dir, advance } = rig();
    dir.handle({ type: "sight", payload: { observer: 7 } });
    expect(dir.targetTension()).toBe(data.tension.byStage.curious);
    dir.handle({ type: "spot", payload: { observer: 7 } });
    expect(dir.targetTension()).toBe(data.tension.byStage.spotted);
    advance(60);
    expect(dir.targetTension()).toBe(0);
    dir.handle({ type: "alarm_level", payload: { level: "alert", prev: "calm" } });
    expect(dir.targetTension()).toBe(data.tension.alarm!.alert);
    dir.handle({ type: "caught", payload: { npc: 7, target: PLAYER } });
    expect(dir.targetTension()).toBe(1);
  });
  it("tension rises fast and falls slowly", () => {
    const { dir, be, advance } = rig();
    dir.handle({ type: "spot", payload: { observer: 7 } });
    for (let i = 0; i < 20; i++) dir.tick(0.1);
    expect(be.tension).toBeCloseTo(data.tension.byStage.spotted!);
    advance(60);
    dir.tick(1);
    expect(be.tension).toBeGreaterThan(0.8);
  });
  it("device and alarm loops start once and stop on their events", () => {
    const { be, dir } = rig();
    dir.handle({ type: "device_started", payload: { device: 7, kind: "printer", actor: 0 } });
    dir.handle({ type: "device_started", payload: { device: 7, kind: "printer", actor: 0 } });
    dir.handle({ type: "alarm_level", payload: { level: "alert", prev: "calm" } });
    dir.handle({ type: "alarm_level", payload: { level: "lockdown", prev: "alert" } });
    expect(be.loops).toEqual(["device:7=device.printer", "alarm=alarm.siren"]);
    dir.handle({ type: "device_stopped", payload: { device: 7, kind: "printer", why: "reset" } });
    dir.handle({ type: "alarm_level", payload: { level: "calm", prev: "lockdown" } });
    expect(be.stopped).toEqual(["device:7", "alarm"]);
    expect(dir.activeLoops()).toEqual([]);
  });
  it("ducks on caught and alarm, hides the mix in a cabinet", () => {
    const { be, dir } = rig();
    dir.handle({ type: "alarm_level", payload: { level: "alert", prev: "calm" } });
    dir.handle({ type: "caught", payload: { npc: 7, target: PLAYER } });
    dir.handle({ type: "hid", payload: { actor: PLAYER, container: 3 } });
    expect(be.ducks).toEqual(expect.arrayContaining(["ambience-6", "ambience-10", "music-6"]));
    expect(be.hidden).toEqual([true]);
  });
});

describe("round 1 polish", () => {
  const G = data.footsteps.guards!;
  it("reset clears loops, voices, stage holds, caught, music and the gate", () => {
    const { be, dir, played } = rig();
    dir.handle({ type: "device_started", payload: { device: 7, kind: "printer", actor: 0 } });
    dir.handle({ type: "spot", payload: { observer: 7, target: PLAYER } });
    dir.handle({ type: "caught", payload: { npc: 7, target: PLAYER } });
    dir.handle({ type: "mission_failed", payload: { reason: "caught" } });
    dir.reset();
    expect(be.stopped).toContain("device:7");
    expect(be.stops.length).toBeGreaterThan(0);
    expect(dir.activeLoops()).toEqual([]);
    expect(dir.isCaught).toBe(false);
    expect(dir.targetTension()).toBe(0);
    expect(be.musicCmds.at(-1)).toBe("start");
    // The gate forgot its cooldowns: the caught cue plays again at once in the new run.
    expect(dir.handle({ type: "caught", payload: { npc: 7, target: PLAYER } })).toBe("played");
    expect(played().filter((s) => s === "sting.caught").length).toBe(2);
  });
  it("one caught moment gives one cue", () => {
    const { be, dir, played } = rig();
    dir.handle({ type: "caught", payload: { npc: 7, target: PLAYER } });
    expect(dir.handle({ type: "caught", payload: { npc: 8, target: PLAYER } })).toBe("silent");
    expect(dir.handle({ type: "mission_failed", payload: { reason: "caught" } })).toBe("silent");
    expect(played().filter((s) => s.startsWith("sting."))).toEqual(["sting.caught"]);
    expect(be.musicCmds).toEqual(["caught", "stop"]);
  });
  it("a footstep's echo send never goes over the cap", () => {
    expect(footstepEcho(0.45, 0.25)).toBe(FOOTSTEP_ECHO_MAX);
    expect(footstepEcho(0.02)).toBe(0.02);
    const { be, dir, advance } = rig({ zoneKindAt: () => "stairwell" });
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: 0, y: 0, actor: PLAYER } });
    advance(1);
    dir.npcMoved(7, { x: 2 * T, y: 0 });
    advance(0.5);
    dir.npcMoved(7, { x: 2 * T + 200, y: 0 });
    expect(be.plays.length).toBe(2);
    // The backend sends footstepEcho(surface, room) for a step; both halves together stay under the cap.
    for (const p of be.plays) {
      expect(p.echoSend).toBeLessThanOrEqual(FOOTSTEP_ECHO_MAX);
      expect(footstepEcho(data.footsteps.surfaces[p.surface!]!.echoSend ?? 0, p.echoSend)).toBeLessThanOrEqual(FOOTSTEP_ECHO_MAX);
    }
  });
  it("guard footsteps: one per stride, positioned, lower, gait by speed, silent past hearing reach", () => {
    const pos: Record<number, { x: number; y: number }> = { 7: { x: 3 * T, y: 0 } };
    const { be, dir, advance } = rig({ positionOf: (e) => pos[e], npcs: () => [7] });
    dir.tick(0.05);
    for (let i = 0; i < 20; i++) {
      advance(0.05);
      pos[7] = { x: pos[7]!.x + 20, y: 0 }; // 400 u/s: a patrol walk
      dir.tick(0.05);
    }
    expect(be.plays.length).toBe(Math.floor(400 / data.footsteps.strideUnits!.walk!));
    const step = be.plays[0]!;
    expect(step.sound).toBe("foot.walk");
    expect(step.pan).toBeGreaterThan(0);
    expect(step.gain).toBeLessThan(G.gain);
    expect(step.pitchSemis).toBe(G.pitchSemis);
    advance(0.5);
    expect(dir.npcMoved(7, { x: pos[7]!.x + 400, y: 0 })).toBe("played");
    expect(be.plays.at(-1)!.sound).toBe("foot.run");
    pos[7] = { x: (G.maxTiles + 1) * T, y: 0 };
    advance(0.05);
    dir.npcMoved(7, pos[7]); // a jump: no step
    advance(0.5);
    expect(dir.npcMoved(7, { x: pos[7].x + 300, y: 0 })).toBe("silent");
  });
  it("guard footsteps are limited per guard, never by another guard", () => {
    const { dir, advance } = rig();
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: T, y: 0, actor: 7 } });
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: -T, y: 0, actor: 8 } });
    advance(0.05);
    expect(dir.handle({ type: "noise", payload: { source: "footstep.walk", x: T, y: 0, actor: 7 } })).toBe("cooldown");
    expect(dir.handle({ type: "noise", payload: { source: "footstep.run", x: -T, y: 0, actor: 8 } })).toBe("cooldown");
    advance(0.2);
    expect(dir.handle({ type: "noise", payload: { source: "footstep.walk", x: T, y: 0, actor: 7 } })).toBe("played");
  });
  it("once the sim emits a guard's footsteps, movement no longer makes them (no double steps)", () => {
    const { be, dir, advance } = rig();
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: T, y: 0, actor: 7 } });
    expect(be.plays[0]!.pitchSemis).toBe(G.pitchSemis);
    for (let i = 0; i < 10; i++) {
      advance(0.1);
      expect(dir.npcMoved(7, { x: T + i * 60, y: 0 })).toBeUndefined();
    }
    expect(be.plays.length).toBe(1);
  });
  it("onCue: rings use the gameplay radius; player-only guard steps get none", () => {
    const { dir, advance } = rig();
    const cues: { sound: string; hearTiles: number; actor?: number; source: string }[] = [];
    dir.onCue = (c) => cues.push(c);
    dir.handle({ type: "landed", payload: { item: "coin", broke: false, x: 2 * T, y: 0, actor: PLAYER, radius: 4 * T } });
    advance(1);
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: T, y: 0, actor: 7, radius: 3 * T, audience: "player" } });
    expect(cues[0]).toMatchObject({ sound: "coin.land", hearTiles: 4, actor: PLAYER, source: "landed" });
    expect(cues[1]).toMatchObject({ hearTiles: 0, actor: 7, source: "footstep.walk" });
  });
  it("barks are wordless murmurs, pitched per guard, with honest captions", () => {
    for (const id of ["bark.curious", "bark.investigate", "bark.search", "bark.chase"]) {
      expect(data.sounds[id]!.layers![0]!.type, id).toBe("murmur");
      expect(data.sounds[id]!.caption, id).toMatch(/^\[.*\]$/);
    }
    const { be, dir, advance } = rig();
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "curious" } });
    advance(2);
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "curious" } });
    expect(be.plays[0]!.pitchSemis).toBe(be.plays[1]!.pitchSemis);
  });
});

// A one-room-wide wall on the line x = WALL_X (units), with an open doorway at y in [DOOR_Y0, DOOR_Y1); the same
// shape of answer the sim's soundCost gives: damping per wall crossed.
const WALL_X = 2 * T;
const DOOR_Y0 = 4 * T;
const DOOR_Y1 = 5 * T;
const WALL = data.rules.spatial.occlusion.wallCost!;
function wallCostFn(a: { x: number; y: number }, b: { x: number; y: number }): number {
  if ((a.x - WALL_X) * (b.x - WALL_X) >= 0) return 0;
  const t = (WALL_X - a.x) / (b.x - a.x);
  const y = a.y + (b.y - a.y) * t;
  return y >= DOOR_Y0 && y < DOOR_Y1 ? 0 : WALL;
}

describe("round 2: walls muffle (S1)", () => {
  const S = data.rules.spatial;
  it("an open door passes, a closed door dulls, a wall muffles harder, two walls more", () => {
    expect(occlusionFor(0, S)).toEqual({ gainDb: 0 });
    expect(occlusionFor(64, S).lowpassHz).toBeUndefined();
    expect(occlusionFor(384, S).lowpassHz).toBe(2000);
    expect(occlusionFor(512, S).lowpassHz).toBe(1200);
    expect(occlusionFor(1024, S).lowpassHz!).toBeLessThan(1200);
    expect(occlusionFor(1024, S).gainDb).toBeCloseTo(2 * occlusionFor(512, S).gainDb);
  });
  it("a guard step behind a wall is lowpassed and quieter than the same step in the room", () => {
    const { be, dir } = rig({ soundCost: wallCostFn });
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: 3 * T, y: 0, actor: 7 } });
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: -1 * T, y: 0, actor: 8 } });
    const [behind, open] = be.plays;
    expect(behind!.lowpassHz).toBe(1200);
    expect(behind!.walled).toBe(true);
    expect(open!.lowpassHz).toBeUndefined();
    expect(open!.walled).toBeUndefined();
    // 3 tiles away through a wall against 1 tile in the room: quieter by distance and by the wall.
    expect(behind!.gain).toBeLessThan(open!.gain * 10 ** (S.occlusion.gainDb / 20));
  });
  it("a bark through the doorway is not muffled", () => {
    const pos: Record<number, { x: number; y: number }> = { 7: { x: 3 * T, y: 4.5 * T } };
    const { be, dir } = rig({ soundCost: wallCostFn, positionOf: (e) => pos[e], player: () => ({ x: T, y: 4.5 * T }) });
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "curious" } });
    expect(be.plays[0]!.lowpassHz).toBeUndefined();
  });
  it("sources below the player lose top end; above stay bright", () => {
    const below = spatialize({ x: 0, y: 4 * T }, { x: 0, y: 0 }, S);
    const above = spatialize({ x: 0, y: -4 * T }, { x: 0, y: 0 }, S);
    expect(below.shelfDb).toBe(S.vertical!.shelfDb);
    expect(above.shelfDb).toBeUndefined();
    expect(below.rel).toEqual({ x: 0, y: 4 });
  });
});

describe("round 2: rings show the real reach (S10, S11)", () => {
  it("the reach stops at a wall and passes through the doorway", () => {
    const r = reachRadii({ x: T, y: 0 }, 4 * T, T, wallCostFn, REACH_RAYS);
    expect(r.length).toBe(REACH_RAYS);
    // West: open floor, full reach. East: the wall at 1 tile eats 2 tiles of a 4-tile noise.
    expect(r[REACH_RAYS / 2]).toBeCloseTo(4, 1);
    expect(r[0]!).toBeGreaterThan(1.9);
    expect(r[0]!).toBeLessThan(2.1);
  });
  it("doors, takedowns and body drops ring at their gameplay radius; a distraction rings from its stimulus", () => {
    const radius: Record<string, number> = { "door.open": 640, subdue: 384, "body.drop": 512 };
    const { dir } = rig({ hearRadius: (s) => radius[s] });
    const cues: { sound: string; hearTiles: number }[] = [];
    dir.onCue = (c) => cues.push(c);
    dir.handle({ type: "door_opened", payload: { door: 7, actor: PLAYER } });
    dir.handle({ type: "takedown", payload: { kind: "subdue", x: T, y: 0, actor: PLAYER } });
    dir.handle({ type: "body_dropped", payload: { x: T, y: 0, actor: PLAYER } });
    dir.handle({ type: "stimulus", payload: { category: "distraction", kind: "coin_land", x: 3 * T, y: 0, soundRadius: 1024 } });
    expect(cues.map((c) => c.hearTiles)).toEqual([2.5, 1.5, 2, 4]);
  });
});

describe("round 2: ambience from the map (S7)", () => {
  const sources = [
    { name: "lamp-open-2", kind: "light" as const, x: 9 * T, y: 2 * T, on: true, flicker: "buzz" },
    { name: "lamp-supply", kind: "light" as const, x: 19 * T, y: 11 * T, on: true, flicker: "dying" },
    { name: "cleaner", kind: "npc" as const, x: 8 * T, y: 4 * T, on: true, tags: ["tired"] },
  ];
  const zones = [
    { id: "lobby", kind: "lobby", rects: [{ x: 0, y: 6, w: 4, h: 6 }] },
    { id: "fire-stair", kind: "stairwell", rects: [{ x: 22, y: 8, w: 4, h: 4 }] },
  ];
  it("tubes sit at this map's flickering lamps; no harbour-4 headphones or server room on a map without them", () => {
    const ids = ambienceInstances(data, { ambientSources: () => sources, zones: () => zones }).map((i) => i.id);
    expect(ids).toContain("amb.tube.buzz@lamp-open-2");
    expect(ids).toContain("amb.tube.dying@lamp-supply");
    expect(ids).toContain("amb.stair");
    expect(ids.some((i) => i.startsWith("amb.headphones"))).toBe(false);
    expect(ids).not.toContain("amb.server");
  });
  it("headphones follow whoever has the trait", () => {
    const ids = ambienceInstances(data, { ambientSources: () => [{ name: "civ-break", kind: "npc", x: 0, y: 0, on: true, tags: ["headphones"] }], zones: () => [] }).map((i) => i.id);
    expect(ids).toContain("amb.headphones@civ-break");
  });
});

describe("round 2: voices and barks (S4, S5, S6, S17)", () => {
  it("a bark's murmur has one syllable per word of its bubble line, without the speaker's name", () => {
    const { be, dir } = rig({ lineFor: () => "Kestle: Shadow moved. Shadows don't." });
    dir.handle({ type: "state", payload: { npc: 7, from: "investigate", to: "search" } });
    expect(be.plays[0]).toMatchObject({ sound: "bark.search", words: 4, maxSec: data.murmurFit!.maxSec });
  });
  it("idle chatter makes a sound at the speaker, as long as its line", () => {
    const { be, dir } = rig();
    expect(dir.handle({ type: "chatter", payload: { npc: 7, line: "Guard: Quiet night. Don't say that. Forget I said that." } })).toBe("played");
    expect(be.plays[0]).toMatchObject({ sound: "bark.calm", words: 9 });
    expect(be.plays[0]!.pan).toBeGreaterThan(0);
  });
  it("barks go to their own voice bus; guards in one level are at least 4 semitones apart", () => {
    const { be, dir, advance } = rig({ npcs: () => [7, 8] });
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "curious" } });
    advance(2);
    dir.handle({ type: "state", payload: { npc: 8, from: "patrol", to: "curious" } });
    const [a, b] = be.plays;
    expect(Math.abs(a!.pitchSemis! - b!.pitchSemis!)).toBeGreaterThanOrEqual(4);
    expect(a!.formant).not.toBe(b!.formant);
  });
  it("the player's own steps sit on the self bus; guard steps carry the boots layer", () => {
    const { be, dir } = rig();
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: 0, y: 0, actor: PLAYER } });
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: T, y: 0, actor: 7 } });
    expect(be.plays[0]).toMatchObject({ bus: "self" });
    expect(be.plays[1]).toMatchObject({ guard: true });
    expect(be.plays[1]!.bus).toBeUndefined();
  });
});

describe("round 2: idle sounds (S2)", () => {
  it("a posted guard who never moves is heard within a few seconds; a walker is not doubled", () => {
    const pos: Record<number, { x: number; y: number }> = { 7: { x: 3 * T, y: 0 } };
    const { be, dir, advance } = rig({ positionOf: (e) => pos[e], npcs: () => [7], npcRole: () => "guard" });
    for (let i = 0; i < 400; i++) {
      advance(0.05);
      dir.tick(0.05);
    }
    const idle = be.plays.filter((p) => p.sound.startsWith("idle."));
    expect(idle.length).toBeGreaterThanOrEqual(1);
    expect(idle[0]!.pan).toBeGreaterThan(0);
  });
  it("a downed NPC makes no idle sound", () => {
    const { be, dir, advance } = rig({ npcs: () => [7], npcRole: () => undefined });
    for (let i = 0; i < 400; i++) {
      advance(0.05);
      dir.tick(0.05);
    }
    expect(be.plays.filter((p) => p.sound.startsWith("idle.")).length).toBe(0);
  });
});

describe("round 2: no double cues (S8, S9)", () => {
  it("a catch right after a spot stops the spot stinger; the caught mix takes the music down", () => {
    const { be, dir, advance } = rig();
    dir.handle({ type: "spot", payload: { observer: 7, target: PLAYER } });
    advance(0.5);
    dir.handle({ type: "caught", payload: { npc: 7, target: PLAYER } });
    expect(be.stops.length).toBe(1);
    expect(be.musicCmds).toContain("caught");
  });
  it("the radio waits for the shout; the win waits for the exit release; no chime over the book", () => {
    const { be, dir } = rig();
    dir.handle({ type: "radio_call", payload: { npc: 7 } });
    expect(be.plays[0]).toMatchObject({ sound: "radio.call", delay: 0.4 });
    dir.handle({ type: "exit_reached", payload: { actor: PLAYER } });
    dir.handle({ type: "mission_won", payload: {} });
    expect(be.plays.at(-1)!.sound).toBe("mission.won");
    expect(be.plays.at(-1)!.delay).toBeGreaterThan(1);
    dir.handle({ type: "item_picked", payload: { item: "stub-book", kind: "objective" } });
    expect(dir.handle({ type: "objective_done", payload: {} })).toBe("silent");
  });
  it("a rewind keeps the score going and seeds its tension", () => {
    const { be, dir } = rig();
    dir.handle({ type: "caught", payload: { npc: 7, target: PLAYER } });
    be.musicCmds = [];
    dir.reset({ keepMusic: true, tension: 0.42 });
    expect(be.musicCmds).toEqual(["uncaught"]);
    expect(dir.tension).toBe(0.42);
  });
  it("captions name sounds someone else made, and the player's own only where it lands away from him", () => {
    const { dir } = rig();
    const caps: string[] = [];
    dir.onCaption = (c) => caps.push(c.text);
    dir.handle({ type: "door_opened", payload: { door: 7, actor: 8 } });
    dir.handle({ type: "door_closed", payload: { door: 7, actor: PLAYER } });
    dir.handle({ type: "landed", payload: { item: "can", broke: false, x: T, y: 0, actor: PLAYER } });
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "curious" } });
    expect(caps).toEqual(["[door opens]", "[can clatters]"]);
  });
});

describe("round 3: guard reactions", () => {
  const md = readFileSync(new URL("../../../docs/EVENTS.md", import.meta.url), "utf8");
  const catalog = new Set([...md.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]!));
  const plays = (rules: { play?: string; also?: { play?: string }[] }[]) => rules.flatMap((r) => [r.play, ...(r.also ?? []).map((a) => a.play)]).filter((x): x is string => !!x);

  it.each(["stage", "spot", "lost_track", "hide_seen", "guard_missing", "door_noticed", "report", "peek", "alarm_raised", "mission_started", "caught", "radio_check"])(
    "%s maps to recipes that exist",
    (ev) => {
      const rules = data.events[ev];
      expect(rules?.length).toBeGreaterThan(0);
      // radio_check is asked of npc (team/inbox/tech.md); every other event is in the catalog.
      if (ev !== "radio_check") expect(catalog.has(ev)).toBe(true);
      for (const id of plays(rules!)) expect(data.sounds[id], id).toBeDefined();
    },
  );
  it("every rule anywhere plays a recipe that exists; every bark has a caption and a cooldown", () => {
    for (const rules of Object.values(data.events)) for (const id of plays(rules)) expect(data.sounds[id], id).toBeDefined();
    for (const [id, def] of Object.entries(data.sounds)) if (def.category === "bark") {
      expect(def.caption, id).toMatch(/^\[.+\]$/);
      expect(def.cooldown ?? 0, id).toBeGreaterThan(0);
    }
  });
  it("a calm guard jolted to alerting startles once, under the stinger; a guard already alerting does not", () => {
    const { dir, advance, played } = rig();
    dir.handle({ type: "stage", payload: { observer: 7, target: PLAYER, from: "unaware", to: "alerting" } });
    expect(played()).toEqual(["bark.startle", "sting.alerting"]);
    advance(0.4);
    dir.handle({ type: "stage", payload: { observer: 7, target: PLAYER, from: "alerting", to: "spotted" } });
    dir.handle({ type: "spot", payload: { observer: 7, target: PLAYER } });
    expect(played().filter((x) => x === "bark.startle")).toHaveLength(1);
  });
  it("spot and stage for one jump give one startle, whichever comes first", () => {
    const { dir, played } = rig();
    dir.handle({ type: "spot", payload: { observer: 7, target: PLAYER } });
    dir.handle({ type: "stage", payload: { observer: 7, target: PLAYER, from: "curious", to: "spotted" } });
    expect(played().filter((x) => x === "bark.startle")).toHaveLength(1);
  });
  it("no two barks from one guard within 1 s: a different bark waits, the same bark is dropped", () => {
    const { be, dir, advance } = rig();
    dir.handle({ type: "stage", payload: { observer: 7, target: PLAYER, from: "unaware", to: "spotted" } });
    advance(0.4);
    expect(dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "chase" } })).toBe("played");
    const chase = be.plays.find((p) => p.sound === "bark.chase")!;
    expect(chase.delay).toBeCloseTo(0.6, 5);
    advance(2);
    dir.handle({ type: "lost_track", payload: { observer: 7, target: PLAYER, x: 0, y: 0 } });
    advance(0.1);
    // Waiting 0.9 s would land it too late after the line it answers.
    expect(dir.handle({ type: "state", payload: { npc: 7, from: "chase", to: "search" } })).toBe("cooldown");
    expect(dir.handle({ type: "lost_track", payload: { observer: 8, target: PLAYER, x: 0, y: 0 } })).toBe("cooldown");
  });
  it("barks get tenser and faster with the alarm tier", () => {
    const { be, dir, advance } = rig();
    dir.handle({ type: "door_noticed", payload: { npc: 7, door: 3 } });
    advance(5);
    dir.handle({ type: "alarm_level", payload: { level: "lockdown", prev: "calm", cause: "npc", actor: 0 } });
    dir.handle({ type: "door_noticed", payload: { npc: 7, door: 3 } });
    const [calm, tense] = be.plays.filter((p) => p.sound === "bark.door");
    const L = data.barkTiers!.lockdown!;
    expect(tense!.pitchSemis! - calm!.pitchSemis!).toBeCloseTo(L.semis, 5);
    expect(tense!.rate! / calm!.rate!).toBeCloseTo(L.rate, 5);
    expect(tense!.gain).toBeGreaterThan(calm!.gain);
  });
  it("a guard pulling the player out: the cabinet yank, a grunt, and the hidden muffle lifts", () => {
    const { be, dir, played } = rig();
    dir.handle({ type: "hid", payload: { actor: PLAYER, container: 30 } });
    dir.handle({ type: "caught", payload: { npc: 7, target: PLAYER } });
    expect(played()).toEqual(expect.arrayContaining(["cabinet.yank", "bark.grunt", "sting.caught"]));
    expect(be.hidden.at(-1)).toBe(false);
  });
  it("peek creaks only for the player; reaction barks reach the host as bubbles, state barks do not", () => {
    const { dir } = rig();
    const barks: string[] = [];
    dir.onBark = (b) => barks.push(`${b.entity}:${b.text}`);
    expect(dir.handle({ type: "peek", payload: { actor: 7, door: 3 } })).toBe("no-rule");
    expect(dir.handle({ type: "peek", payload: { actor: PLAYER, door: 3 } })).toBe("played");
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "curious" } });
    dir.handle({ type: "hide_seen", payload: { observer: 8, target: PLAYER, container: 30, x: 0, y: 0 } });
    expect(barks).toEqual([`8:${data.sounds["bark.grunt"]!.caption}`]);
  });
  it("a woken guard reports over the radio, a civilian in person", () => {
    const { dir, advance, played } = rig({ assetOf: (e) => (e === 8 ? "civilian.basic" : "guard.basic") });
    dir.handle({ type: "report", payload: { npc: 7, to: 8, x: 0, y: 0 } });
    advance(3);
    dir.handle({ type: "report", payload: { npc: 8, to: 7, x: 0, y: 0 } });
    expect(played()).toEqual(["bark.report", "bark.report.civ"]);
  });
});

describe("round 3: voice profiles", () => {
  const dir = new URL("../../../../content/story/characters/", import.meta.url);
  const chars = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")) as { id: string; role: string; levels?: string[] });
  const voiced = chars.filter((c) => ["guard", "captain", "civilian", "operator"].includes(c.role));
  const V = data.characterVoices!;

  it("every named guard, captain, operator and civilian has a voice profile", () => {
    expect(voiced.length).toBeGreaterThan(10);
    for (const c of voiced) expect(V[c.id], c.id).toMatchObject({ semis: expect.any(Number), formant: expect.any(Number), rate: expect.any(Number) });
  });
  it("characters who share a level sit at least 4 semitones apart", () => {
    for (const a of voiced) for (const b of voiced) {
      if (a.id >= b.id || !a.levels?.some((l) => b.levels?.includes(l))) continue;
      expect(Math.abs(V[a.id]!.semis - V[b.id]!.semis), `${a.id} / ${b.id}`).toBeGreaterThanOrEqual(4);
    }
  });
  it("a named guard speaks with his own voice; generic guards keep the 5 profiles", () => {
    const { be, dir, advance } = rig({ npcs: () => [7, 8, 9], characterOf: (e) => (e === 7 ? "g-kestle" : e === 8 ? "g-pike" : undefined) });
    for (const npc of [7, 8, 9]) {
      dir.handle({ type: "state", payload: { npc, from: "patrol", to: "curious" } });
      advance(2);
    }
    const [k, p, g] = be.plays;
    expect(k).toMatchObject({ pitchSemis: V["g-kestle"]!.semis, formant: V["g-kestle"]!.formant, rate: V["g-kestle"]!.rate });
    expect(p).toMatchObject({ pitchSemis: V["g-pike"]!.semis, rate: V["g-pike"]!.rate });
    expect(data.voiceProfiles).toHaveLength(5);
    expect(data.voiceProfiles).toContainEqual({ semis: g!.pitchSemis, formant: g!.formant, rate: g!.rate });
  });
});

describe("no sim writes", () => {
  const deepFreeze = <T>(o: T): T => {
    if (o && typeof o === "object") {
      for (const v of Object.values(o)) deepFreeze(v);
      Object.freeze(o);
    }
    return o;
  };
  it("only listens: never emits, never mutates a payload", () => {
    const bus = new EventBus(() => 0);
    const emitted: string[] = [];
    const { dir } = rig();
    bus.on("*", (e) => void dir.handle({ type: e.type, payload: e.payload }));
    const realEmit = bus.emit.bind(bus);
    const samples: [string, unknown][] = [
      ["noise", { source: "footstep.walk", x: 10, y: 10, actor: PLAYER }],
      ["state", { npc: 7, from: "patrol", to: "chase", tick: 1 }],
      ["device_started", { device: 7, kind: "tv", actor: 0, tick: 1 }],
      ["alarm_level", { level: "lockdown", prev: "calm", cause: "panel", actor: 0, tick: 1 }],
      ["landed", { item: "bottle", broke: true, x: 5, y: 5, actor: PLAYER, entity: 0, floor: 0, tick: 1 }],
      ["caught", { npc: 7, target: PLAYER, tick: 2 }],
    ];
    for (const [type, p] of samples) realEmit(type, deepFreeze(p));
    bus.emit = ((type: string) => {
      emitted.push(type);
      return undefined as never;
    }) as typeof bus.emit;
    expect(() => bus.flush()).not.toThrow();
    expect(emitted).toEqual([]);
    expect(bus.flush()).toBe(0);
  });
});

describe("fix round 3", () => {
  const stage = (observer: number, from: string, to: string) => ({ type: "stage", payload: { observer, target: PLAYER, from, to } });

  it("S3-1: every step up the ladder is heard, each cutting the lower sting still ringing", () => {
    const { be, dir, advance, played } = rig();
    expect(dir.handle({ type: "sight", payload: { observer: 7, target: PLAYER } })).toBe("played");
    advance(0.1);
    expect(dir.handle({ type: "notice", payload: { observer: 7, target: PLAYER } })).toBe("played");
    advance(0.2);
    expect(dir.handle(stage(7, "suspicious", "alerting"))).toBe("played");
    advance(0.2);
    expect(dir.handle({ type: "spot", payload: { observer: 7, target: PLAYER } })).toBe("played");
    const stings = be.plays.filter((p) => p.sound.startsWith("sting."));
    expect(stings.map((p) => p.sound)).toEqual(["sting.curious", "sting.suspicious", "sting.alerting", "sting.spotted"]);
    expect(be.stops).toEqual(expect.arrayContaining(stings.slice(0, 3).map((p) => p.voice)));
    // A step down inside the gap is still held back.
    advance(0.2);
    expect(dir.handle({ type: "notice", payload: { observer: 8, target: PLAYER } })).toBe("stinger-gated");
    expect(played().filter((x) => x === "sting.spotted")).toHaveLength(1);
  });

  it("S3-2: a fast jump startles (calm 1.5 s ago, through suspicious); a slow build does not", () => {
    const fast = rig();
    fast.dir.handle(stage(7, "unaware", "curious"));
    fast.advance(0.3);
    fast.dir.handle(stage(7, "curious", "suspicious"));
    fast.advance(0.6);
    fast.dir.handle(stage(7, "suspicious", "alerting"));
    expect(fast.played()).toContain("bark.startle");
    const slow = rig();
    slow.dir.handle(stage(7, "curious", "suspicious"));
    slow.advance(3);
    slow.dir.handle(stage(7, "suspicious", "alerting"));
    slow.advance(0.5);
    slow.dir.handle({ type: "spot", payload: { observer: 7, target: PLAYER } });
    expect(slow.played()).not.toContain("bark.startle");
  });

  it("S3-13: a reaction bark cuts his routine bark on the same tick; chatter gives way to a report", () => {
    const { be, dir, advance, played } = rig();
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "investigate" } });
    expect(dir.handle({ type: "door_noticed", payload: { npc: 7, door: 3 } })).toBe("played");
    const inv = be.plays.find((p) => p.sound === "bark.investigate")!;
    expect(be.stops).toContain(inv.voice);
    expect(be.plays.find((p) => p.sound === "bark.door")!.delay).toBeUndefined();
    advance(5);
    dir.handle({ type: "chatter", payload: { npc: 8, line: "Guard: Quiet night." } });
    expect(dir.handle({ type: "report", payload: { npc: 8, to: 7, x: 0, y: 0 } })).toBe("played");
    expect(played()).toContain("bark.report");
  });

  it("S3-12: losing sight is a neutral tick; relief only when the last hunting guard is back on his route", () => {
    const { dir, advance, played } = rig();
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "chase" } });
    dir.handle({ type: "state", payload: { npc: 8, from: "patrol", to: "investigate" } });
    dir.handle({ type: "lost_sight", payload: { observer: 7, target: PLAYER } });
    expect(played()).toContain("sting.lost");
    expect(played()).not.toContain("sting.relief");
    advance(3);
    dir.handle({ type: "state", payload: { npc: 7, from: "chase", to: "return" } });
    expect(played()).not.toContain("sting.relief");
    advance(3);
    dir.handle({ type: "state", payload: { npc: 8, from: "investigate", to: "return" } });
    expect(played().filter((x) => x === "sting.relief")).toHaveLength(1);
  });

  it("S3-14: thoughts hum, never fitted to the bubble's words; speech is fitted", () => {
    const { be, dir, advance } = rig({ lineFor: () => "Kestle: That's not where that was." });
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "curious" } });
    advance(3);
    dir.handle({ type: "state", payload: { npc: 7, from: "investigate", to: "search" } });
    expect(be.plays[0]).toMatchObject({ sound: "bark.curious" });
    expect(be.plays[0]!.words).toBeUndefined();
    expect(be.plays[1]).toMatchObject({ sound: "bark.search", words: 5 });
    for (const id of ["bark.curious", "bark.investigate", "bark.standdown"]) expect(data.sounds[id]!.thought, id).toBe(true);
  });

  it("S3-5: a walled guard step keeps its thud layer and dips the bed harder", () => {
    const { be, dir } = rig({ soundCost: wallCostFn });
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: 3 * T, y: 0, actor: 7 } });
    dir.handle({ type: "noise", payload: { source: "footstep.walk", x: -1 * T, y: 0, actor: 8 } });
    expect(be.plays[0]!.walled).toBe(true);
    expect(be.ducks).toEqual(["ambience-6", "self-3", "ambience-3", "self-3"]);
    expect(data.footsteps.guards!.walled!.layers.length).toBeGreaterThan(0);
  });

  it("listen stance: still for 1 s, the room dips and guard sounds come up 6 dB; moving ends it", () => {
    let me = { x: 0, y: 0 };
    const pos: Record<number, { x: number; y: number }> = { 7: { x: 3 * T, y: 0 } };
    const { be, dir, advance } = rig({ player: () => me, positionOf: (e) => pos[e] });
    const step = () => dir.handle({ type: "noise", payload: { source: "footstep.walk", x: 3 * T, y: 0, actor: 7 } });
    dir.tick(0.05);
    step();
    for (let i = 0; i < 25; i++) {
      advance(0.05);
      dir.tick(0.05);
    }
    expect(be.listens).toEqual([true]);
    advance(1);
    step();
    const [moving, listening] = be.plays.filter((p) => p.sound.startsWith("foot."));
    expect(listening!.gain / moving!.gain).toBeCloseTo(10 ** (data.listen!.boostDb / 20), 3);
    me = { x: T, y: 0 };
    advance(0.05);
    dir.tick(0.05);
    expect(be.listens).toEqual([true, false]);
  });

  it("radio: control calls, the guard answers in his voice, answers vary; a missed answer squawks on the body", () => {
    const { be, dir, advance } = rig();
    const answers: string[] = [];
    for (let i = 0; i < 4; i++) {
      dir.handle({ type: "radio_check", payload: { npc: 7, x: 4 * T, y: 0 } });
      const a = be.plays.filter((p) => p.sound.startsWith("radio.checkin")).at(-1)!;
      answers.push(a.sound);
      expect(a.delay).toBeGreaterThanOrEqual(1);
      expect(a.pitchSemis).toBeDefined();
      advance(60);
    }
    expect(be.plays.filter((p) => p.sound === "radio.call.control")).toHaveLength(4);
    for (let i = 1; i < answers.length; i++) expect(answers[i]).not.toBe(answers[i - 1]);
    be.plays.length = 0;
    dir.handle({ type: "radio_check", payload: { npc: 8, missed: true, x: -4 * T, y: 0 } });
    expect(be.plays.map((p) => p.sound)).toEqual(["radio.unanswered"]);
    expect(be.plays[0]!.pan).toBeLessThan(0);
    advance(30);
    be.plays.length = 0;
    dir.handle({ type: "guard_missing", payload: { npc: 7, missing: 8, x: 0, y: 0 } });
    expect(be.plays.map((p) => p.sound).sort()).toEqual(["radio.report.missing", "radio.unanswered"]);
  });

  it("approach cue: off by default; on, a walled guard closing in sets it off, faster as he nears", () => {
    const pos: Record<number, { x: number; y: number }> = { 7: { x: 6 * T, y: 0 } };
    const { dir, advance, played } = rig({ soundCost: wallCostFn, positionOf: (e) => pos[e], npcs: () => [7], player: () => ({ x: 0, y: 0 }) });
    const walk = (sec: number) => {
      for (let i = 0; i < sec / 0.05; i++) {
        pos[7] = { x: pos[7]!.x - 0.05 * 1.2 * T, y: 0 };
        advance(0.05);
        dir.tick(0.05);
      }
    };
    walk(2);
    expect(played()).not.toContain("cue.approach");
    dir.setApproachCue(true);
    walk(1.5);
    expect(played().filter((x) => x === "cue.approach").length).toBeGreaterThanOrEqual(1);
  });

  it("S3-20: no caption for a sound too faint to hear", () => {
    const pos: Record<number, { x: number; y: number }> = { 7: { x: 13 * T, y: 0 } };
    const { dir } = rig({ positionOf: (e) => pos[e], soundCost: () => 2 * WALL });
    const caps: string[] = [];
    dir.onCaption = (c) => caps.push(c.sound);
    dir.handle({ type: "door_opened", payload: { door: 7, actor: 7 } });
    expect(caps).toEqual([]);
    pos[7] = { x: 2 * T, y: 0 };
    dir.handle({ type: "door_opened", payload: { door: 7, actor: 7 } });
  });

  it("S3-4 small-speaker rule: every cue keeps at least 30 % of its energy above 250 Hz", () => {
    const low: string[] = [];
    for (const [id, def] of Object.entries(data.sounds)) {
      if (!def.layers?.length) continue;
      const share = shareAbove(render(def, { sec: id.startsWith("drone") ? 9 : 3 }));
      if (share < 0.3) low.push(`${id} ${(share * 100).toFixed(0)}%`);
    }
    for (const [track, m] of Object.entries(data.music))
      for (const L of m.layers) {
        if (L.kind !== "steps" || L.voice.some((v) => v.freq === "note")) continue;
        const share = shareAbove(render({ layers: L.voice, seed: 1 }, { sec: 1 }));
        if (share < 0.3) low.push(`${track}:${L.id} ${(share * 100).toFixed(0)}%`);
      }
    expect(low).toEqual([]);
    // Renders every recipe in the book (over 150 now), so it needs more than the default 5 s.
  }, 30000);

  it("S3-9: every level has its own motif and the menu its own bed", () => {
    const tracks = ["prologue.harbour4", "chapter1.open-plan", "chapter1.dead-hours"].map((t) => data.music[t]!);
    const motifs = tracks.map((m) => JSON.stringify(m.layers.find((l) => l.id === "motif")));
    expect(new Set(motifs).size).toBe(3);
    expect(JSON.stringify(data.music["menu.night"]!.layers)).not.toEqual(JSON.stringify(tracks[0]!.layers.slice(0, 2)));
    expect(data.levels!["menu"]!.music).toBe("menu.night");
  });

  it("S3-24 and S3-11: the cabinet only lowpasses voices; the master has makeup gain into a limiter", () => {
    expect(data.rules.hidden.light?.voice).toBeGreaterThan(1000);
    expect(data.rules.hidden.buses).not.toContain("voice");
    expect(Number(data.buses.master)).toBe(18);
    expect(data.limiter!.thresholdDb).toBeLessThan(0);
  });
});

describe("c1-l3 Records Vault: the facility clock", () => {
  // Map entities the clock's sounds are placed at; the vault west of the player, the van and gate out east.
  const named: Record<string, number> = { "door-vault": 20, "exit-van": 21, "exit-gate": 22, "door-ramp-shutter": 23, "civ-driver": 24, "guard-sable": 7, van: 25, "console-vault": 26, "door-stair": 27 };
  const spots: Record<number, { x: number; y: number }> = { 20: { x: -5 * T, y: 0 }, 21: { x: 10 * T, y: 0 }, 22: { x: 12 * T, y: 2 * T }, 23: { x: 9 * T, y: -2 * T }, 24: { x: 10 * T, y: 1 * T }, 7: { x: 4 * T, y: 0 }, 25: { x: 11 * T, y: 0 }, 26: { x: 1 * T, y: 0 }, 27: { x: -6 * T, y: 3 * T } };
  const at = (hhmmss: string) => {
    const [h = 0, m = 0, sec = 0] = hhmmss.split(":").map(Number);
    return h * 3600 + m * 60 + sec;
  };
  const clockRig = (over: Partial<AudioListener> = {}) => {
    let ft = at("03:50");
    const r = rig({ entityNamed: (n) => named[n], positionOf: (e) => spots[e], levelId: () => "c1-l3", facilityTime: () => ft, ...over });
    return { ...r, setTime: (t: string) => ((ft = at(t)), r.dir.tick(0.05)) };
  };
  const step = (step: string, extra: Record<string, unknown> = {}) => ({ type: "clock_step", payload: { clock: "c1-l3", step, tick: 0, label: `clock.${step}`, ...extra } });
  const warn = (step: string) => ({ type: "clock_warn", payload: { clock: "c1-l3", step, tick: 0, inTicks: 200 } });

  it("each step id plays its cue, placed at its map entity, with a caption", () => {
    const want: Record<string, string> = { lock: "vault.timelock", override: "vault.timelock", shift: "clock.shift", roll: "radio.rollcall", cab: "van.cab", van: "van.pullaway", dock: "dock.shutter", stair: "stair.lock", sheet: "radio.call.urgent" };
    for (const [id, sound] of Object.entries(want)) {
      const { be, dir } = clockRig();
      const caps: string[] = [];
      dir.onCaption = (c) => caps.push(c.text);
      dir.handle(step(id));
      const p = be.plays.find((x) => x.sound === sound);
      expect(p, id).toBeDefined();
      if (id !== "shift") expect(p!.pan, id).not.toBe(0);
      if (id !== "override") expect(caps.length, id).toBeGreaterThan(0);
    }
  });

  it("the vault clunk is heard map-wide; an early-opened vault only gives a quieter clunk", () => {
    const { be, dir, advance } = clockRig();
    dir.handle(step("lock"));
    // Near the door the placed clunk is enough; the tannoy chimes after it for everyone.
    expect(be.plays.map((p) => p.sound).sort()).toEqual(["tannoy.chime", "vault.timelock"]);
    expect(be.plays.find((p) => p.sound === "tannoy.chime")!.delay).toBeGreaterThan(2);
    const far = clockRig({ player: () => ({ x: 30 * T, y: 0 }) });
    far.dir.handle(step("lock"));
    const knock = far.be.plays.find((p) => p.sound === "vault.timelock.far")!;
    expect(knock.gain).toBeGreaterThan(0.3);
    expect(knock.pan).toBeLessThan(0);
    const full = be.plays.find((p) => p.sound === "vault.timelock")!.gain;
    advance(10);
    be.plays.length = 0;
    dir.handle(step("lock", { skipped: true }));
    expect(be.plays.map((p) => p.sound)).toEqual(["vault.timelock"]);
    expect(be.plays[0]!.gain).toBeCloseTo(full * 0.5, 5);
  });

  it("the van is a beacon: cab radio from 04:05, starts and idles from 04:08, revs on its warning, pulls away at 04:10", () => {
    const { be, dir, setTime } = clockRig();
    setTime("04:04:59");
    setTime("04:05:01");
    expect(be.loops).toEqual(["cabradio=van.cabradio"]);
    setTime("04:07:59");
    setTime("04:08:01");
    expect(be.loops).toEqual(["cabradio=van.cabradio", "van=van.idle"]);
    expect(be.plays.map((p) => p.sound)).toContain("van.start");
    be.plays.length = 0;
    dir.handle(warn("van"));
    expect(be.plays.map((p) => p.sound)).toEqual(expect.arrayContaining(["clock.warn", "van.rev", "tannoy.chime"]));
    be.plays.length = 0;
    setTime("04:10");
    dir.handle(step("van"));
    expect(be.stopped).toEqual(expect.arrayContaining(["van", "cabradio"]));
    expect(be.plays.map((p) => p.sound)).toEqual(expect.arrayContaining(["gate.chain", "van.pullaway"]));
    expect(be.plays.find((p) => p.sound === "gate.chain")!.delay).toBeGreaterThan(1);
  });

  it("a facility-time jump (checkpoint, fast-forward) skips the one-shot marks but sets the loops right", () => {
    const { be, setTime } = clockRig();
    setTime("03:51");
    setTime("04:08:30");
    expect(be.plays.map((p) => p.sound)).not.toContain("van.start");
    expect(be.loops).toEqual(expect.arrayContaining(["van=van.idle", "cabradio=van.cabradio"]));
    expect(be.stopped).toContain("timelock");
  });

  it("the time lock is the level's heartbeat: ticks through the walls, a second wheel at 03:58, silence just before 04:00", () => {
    const { be, dir, setTime } = clockRig({ player: () => ({ x: 10 * T, y: 0 }), soundCost: () => 512 });
    setTime("03:51");
    expect(be.loops).toEqual(["timelock=vault.tick"]);
    setTime("03:57:59");
    setTime("03:58:01");
    expect(be.stopped).toEqual(["timelock"]);
    expect(be.loops).toContain("timelock2=vault.tick.fast");
    expect(be.plays.map((p) => p.sound)).toContain("vault.wheel");
    setTime("03:59:59");
    expect(be.stopped).toEqual(["timelock", "timelock2"]);
    // An early open stops the ticking for good.
    const early = clockRig();
    early.setTime("03:53");
    early.dir.handle(step("override"));
    early.setTime("03:53:01");
    expect(early.be.stopped).toEqual(["timelock"]);
    expect(early.be.plays.map((p) => p.sound)).toEqual(expect.arrayContaining(["vault.timelock", "vault.timelock.far"]));
    // Sable finds it off his sheet at the next roll call.
    early.dir.handle(step("sheet"));
    expect(early.be.plays.map((p) => p.sound)).toContain("radio.call.urgent");
    // The override's bolts are heard at the console, where the player stands.
    expect(early.be.plays.find((p) => p.sound === "vault.timelock.far")!.gain).toBeGreaterThan(0.3);
    void dir;
  });

  it("the lock warning locks the score to the facility seconds until the step", () => {
    const { be, dir } = clockRig();
    const locks: number[] = [];
    (be as unknown as { musicLock(s: number): void }).musicLock = (s) => void locks.push(s);
    dir.handle(warn("lock"));
    dir.handle(warn("roll"));
    expect(locks).toEqual([10]);
  });

  it("04:00 is one clunk: the vault door's own unlock and open sounds stay out, Sable grunts, the clock caption wins", () => {
    const { be, dir, advance } = clockRig();
    const caps: string[] = [];
    dir.onCaption = (c) => caps.push(c.text);
    dir.handle(step("lock"));
    dir.handle({ type: "door_unlocked", payload: { door: 20, actor: 0 } });
    dir.handle({ type: "door_opened", payload: { door: 20, actor: 0 } });
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "curious" } });
    const sounds = be.plays.map((p) => p.sound);
    expect(sounds).not.toContain("door.unlocked");
    expect(sounds).not.toContain("door.open");
    expect(sounds).toContain("bark.satisfied");
    expect(sounds).not.toContain("bark.curious");
    expect(caps).toEqual(["04:00 · [the vault lock clunks open; the tannoy chimes]"]);
    advance(5);
    dir.handle({ type: "door_opened", payload: { door: 20, actor: 0 } });
    expect(be.plays.map((p) => p.sound)).toContain("door.open");
  });

  it("warnings: one voice per step; the HUD ticks only back up the headline steps", () => {
    const { be, dir, advance } = clockRig();
    const want: Record<string, string[]> = { lock: ["clock.warn", "vault.dial"], shift: ["clock.buzzer.pre", "clock.warn"], roll: ["radio.squelch"], dock: ["dock.klaxon"], stair: ["stair.buzz"], "sable-watch": [], "sign-out": [], sheet: [], other: ["clock.warn"] };
    for (const [id, sounds] of Object.entries(want)) {
      advance(2);
      be.plays.length = 0;
      dir.handle(warn(id));
      expect(be.plays.map((p) => p.sound).sort(), id).toEqual(sounds);
    }
  });

  it("hidden steps are silent; a step's own cue plays when it names a sound; a missing entity falls back to a flat cue", () => {
    const { be, dir } = clockRig();
    for (const id of ["sable-watch", "sable-sign", "lowell-desk", "sable-missing"]) expect(dir.handle(step(id)), id).toBe("silent");
    dir.handle(step("custom", { cue: "clock.shift" }));
    expect(be.plays.map((p) => p.sound)).toEqual(["clock.shift"]);
    expect(dir.handle(step("custom2", { cue: "no.such.sound" }))).toBe("silent");
    const flat = rig({ entityNamed: () => undefined });
    flat.dir.handle(step("dock"));
    expect(flat.be.plays[0]).toMatchObject({ sound: "dock.shutter", pan: 0 });
  });

  it("the roll call still runs the radio call-and-answer per guard, after the net tone, never on top of it", () => {
    const { be, dir } = clockRig();
    dir.handle(step("roll"));
    dir.handle({ type: "radio_check", payload: { npc: 7, x: 4 * T, y: 0 } });
    expect(be.plays.map((p) => p.sound)).toEqual(expect.arrayContaining(["radio.rollcall", "radio.call.control"]));
    const net = recipeLength(data.sounds["radio.rollcall"]!);
    expect(be.plays.find((p) => p.sound === "radio.call.control")!.delay).toBeGreaterThanOrEqual(net - 0.01);
    const answer = be.plays.find((p) => p.sound.startsWith("radio.checkin"))!;
    expect(answer.delay).toBeGreaterThan(net + 1);
  });

  it("from the second roll call only the guard nearest the player answers aloud; the rest squelch", () => {
    const pos: Record<number, { x: number; y: number }> = { ...spots, 8: { x: -12 * T, y: 0 }, 9: { x: 2 * T, y: 0 } };
    const { be, dir, advance } = clockRig({ positionOf: (e) => pos[e], npcs: () => [7, 8, 9], npcRole: () => "guard" });
    const roll = () => {
      be.plays.length = 0;
      dir.handle(step("roll"));
      for (const npc of [7, 8, 9]) {
        advance(2.6);
        dir.handle({ type: "radio_check", payload: { npc } });
      }
      return be.plays.map((p) => p.sound);
    };
    expect(roll().filter((x) => x === "radio.call.control")).toHaveLength(3);
    advance(60);
    const second = roll();
    expect(second.filter((x) => x === "radio.call.control")).toHaveLength(1);
    expect(second.filter((x) => x === "radio.squelch")).toHaveLength(2);
  });

  it("a missed roll call is heard on the handset of the living guard nearest the player; so is the partner's report", () => {
    const pos: Record<number, { x: number; y: number }> = { ...spots, 8: { x: -30 * T, y: 0 }, 9: { x: 2 * T, y: 0 } };
    const { be, dir } = clockRig({ positionOf: (e) => pos[e], npcs: () => [7, 8, 9], npcRole: (e) => (e === 8 ? undefined : "guard") });
    dir.handle({ type: "radio_check", payload: { npc: 8, missed: true, x: pos[8]!.x, y: 0 } });
    const hand = be.plays.find((p) => p.sound === "radio.unanswered.handset")!;
    expect(hand.gain).toBeGreaterThan(0.3);
    expect(be.plays.find((p) => p.sound === "radio.unanswered")?.gain ?? 0).toBeLessThan(0.1);
    be.plays.length = 0;
    dir.handle({ type: "guard_missing", payload: { npc: 7, missing: 8, x: 0, y: 0 } });
    expect(be.plays.map((p) => p.sound)).toContain("radio.report.handset");
  });

  it("a ladder climbed in a blink plays only its top sting; the catch cancels a chase shout still waiting", () => {
    const { be, dir, advance } = rig();
    dir.handle({ type: "notice", payload: { observer: 7, target: PLAYER } });
    const sus = be.plays.find((p) => p.sound === "sting.suspicious")!;
    expect(sus.delay).toBeCloseTo(data.rules.stingers.collapseSec!, 5);
    advance(0.1);
    dir.handle({ type: "spot", payload: { observer: 7, target: PLAYER } });
    expect(be.stops).toContain(sus.voice);
    dir.handle({ type: "state", payload: { npc: 7, from: "patrol", to: "chase" } });
    const shout = be.plays.find((p) => p.sound === "bark.chase")!;
    expect(shout.delay).toBeGreaterThan(0);
    advance(0.2);
    dir.handle({ type: "caught", payload: { npc: 7, target: PLAYER } });
    expect(be.stops).toContain(shout.voice);
  });

  it("the van driver smokes instead of typing; Teague's coin is heard on his sweep; the basement knocks and settles", () => {
    let now = 0;
    const be = new Recorder();
    const zones = [{ id: "stacks", kind: "stacks", rects: [{ x: 0, y: 0, w: 4, h: 4 }] }, { id: "c", kind: "corridor", rects: [{ x: 4, y: 0, w: 4, h: 2 }] }];
    const pos: Record<number, { x: number; y: number }> = { 24: { x: 2 * T, y: 0 }, 8: { x: 1 * T, y: 1 * T } };
    const dir = new AudioDirector(data, be, { player: () => ({ x: 0, y: 0 }), playerId: () => PLAYER, positionOf: (e) => pos[e], npcs: () => [24, 8], npcRole: (e) => (e === 24 ? "civilian" : "guard"), characterOf: (e) => (e === 24 ? "civ-osgood" : "g-teague"), levelId: () => "c1-l3", zones: () => zones, entityNamed: () => undefined }, () => now);
    for (let i = 0; i < 1200; i++) {
      now += 0.25;
      if (i % 8 === 0) pos[8] = { x: (1 + (i % 16 ? 0.5 : 0)) * T, y: T };
      dir.tick(0.25);
    }
    const sounds = be.plays.map((p) => p.sound);
    expect(sounds.filter((x) => ["idle.lighter", "idle.exhale", "idle.scuff"].includes(x)).length).toBeGreaterThan(3);
    for (const office of ["idle.keyboard", "idle.mug", "idle.chair"]) expect(sounds, office).not.toContain(office);
    expect(sounds.filter((x) => x === "habit.coin").length).toBeGreaterThan(10);
    expect(sounds).toEqual(expect.arrayContaining(["amb.paper", "amb.pipe.knock"]));
  });

  it("a basement bed instead of the office air, room tones by zone kind, only on c1-l3", () => {
    const zones = ["stacks", "vault", "yard"].map((k) => ({ id: k, kind: k, rects: [{ x: 0, y: 0, w: 2, h: 2 }] }));
    const vault = ambienceInstances(data, { zones: () => zones, levelId: () => "c1-l3" }).map((i) => i.id);
    expect(vault).toEqual(expect.arrayContaining(["amb.basement", "amb.stacks", "amb.vault", "amb.yard"]));
    expect(vault).not.toContain("amb.air");
    const office = ambienceInstances(data, { zones: () => zones, levelId: () => "c1-l2" }).map((i) => i.id);
    expect(office).toContain("amb.air");
    expect(office.some((i) => ["amb.basement", "amb.stacks", "amb.vault", "amb.yard"].includes(i))).toBe(false);
    for (const k of ["stacks", "vault", "yard", "vehicle"]) {
      expect(data.rooms[k], k).toBeDefined();
      expect(data.footsteps.surfaceByKind![k], k).toBeDefined();
    }
  });

  it("small-speaker rule for continuous loops: the c1-l3 beds and the van idle keep 30 % above 250 Hz", () => {
    const held = { a: 0.01, d: 0.01, s: 1, hold: 2, r: 0.01 };
    const loops: [string, Layer[]][] = [
      ...["amb.basement", "amb.stacks", "amb.vault", "amb.yard"].map((id) => [id, (data.ambience[id] as AmbienceDef).voices] as [string, Layer[]]),
      ["van.idle", data.sounds["van.idle"]!.voices!],
    ];
    const low: string[] = [];
    for (const [id, voices] of loops) {
      const share = shareAbove(render({ seed: 1, layers: voices.map((v) => ({ ...v, env: held })) }, { sec: 2.2 }));
      if (share < 0.3) low.push(`${id} ${(share * 100).toFixed(0)}%`);
    }
    expect(low).toEqual([]);
  });

  it("its own motif and score; the prologue and Dead Hours no longer share pad, bell, drone, tempo or pulse", () => {
    expect(data.levels!["c1-l3"]!.music).toBe("chapter1.records-vault");
    const ids = ["prologue.harbour4", "chapter1.open-plan", "chapter1.dead-hours", "chapter1.records-vault"];
    const layer = (t: string, id: string) => JSON.stringify(data.music[t]!.layers.find((l) => l.id === id));
    expect(new Set(ids.map((t) => layer(t, "motif"))).size).toBe(4);
    for (const id of ["night", "glass", "turn", "pulse"]) {
      expect(layer("chapter1.dead-hours", id), id).not.toEqual(layer("prologue.harbour4", id));
      expect(layer("chapter1.records-vault", id), id).not.toEqual(layer("prologue.harbour4", id));
    }
    expect(data.music["chapter1.dead-hours"]!.bpm).not.toEqual(data.music["prologue.harbour4"]!.bpm);
    expect(data.music["chapter1.records-vault"]!.bpm).not.toEqual(data.music["prologue.harbour4"]!.bpm);
  });

  it("the driver's voice is low, slow and rasped, and reaches the murmur", () => {
    const { be, dir } = rig({ npcs: () => [24], characterOf: (e) => (e === 24 ? "civ-osgood" : undefined), positionOf: () => ({ x: 2 * T, y: 0 }) });
    dir.handle({ type: "state", payload: { npc: 24, from: "patrol", to: "curious" } });
    const V = data.characterVoices!["civ-osgood"]!;
    expect(be.plays[0]).toMatchObject({ pitchSemis: V.semis, rate: V.rate, breath: V.breath });
    expect(V.semis).toBeLessThanOrEqual(-8);
  });
});
