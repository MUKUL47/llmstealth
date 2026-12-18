import { describe, expect, it } from "vitest";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { runScript, type PlayStep } from "../src/play.ts";
import { Transform } from "@llmstealth/gameplay-base";
import { designOf, loadStatic, missionOf, planSteps, rawMap, runRoute, storyOf, type Plan } from "./c1-helpers.ts";

const ID = "c1-l1";
const st = loadStatic(ID);
const design = designOf(ID);
const story = storyOf(ID);
const start = st.entAt("player-start")!;

// Lockpick is not in the engine yet; a lockpick route may pass any key door.
const keysFor = (needs: string[]) => (needs.includes("lockpick") ? [...new Set([...st.lockedKey.values()])] : needs);

describe("maps/c1-l1.json (Open Plan)", () => {
  it("validates with no errors or warnings and spawns every entity", () => {
    const v = st.validate();
    expect(v.ok ? v.warnings : v.errors).toEqual([]);
    expect(st.s.entities).toHaveLength(st.ents.length);
  });

  it("has no guards, one cleaner on a route, one spawn and the two exits the design names", () => {
    expect(st.ents.filter((e) => e.asset === "guard.basic")).toEqual([]);
    const civs = st.ents.filter((e) => e.asset === "civilian.basic");
    expect(civs.map((c) => c.id)).toEqual(["cleaner"]);
    expect(st.map.routes!.some((r) => r.id === civs[0]!.overrides?.["routine.route"])).toBe(true);
    expect(st.ents.filter((e) => e.asset === "player.spawn")).toHaveLength(1);
    expect(st.ents.filter((e) => e.asset === "stairs.basic").map((e) => e.id).sort()).toEqual([...design.exits].sort());
  });

  it("wires the mission to the story ids", () => {
    const m = missionOf(ID) as { objectives: Array<{ id: string; optional?: boolean }> };
    const ids = m.objectives.map((o) => o.id).sort();
    expect(ids).toEqual([...Object.keys(story.objectivesText), ...Object.keys(story.optionalText)].sort());
    expect(m.objectives.filter((o) => o.optional).map((o) => o.id)).toEqual(Object.keys(story.optionalText));
  });

  it("every free tile is reachable from the start once the records card is held", () => {
    const { d } = st.dist(start, ["key.records"]);
    const missed: string[] = [];
    for (let y = 0; y < st.H; y++) for (let x = 0; x < st.W; x++) if (st.free(x, y) && !d.has(st.key(x, y))) missed.push(st.key(x, y));
    expect(missed).toEqual([]);
  });

  it("the keycard is outside the records wing, reachable without it, 15-35 path tiles from the lock, and hinted", () => {
    expect(st.pathLen(start, "keycard-records")).toBeLessThan(Infinity);
    expect(st.pathLen(start, "data-drive")).toBe(Infinity);
    // The lock is used from the corridor side of the door edge, one tile north of the door's own tile.
    const door = st.entAt("door-records")!;
    const n = Math.min(...st.useTiles("keycard-records").map((t) => st.dist(t).d.get(st.key(door.x, door.y - 1)) ?? Infinity));
    expect(n >= 15 && n <= 35, `${n} path tiles`).toBe(true);
    for (const h of design.keyHints as Array<{ notes: string[] }>) for (const note of h.notes) expect(st.entAt(note)).toBeDefined();
  });

  it("the drive, the 3 chips and both exits are reachable with the card", () => {
    for (const id of ["data-drive", "chip-1", "chip-2", "chip-3", ...design.exits]) expect(st.pathLen(start, id, ["key.records"]), id).toBeLessThan(Infinity);
  });

  it("walks every designed route, entering records through 2+ different doors", () => {
    const toObj = design.routes.filter((r) => r.to === "objective");
    expect(new Set(toObj.map((r) => r.entry)).size).toBeGreaterThanOrEqual(2);
    for (const r of design.routes) {
      let total = 0;
      for (let i = 1; i < r.waypoints.length; i++) total += st.dist(r.waypoints[i - 1]!, keysFor(r.needs)).d.get(st.key(r.waypoints[i]!.x, r.waypoints[i]!.y)) ?? Infinity;
      expect(total, r.id).toBeLessThan(Infinity);
    }
    expect(new Set(design.routes.filter((r) => r.kind === "escape").map((r) => r.to)).size).toBeGreaterThanOrEqual(2);
  });

  it("lists a purpose for every object and has a non-rectangular room", () => {
    const missing = st.ents.filter((e) => !(e.id && design.purposeById[e.id]) && !design.purposeByAsset[e.asset]).map((e) => `${e.asset}@${e.at.x},${e.at.y}`);
    expect(missing).toEqual([]);
    expect(st.floor.zones!.some((z) => z.rects.length > 1)).toBe(true);
  });

  it("a scripted run takes the card, the drive and all 3 chips and wins with 3 stars", () => {
    const data = loadDemoData();
    if (!data.ok) throw new Error(data.errors.join("\n"));
    const r = startDemo({ ...data.data, mission: missionOf(ID) }, rawMap(ID));
    if (!r.ok) throw new Error(r.errors.join("\n"));
    // Mags stops by the keycard desk on her loop (critic round 3 LI-16): wait for her to go down the corridor.
    const plan: Plan[] = [
      { to: "note-reception" },
      { raw: { until: { npc: "cleaner", in: [12, 5, 20, 10] }, max: 1600, mode: "walk" } } as unknown as Plan,
      { to: "keycard-records" },
      { to: "chip-1", keys: ["key.records"] },
      // Speed set B: the walk is slower than the cleaner's round, so let her pass east again before the hall.
      { raw: { until: { npc: "cleaner", in: [12, 5, 20, 10] }, max: 1600, mode: "walk" } } as unknown as Plan,
      { to: "chip-2" },
      { to: "data-drive" },
      { to: "chip-3" },
      { to: "exit-fire" },
    ];
    const res = runRoute(r.demo.session, planSteps(st, start, plan), (s, steps) => runScript(s, steps as PlayStep[]), { Transform } as never);
    expect(res).toMatchObject({ ok: true });
    const out = r.demo.mission.result();
    expect(out.phase).toBe("won");
    expect(out.objectives.every((o) => o.done)).toBe(true);
    expect(out.starsEarned).toBe(3);
  });
});
