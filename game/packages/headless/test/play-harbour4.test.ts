import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Inventory, Mover, Solid, Transform } from "@llmstealth/gameplay-base";
import { Brain } from "@llmstealth/npc";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { playHash, runScript, worldEvents, type PlayStep } from "../src/play.ts";
import { PROLOGUE_MAP_URL, PROLOGUE_WALKTHROUGH } from "../src/walkthrough.ts";

// Pinned on purpose: a change means the play profile's systems (actions, rules, vision, hearing, guards, combat,
// distractions, missions), harbour-4, the design data or the demo walkthrough changed; update deliberately.
// Re-pinned 2026-12-17 (QA pass): harbour-4.json, detection.json and plugins.json changed under it, and guards now
// take a stimulus reset's ticks at its source (the coin pickup) and carry the two new Brain fields for that.
// Re-pinned 2026-12-17 (levels, critic round 1 F1/F12/F28): harbour-4 spawn moved to the open plan's dark pocket,
// the west door shut, the side door ajar, the desk guard sweeps on a route, the corridor patrol ends at (16,9); the
// demo walkthrough was rewritten for that layout and the NPC round (coin look-around, touch-only catch).
// Re-pinned 2026-12-17 (story F28): one more entity, the note-side-door sticky at (13,1), shifts entity ids.
// Re-pinned 2026-12-17 (levels, critic round 2 Q1): the prologue is now maps/harbour-4b.json with its own walkthrough
// (PROLOGUE_WALKTHROUGH, the peek route); the old harbour-4 map is an extra.
// Re-pinned 2026-12-17 (actions, critic round 2 G2/G6): sneak 30, item and switch reach 320, aim-line targeting.
// Re-pinned 2026-12-17 (levels, critic round 3): side door locked, bin off Kestle's step, peek wait 112, chase closes on a
// player pressed against a desk, restore orders work the box.
// Re-pinned 2026-12-18 (speed set B: walk 22, sneak 18, guards 12 / 6; the corridor guard starts at (10,10); storage wait 140).
const GOLDEN_PLAY = "e1b9c514a920a6af";

const rawMap = () => JSON.parse(readFileSync(PROLOGUE_MAP_URL, "utf8"));
const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));

function start() {
  const r = startDemo(data.ok ? data.data : (undefined as never), rawMap());
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.demo;
}

function play(script: readonly PlayStep[] = PROLOGUE_WALKTHROUGH) {
  const demo = start();
  const result = runScript(demo.session, script);
  return { s: demo.session, mission: demo.mission, result };
}

// Straight across the lit open plan at a run, at the desk guard: no coin, no crouch, no cover.
const CARELESS: readonly PlayStep[] = [
  { go: [1.5, 6.5], mode: "run" },
  { go: [3.5, 6.5], mode: "run" },
  { go: [3.5, 4.5], mode: "run" },
  { go: [12.5, 4.5], mode: "run" },
  { go: [12.5, 2.5], mode: "run" },
];

