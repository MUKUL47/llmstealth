import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Role, Transform } from "@llmstealth/gameplay-base";
import { directorRecordOf } from "@llmstealth/plugins";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { playHash } from "../src/play.ts";
import { HARBOUR4_MAP_URL } from "../src/walkthrough.ts";

const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));

// A guard "finds" a body next to it at tick 40, then the run goes on; the director (rules backend) answers inside
// the sim, so the whole run is a pure function of the seed.
function run(seed: number) {
  const r = startDemo(data.ok ? data.data : (undefined as never), JSON.parse(readFileSync(HARBOUR4_MAP_URL, "utf8")), seed);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const s = r.demo.session;
  const finder = s.world.query(Role, Transform).find((e) => s.world.get(e, Role)!.kind === "guard")!;
  for (let i = 0; i < 300; i++) {
    if (i === 40) {
      const t = s.world.get(finder, Transform)!;
      s.sched.bus.emit("body_found", { npc: finder, body: 9999, x: Math.round(t.x * 256), y: Math.round(t.y * 256), tick: s.world.tick });
    }
    s.sched.step();
  }
  return { s, plugins: r.demo.plugins };
}

describe("director.core in the play profile", () => {
  it("answers a body_found with a decision through the rules backend, and the run is deterministic", () => {
    const a = run(1);
    const b = run(1);
    const decisions = a.s.events.filter((e) => e.type === "director_decision");
    expect(decisions.length).toBe(1);
    expect((decisions[0]!.payload as { backend: string }).backend).toBe("rules");
    expect((decisions[0]!.payload as { kind: string }).kind).not.toBe("none");
    expect(directorRecordOf(a.plugins)?.length).toBe(1);
    expect(playHash(a.s)).toBe(playHash(b.s));
    expect(b.s.events.map((e) => e.type)).toEqual(a.s.events.map((e) => e.type));
  });
});
