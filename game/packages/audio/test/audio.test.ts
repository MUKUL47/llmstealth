import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EventBus } from "@llmstealth/core";
import {
  AudioDirector,
  FOOTSTEP_ECHO_MAX,
  footstepEcho,
  VoiceGate,
  falloff,
  panFor,
  pickRule,
  recipeLength,
  spatialize,
  type AudioBackend,
  type AudioListener,
  type PlayRequest,
  type SoundsData,
} from "../src/index.ts";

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
  it("stingers: highest stage only, a minimum gap, no repeat of a stage", () => {
    const { dir, advance, played } = rig();
    dir.handle({ type: "spot", payload: { observer: 7 } });
    advance(2);
    expect(dir.handle({ type: "sight", payload: { observer: 8 } })).toBe("stinger-gated");
    advance(0.2);
    expect(dir.handle({ type: "spot", payload: { observer: 8 } })).toBe("stinger-gated");
    advance(20);
    expect(dir.handle({ type: "sight", payload: { observer: 8 } })).toBe("played");
    advance(0.5);
    expect(dir.handle({ type: "notice", payload: { observer: 8 } })).toBe("stinger-gated");
    expect(played()).toEqual(["sting.spotted", "sting.curious"]);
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
    expect(played()).toEqual(["sting.caught"]);
    expect(be.musicCmds).toEqual(["stop"]);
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