describe("the prologue (harbour-4b) on the play profile, driven by commands", () => {
  it("lane, keycard, peek, corridor, manager door, stub book and exit win the mission unseen", () => {
    const { s, mission, result } = play();
    expect(result).toMatchObject({ ok: true });
    const id = (n: string) => s.byName(n);
    const door = id("door-manager")!;
    const exit = id("exit-stair")!;
    const actor = s.player;
    const tick = expect.any(Number);
    const westDoor = id("door-open-plan-w")!;
    const patrol = id("guard-patrol")!;
    // The corridor guard shuts the door the player left open behind him (guard memory: he turns wary); when depends
    // on the peek wait, so it is checked apart from the player's own sequence.
    const all = worldEvents(s);
    expect(all).toContainEqual(["door_closed", { door: westDoor, actor: patrol, tick }]);
    expect(all.filter(([, p]) => (p as { actor?: number }).actor !== patrol)).toEqual([
      ["item_picked", { actor, pickup: expect.any(Number), item: "key.manager", kind: "key", tick }],
      ["door_opened", { door: westDoor, actor, tick }],
      ["door_unlocked", { door, actor, tick }],
      ["door_opened", { door, actor, tick }],
      ["door_closed", { door, actor, tick }],
      ["item_picked", { actor, pickup: expect.any(Number), item: "stub-book", kind: "document", tick }],
      ["door_opened", { door, actor, tick }],
      ["exit_reached", { actor, exit, item: "", tick }],
    ]);
    const r = mission.result();
    expect(r.phase).toBe("won");
    expect(r.objectives.filter((o) => !o.optional).every((o) => o.done)).toBe(true);
    expect(r.stats.spots).toBe(0);
    expect(r.starsEarned).toBe(2);
    expect(s.events.some((e) => e.type === "caught")).toBe(false);
  });

  it("a thrown coin sends the nearest guard to pocket it, then back to its post", () => {
    const upToCard = PROLOGUE_WALKTHROUGH.slice(0, PROLOGUE_WALKTHROUGH.findIndex((st) => "use" in st && st.use === "keycard-manager") + 1);
    // The 4 s wait (speed set B): Kestle's slower round has him on his far stop as the card is taken, past his leash
    // from the coin; he is back at his desk 2 s later.
    const upToThrow: PlayStep[] = [...upToCard, { wait: 80, mode: "crouch" }, { throw: [11.5, 0.8] }];
    // 480 ticks: the guard walks to the far corner, looks round there before pocketing (F15), then walks back (at speed
    // set B's 0.94 m/s the walks take twice the old 240).
    const { s, result } = play([...upToThrow, { wait: 480, mode: "crouch" }]);
    expect(result).toMatchObject({ ok: true });
    const guard = s.byName("guard-post")!;
    const types = s.events.filter((e) => ["stimulus", "npc_use", "item_pocketed"].includes(e.type) || (e.type === "state" && (e.payload as { npc: number }).npc === guard));
    expect(types.map((e) => [e.type, (e.payload as { to?: string; verb?: string }).to ?? (e.payload as { verb?: string }).verb ?? ""])).toEqual([
      ["stimulus", ""],
      ["state", "investigate"],
      ["npc_use", "pickup"],
      ["state", "return"],
      ["item_pocketed", ""],
      ["state", "patrol"],
    ]);
    expect(s.events.find((e) => e.type === "npc_use")!.payload).toMatchObject({ npc: guard });
  });

  it("running across the open plan at the desk guard gets the player spotted, then caught, and the mission fails", () => {
    const { s, mission, result } = play(CARELESS);
    expect(result).toMatchObject({ ok: false, caught: true });
    const spot = s.events.findIndex((e) => e.type === "spot" && (e.payload as { target: number }).target === s.player);
    const caught = s.events.findIndex((e) => e.type === "caught");
    expect(spot).toBeGreaterThanOrEqual(0);
    expect(caught).toBeGreaterThan(spot);
    expect(s.events[caught]!.payload).toMatchObject({ target: s.player });
    expect(s.events.some((e) => e.type === "exit_reached")).toBe(false);
    expect(mission.result()).toMatchObject({ phase: "failed", failReason: "caught" });
  });

  it("without the keycard the manager door stays locked", () => {
    const toDoor = PROLOGUE_WALKTHROUGH.filter((st) => !("use" in st && st.use === "keycard-manager"));
    const upToDoor = toDoor.slice(0, toDoor.findIndex((st) => "use" in st && st.use === "door-manager") + 1);
    const { s, result } = play(upToDoor);
    expect(result).toMatchObject({ ok: true });
    expect(worldEvents(s).filter(([type]) => type === "door_locked")).toEqual([["door_locked", { door: s.byName("door-manager"), actor: s.player, key: "key.manager", tick: expect.any(Number) }]]);
    expect(worldEvents(s).some(([type, p]) => type === "door_unlocked" || (type === "door_opened" && (p as { door: number }).door === s.byName("door-manager")))).toBe(false);
  });

  it("with no player around, the corridor guard walks its route end to end and stays on patrol", () => {
    const { session: s } = start();
    s.world.destroy(s.player);
    const g = s.byName("guard-patrol")!;
    const tiles: string[] = [];
    // 1400 ticks: the loop is twice as long at speed set B's 0.94 m/s.
    for (let i = 0; i < 1400; i++) {
      s.sched.step();
      const t = s.world.get(g, Transform)!;
      const k = `${Math.floor(t.x)},${Math.floor(t.y)}`;
      if (tiles.at(-1) !== k) tiles.push(k);
    }
    // Waypoints (2,10) -> (16,9), two pauses there, back; it spawns at (10,10) and heads for the nearest one first.
    const ends = tiles.filter((k) => k === "16,9" || k === "2,10");
    expect(ends.slice(0, 3)).toEqual(["16,9", "2,10", "16,9"]);
    expect(tiles).toContain("10,10");
    expect(s.world.get(g, Brain)!.state).toBe("patrol");
    expect(s.events.filter((e) => e.type === "state")).toEqual([]);
  });

  it("standing still at the spawn is safe for 60 s (F1: the spawn is out of every route's sight)", () => {
    const { s } = play([{ wait: 1200 }]);
    expect(s.events.filter((e) => ["notice", "spot", "caught"].includes(e.type) && (e.payload as { target?: number }).target === s.player)).toEqual([]);
  });

  it("characters spawn on tile centres and move with their own circle radius", () => {
    const { session: s } = start();
    const g = s.byName("guard-post")!;
    expect(s.world.get(g, Mover)!.radius).toBe(s.world.get(g, Solid)!.radius);
    const t = s.world.get(g, Transform)!;
    expect([t.x % 1, t.y % 1]).toEqual([0.5, 0.5]);
  });

  it("the same script twice gives the same state hash, pinned as the play golden", () => {
    const a = play();
    const b = play();
    expect(playHash(a.s)).toBe(playHash(b.s));
    expect(a.s.world.tick).toBe(b.s.world.tick);
    expect(playHash(a.s)).toBe(GOLDEN_PLAY);
  });
});
