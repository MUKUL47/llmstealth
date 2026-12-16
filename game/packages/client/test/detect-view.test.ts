import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseMap } from "@llmstealth/schema";
import { bindOccupancy } from "@llmstealth/gameplay-base";
import { LightFieldCache, attachSenses, bootContent, detectView, lightBand, type DetectionConfig } from "../src/index.ts";
import { DEFAULT_CONTENT_PLUGINS } from "../../headless/src/content-host.ts";

const map = parseMap(JSON.parse(readFileSync(new URL("../../../maps/harbour-4.json", import.meta.url), "utf8")));
const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;

// harbour-4 with the demo's stand-in setup: guards get observers, the player is a bare world entity.
function setup() {
  const b = bootContent(map as never, DEFAULT_CONTENT_PLUGINS);
  if (b.failed) throw new Error(b.failed.errors.join("\n"));
  const w = b.world;
  bindOccupancy(w, map);
  const senses = attachSenses(w, cfg);
  const role = w.componentType("role")!;
  const obs = w.componentType("observer")!;
  const tr = w.componentType("transform")!;
  const guard = b.index.get("guard-post")!;
  for (const id of b.entities) if ((w.get(id, role) as { kind: string } | undefined)?.kind === "guard") w.add(id, obs, { kind: "guard", cosHalf: cfg.observers.guard.cosHalf, range: cfg.observers.guard.rangeUnits, active: true });
  const player = w.create();
  w.add(player, tr, { x: 1.5, y: 14.5, floor: 0, rot: 0 });
  w.add(player, role, { kind: "player" });
  const pt = w.get(player, tr) as { x: number; y: number };
  let tick = 0;
  const run = (n: number) => {
    for (let i = 0; i < n; i++) senses.step(++tick);
  };
  const field = new LightFieldCache();
  const view = () => detectView(w, cfg, map, { floor: 0, player, lightField: field });
  return { w, guard, pt, run, view, field };
}

describe("C04.L4 detection views", () => {
  it("gives each guard an observer view in tiles and 0..1, facing from transform.rot", () => {
    const { view, guard } = setup();
    const o = view().observers.find((x) => x.id === guard)!;
    expect(o).toMatchObject({ kind: "guard", x: 13, y: 4, rot: 180, cosHalf: 0.853, range: 6, rangeFloor: 0.3, active: true, overhead: false, meter: 0, stage: "unaware" });
    expect(view().stages.map((s) => s.id)).toEqual(cfg.stages.map((s) => s.id));
  });

  it("fills the meter while the player stands in the cone, holds, then drains; the HUD follows the highest stage", () => {
    const { view, pt, run, guard } = setup();
    // 1.25 tiles straight ahead: inside the dark floor of the range, so seen whatever the light.
    pt.x = 11.75;
    pt.y = 4;
    run(4);
    let o = view().observers.find((x) => x.id === guard)!;
    expect(o.inSight).toBe(true);
    expect(o.meter).toBeGreaterThan(0);
    run(400);
    o = view().observers.find((x) => x.id === guard)!;
    expect(o.meter).toBe(1);
    expect(o.stage).toBe("spotted");
    expect(view().hud).toMatchObject({ stage: "spotted", pips: 3, maxPips: 3, meter: 1 });
    pt.x = 13.5;
    pt.y = 13.5;
    run(2);
    o = view().observers.find((x) => x.id === guard)!;
    expect(o).toMatchObject({ inSight: false, hold: true, meter: 1 });
  });

  it("a meter below full holds for holdTicks, then drains with hold off", () => {
    const { view, pt, run, guard } = setup();
    pt.x = 11.75;
    pt.y = 4;
    run(2);
    pt.x = 13.5;
    pt.y = 13.5;
    run(1);
    const held = view().observers.find((x) => x.id === guard)!;
    expect(held.hold).toBe(true);
    run(cfg.observers.guard.holdTicks + 2);
    const draining = view().observers.find((x) => x.id === guard)!;
    expect(draining.hold).toBe(false);
    expect(draining.meter).toBeLessThan(held.meter);
  });

  it("light field matches the sim's light rule at tile centres and is rebuilt only when a light changes", () => {
    const { w, view, field } = setup();
    const f = view().lightField!;
    expect(f.w * f.h).toBe(map.size.w * map.size.h);
    expect(Math.max(...Array.from(f.values))).toBeGreaterThan(0);
    view();
    expect(field.builds).toBe(1);
    const L = w.componentType("light")!;
    const lamp = w.query(L).find((e) => (w.get(e, L) as { on: boolean; flicker: string }).flicker !== "screen")!;
    (w.get(lamp, L) as { on: boolean }).on = false;
    view();
    expect(field.builds).toBe(2);
  });

  it("names the light band from detection.json", () => {
    expect([lightBand(cfg, 0), lightBand(cfg, cfg.light.bands.dark), lightBand(cfg, cfg.light.bands.dim)]).toEqual(["dark", "dim", "lit"]);
  });
});
