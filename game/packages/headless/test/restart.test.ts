import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { playHash, runScript, type PlayStep } from "../src/play.ts";
import { HARBOUR4_MAP_URL } from "../src/walkthrough.ts";

const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));
const start = () => {
  const r = startDemo(data.ok ? data.data : (undefined as never), JSON.parse(readFileSync(HARBOUR4_MAP_URL, "utf8")));
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.demo;
};
const CARELESS: readonly PlayStep[] = [
  { go: [3.5, 9.5], mode: "run" },
  { go: [3.5, 8.5], mode: "run" },
  { go: [3.5, 4.5], mode: "run" },
  { go: [12.5, 4.5], mode: "run" },
];

describe("restart after being caught", () => {
  it("is a fresh load: same hash at tick 0 and the same run after it, with one caught per run", () => {
    const fresh = start();
    const hash0 = playHash(fresh.session);
    const first = runScript(fresh.session, CARELESS);
    expect(first).toMatchObject({ ok: false, caught: true });
    runScript(fresh.session, [{ wait: 40 }]);
    expect(fresh.session.events.filter((e) => e.type === "caught")).toHaveLength(1);
    const end = playHash(fresh.session);

    for (let i = 0; i < 5; i++) {
      const again = start();
      expect(playHash(again.session)).toBe(hash0);
      expect(again.session.world.tick).toBe(0);
      expect(runScript(again.session, CARELESS)).toEqual(first);
      runScript(again.session, [{ wait: 40 }]);
      expect(again.session.events.filter((e) => e.type === "caught")).toHaveLength(1);
      expect(playHash(again.session)).toBe(end);
      expect(again.mission.result().phase).toBe("failed");
    }
  });
});
