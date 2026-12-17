import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadDemoData } from "../../headless/src/profile.ts";
import { startDemo } from "../../headless/src/demo.ts";
import { loadLevel } from "../../headless/src/level-files.ts";
import { wireLevel } from "../../headless/src/level.ts";
import { STYLES, runBot } from "../src/index.ts";

// Balance guardrail (critic round 3 LI-19, owner Q5): each level's bot win rates must stay inside the band its design
// sidecar declares (`band`: [min, max] percent per style), so an engine round that moves a level out of band fails here
// instead of rotting silently in the sidecar's soak block. Seeds 1..10 per style on the web demo's setup (the same as
// tools/maps/c1-soak.mjs), so a result is exact and repeatable; re-soak 40 per style with that tool for the sidecar.
const SEEDS = 10;
const STYLE_IDS = ["ghost", "normal", "reckless"] as const;

export interface BandCase { map: string; story: string }
type Band = Partial<Record<(typeof STYLE_IDS)[number], [number, number]>>;

const json = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));

export function winRate(c: BandCase, style: (typeof STYLE_IDS)[number], seeds = SEEDS): number {
  const raw = json(`../../../maps/${c.map}.json`);
  const design = json(`../../../tools/maps/${c.map}.design.json`) as { objective: { entity: string }; clock?: unknown; bot?: { lockSettleTicks?: number; avoid?: Array<{ rect: [number, number, number, number]; cost: number }> } };
  const lv = loadLevel(c.story, c.map);
  if (!lv.ok) throw new Error(lv.errors.join("\n"));
  let wins = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const r = startDemo({ ...(data.ok ? data.data : (undefined as never)), mission: lv.level.mission, parTimeSeconds: lv.level.parTimeSeconds }, raw, seed);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    const errs = wireLevel(r.demo.session, { ...lv.level, map: raw });
    if (errs.length) throw new Error(errs.join("\n"));
    const res = runBot(r.demo.session, { map: c.map, style: STYLES[style]!, seed, size: raw.size, objective: design.objective.entity, maxTicks: 8000, waitForLocks: design.clock !== undefined, lockSettleTicks: design.bot?.lockSettleTicks, avoid: design.bot?.avoid });
    if (res.outcome === "win") wins++;
  }
  return (100 * wins) / seeds;
}

// One test file per level (soak-band-<map>.test.ts) so vitest runs the levels in parallel.
export function bandSuite(c: BandCase): void {
  const band = (json(`../../../tools/maps/${c.map}.design.json`) as { band?: Band }).band;
  describe(`soak band ${c.map}: bot win rates stay inside the sidecar band (${SEEDS} seeds per style)`, () => {
    it("declares a band", () => expect(band).toBeDefined());
    for (const style of STYLE_IDS) {
      const b = band?.[style];
      if (!b) continue;
      it(`${style} wins ${b[0]}-${b[1]}%`, () => {
        const rate = winRate(c, style);
        expect(rate, `${c.map} ${style} ${rate}%`).toBeGreaterThanOrEqual(b[0]);
        expect(rate, `${c.map} ${style} ${rate}%`).toBeLessThanOrEqual(b[1]);
      }, 300_000);
    }
  });
}
