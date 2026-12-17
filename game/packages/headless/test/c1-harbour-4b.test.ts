import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { loadLevel } from "../src/level-files.ts";
import { wireLevel } from "../src/level.ts";
import { runScript, type PlayStep } from "../src/play.ts";
import { PROLOGUE_WALKTHROUGH } from "../src/walkthrough.ts";
import { Transform } from "@llmstealth/gameplay-base";
import { runRoute, type RouteStep } from "./c1-helpers.ts";

// harbour-4b is the prologue's map (critic round 2 Q1; old harbour-4 is an extra). It reuses the harbour-4 mission
// file, so the demo data plays it as it is. The sidecar holds the route list with a scripted run per designed route.
const json = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const map = () => json("../../../maps/harbour-4b.json");
const design = json("../../../tools/maps/harbour-4b.design.json") as {
  routes: Array<{ id: string; kind: string; needs: string[]; script?: RouteStep[]; counters: Record<string, string> }>;
  guards: Array<{ id: string; counters: string[] }>;
};
const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));

const level = loadLevel("harbour-4", "harbour-4b");
if (!level.ok) throw new Error(level.errors.join("\n"));

function play(script: readonly RouteStep[]) {
  const r = startDemo(data.ok ? data.data : (undefined as never), map());
  if (!r.ok) throw new Error(r.errors.join("\n"));
  // The sidecar's wiring (Kestle props the side door) as the web demo applies it.
  const errs = wireLevel(r.demo.session, { ...(level.ok ? level.level : (undefined as never)), map: map() });
  if (errs.length) throw new Error(errs.join("\n"));
  const result = runRoute(r.demo.session, script, (s, st) => runScript(s, st), { Transform } as never);
  return { s: r.demo.session, mission: r.demo.mission, result };
}
const scripted = design.routes.filter((r) => r.script);

describe("maps/harbour-4b.json (the prologue: two ways in)", () => {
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
    // The control skips the whole corridor trip, not only the flip: an open west door is a lure of its own.
    const s = r.script!;
    const from = s.findIndex((st) => "use" in st && st.use === "door-open-plan-w");
    const to = s.findIndex((st) => "use" in st && st.use === "door-open-plan-w" && "verb" in st && st.verb === "close");
    const { result } = play([...s.slice(0, from), ...s.slice(to + 1)]);
    expect(result.ok).toBe(false);
  });

  it("the demo walkthrough is the sidecar's peek route", () => {
    expect(PROLOGUE_WALKTHROUGH).toEqual(scripted.find((r) => r.id === "route-peek-corridor")!.script);
  });

  // L11: the lure must not walk a guard into the spawn pocket, and it costs a peek: the switch is in the corridor.
  it("the light switch sits in the corridor, away from the spawn", () => {
    const ents = map().floors[0].entities as Array<{ id?: string; at: { x: number; y: number } }>;
    const at = (id: string) => ents.find((e) => e.id === id)!.at;
    const sw = at("switch-open-plan");
    const spawn = at("player-start");
    expect(Math.abs(sw.x - spawn.x) + Math.abs(sw.y - spawn.y)).toBeGreaterThanOrEqual(5);
    const corridor = (map().floors[0].zones as Array<{ id: string; rects: Array<{ x: number; y: number; w: number; h: number }> }>).find((z) => z.id === "corridor")!;
    expect(corridor.rects.some((r) => sw.x >= r.x && sw.x < r.x + r.w && sw.y >= r.y && sw.y < r.y + r.h)).toBe(true);
  });

  it("standing still at the spawn is safe for 60 s", () => {
    const { s } = play([{ wait: 1200 }]);
    expect(s.events.filter((e) => ["notice", "spot", "caught"].includes(e.type) && (e.payload as { target?: number }).target === s.player)).toEqual([]);
  });
});
