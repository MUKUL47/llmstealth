import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { runScript, type PlayStep } from "../src/play.ts";

// harbour-4b is a PROPOSAL variant of the prologue (critic round 1 F33). It reuses the harbour-4 mission file, so the
// demo data plays it as it is. The sidecar holds the route list with a scripted run per designed route.
const json = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const map = () => json("../../../maps/harbour-4b.json");
const design = json("../../../tools/maps/harbour-4b.design.json") as {
  routes: Array<{ id: string; kind: string; needs: string[]; script?: PlayStep[]; counters: Record<string, string> }>;
  guards: Array<{ id: string; counters: string[] }>;
};
const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));

function play(script: readonly PlayStep[]) {
  const r = startDemo(data.ok ? data.data : (undefined as never), map());
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const result = runScript(r.demo.session, script);
  return { s: r.demo.session, mission: r.demo.mission, result };
}
const scripted = design.routes.filter((r) => r.script);

describe("maps/harbour-4b.json (proposal: two ways in)", () => {
  it("lists at least 2 scripted routes, one of them a tool combination, and a counter for every guard", () => {
    expect(scripted.length).toBeGreaterThanOrEqual(2);
    expect(scripted.some((r) => r.needs.includes("switch-open-plan"))).toBe(true);
    const placed = (map().floors[0].entities as Array<{ asset: string; id?: string }>).filter((e) => ["guard.basic", "civilian.basic"].includes(e.asset));
    for (const g of placed) expect(design.guards.find((d) => d.id === g.id)?.counters.length, g.id).toBeGreaterThan(0);
  });

  for (const r of scripted) {
    it(`${r.id} wins unseen`, () => {
      const { s, mission, result } = play(r.script!);
      expect(result).toMatchObject({ ok: true });
      expect(mission.result()).toMatchObject({ phase: "won", stats: { spots: 0 } });
      expect(s.events.some((e) => e.type === "caught")).toBe(false);
    });
  }

  it("the side door needs the lights lure: without it the desk guard blocks the doorway", () => {
    const r = scripted.find((x) => x.id === "route-lights-side-door")!;
    const { result } = play(r.script!.filter((st) => !("use" in st && st.use === "switch-open-plan")));
    expect(result.ok).toBe(false);
  });

  it("standing still at the spawn is safe for 60 s", () => {
    const { s } = play([{ wait: 1200 }]);
    expect(s.events.filter((e) => ["notice", "spot", "caught"].includes(e.type) && (e.payload as { target?: number }).target === s.player)).toEqual([]);
  });
});
