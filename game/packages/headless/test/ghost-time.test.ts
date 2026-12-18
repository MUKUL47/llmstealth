import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Campaign bible 3c: each non-breather level's ghost win time is at least 1.2x the last non-breather's, read from the
// sidecars' 40-seed soaks. The prologue is exempt (owner call 2026-12-18: a tutorial, slow by nature). Breathers sit
// lower on purpose and are marked by a written `breather` reason in their sidecar; any other level opts out only with
// a written "n/a: ..." ghostTimeRule.
const RATIO = 1.2;
const root = new URL("../../../../", import.meta.url);
const json = (rel: string) => JSON.parse(readFileSync(new URL(rel, root), "utf8"));
const sidecarUrl = (map: string) => new URL(`game/tools/maps/${map}.design.json`, root);

interface Sidecar { ghostTimeRule?: string; breather?: string; soak?: { ghostMedianWinSeconds?: number } }
const campaign = json("content/story/campaign.json") as { prologue: { mission: string }; chapters: Array<{ levels: string[] }> };
const prologueMap = (json(`content/story/${campaign.prologue.mission}`) as { map: string }).map;
const levels = campaign.chapters.flatMap((c) => c.levels).filter((id) => existsSync(sidecarUrl(id)));
const sidecar = (map: string) => JSON.parse(readFileSync(sidecarUrl(map), "utf8")) as Sidecar;
const exempt = (s: Sidecar) => typeof s.ghostTimeRule === "string" && /^n\/a: \S/.test(s.ghostTimeRule);
const breather = (s: Sidecar) => typeof s.breather === "string" && s.breather.trim().length > 0;

describe(`ghost win time grows at least ${RATIO}x per level (campaign bible 3c)`, () => {
  it("the prologue is exempt, with the reason written in its sidecar", () => {
    expect(exempt(sidecar(prologueMap)), `${prologueMap} ghostTimeRule`).toBe(true);
  });

  it("c1-l1 (Open Plan) is marked a breather, so the chain skips it", () => {
    expect(levels[0]).toBe("c1-l1");
    expect(breather(sidecar("c1-l1"))).toBe(true);
  });

  it("each built non-breather level's ghost median is at least 1.2x the last counted one", () => {
    let last: { id: string; s: number } | undefined;
    let counted = 0;
    for (const id of levels) {
      const sc = sidecar(id);
      if (exempt(sc) || breather(sc)) continue;
      counted++;
      const s = sc.soak?.ghostMedianWinSeconds;
      expect(s, `${id} soak.ghostMedianWinSeconds`).toBeTypeOf("number");
      if (last) expect(s!, `${id} ${s} s vs ${last.id} ${last.s} s`).toBeGreaterThanOrEqual(RATIO * last.s);
      last = { id, s: s! };
    }
    expect(counted, "non-breather levels in the chain").toBeGreaterThanOrEqual(2);
  });
});
