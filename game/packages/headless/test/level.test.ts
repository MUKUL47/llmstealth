import { describe, expect, it } from "vitest";
import { Transform } from "@llmstealth/gameplay-base";
import { Circuit, Fuse } from "@llmstealth/world-rules";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { runScript } from "../src/play.ts";
import { loadLevel } from "../src/level-files.ts";
import { mergeLevel, wireLevel, type LevelDef } from "../src/level.ts";
import { designOf, storyOf } from "./c1-helpers.ts";

const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));

function level(id: string): LevelDef {
  const r = loadLevel(id);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.level;
}

function start(l: LevelDef) {
  const r = startDemo({ ...(data.ok ? data.data : (undefined as never)), mission: l.mission, parTimeSeconds: l.parTimeSeconds }, l.map);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  expect(wireLevel(r.demo.session, l)).toEqual([]);
  return r.demo;
}

describe("loadLevel", () => {
  it("takes a full mission file as it is", () => {
    const l = level("harbour-4");
    expect(l.mission.id).toBe("harbour-4");
    expect(l.circuits).toEqual([]);
  });

  it("merges the story level file with the design sidecar's objectives, texts and par", () => {
    const l = level("c1-l1");
    const design = designOf("c1-l1");
    const story = storyOf("c1-l1");
    const objs = l.mission.objectives as Array<Record<string, unknown>>;
    expect(objs.map((o) => [o.id, o.type, o.params])).toEqual(design.mission.objectives.map((o) => [o.id, o.type, o.params]));
    expect(objs.find((o) => o.id === "take-drive")!.text).toBe(story.objectivesText["take-drive"]);
    expect(objs.find((o) => o.id === "find-chips")!.text).toBe("Find the hidden data chips (3)");
    expect((l.mission.stars as Array<{ text: string }>).map((s) => s.text)).toEqual(["Escape with the drive", "The cleaner never saw you", "Find all 3 data chips"]);
    expect(l.mission.contract).toEqual(story.contract);
    expect(l.parTimeSeconds).toBe((design.par as { seconds: number }).seconds);
    expect(l.title).toBe("Open Plan");
  });

  it("wires c1-l2's circuit members and fuse box from the sidecar", () => {
    const l = level("c1-l2");
    expect(l.circuits.length).toBeGreaterThan(0);
    const s = start(l).session;
    for (const m of l.circuits[0]!.members) expect(s.world.get(s.byName(m)!, Circuit)?.id).toBe(l.circuits[0]!.id);
    const box = l.fuseBoxes[0]!;
    expect(s.world.get(s.byName(box.standIn)!, Fuse)).toMatchObject({ circuit: box.circuit, powered: true });
  });

  it("reports what is missing", () => {
    expect(mergeLevel({ id: "c9-l9", map: {} })).toMatchObject({ ok: false });
    expect(loadLevel("c9-l9")).toMatchObject({ ok: false, errors: ["level c9-l9: no map at maps/c9-l9.json"] });
  });
});

describe("rules.zones", () => {
  it("reading the server terminal completes harbour-4's optional read-backup-log and emits read", () => {
    const demo = start(level("harbour-4"));
    const s = demo.session;
    const t = s.world.get(s.player, Transform)!;
    // Next to the terminal, past the guards; the run is about the objective, not the route.
    Object.assign(t, { x: 19.5, y: 10.5 });
    const r = runScript(s, [{ wait: 2 }, { use: "terminal-server", verb: "read" }]);
    expect(r).toMatchObject({ ok: true });
    const term = s.byName("terminal-server");
    expect(s.events.some((e) => e.type === "read" && (e.payload as { target: number }).target === term)).toBe(true);
    expect(demo.mission.result().objectives.find((o) => o.id === "read-backup-log")?.done).toBe(true);
  });

  it("emits zone_entered once per zone change of the player", () => {
    const s = start(level("harbour-4")).session;
    const t = s.world.get(s.player, Transform)!;
    runScript(s, [{ wait: 3 }]);
    Object.assign(t, { x: 19.5, y: 10.5 });
    runScript(s, [{ wait: 3 }]);
    const mine = s.events.filter((e) => e.type === "zone_entered" && (e.payload as { actor: number }).actor === s.player).map((e) => (e.payload as { zone: string }).zone);
    expect(mine).toHaveLength(2);
    expect(mine[1]).toBe("server");
  });
});
