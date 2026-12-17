import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { ART_DIR, loadArtPack } from "../../../test-utils/art-pack.ts";
import { fakeCtx } from "../../../test-utils/fake-ctx.ts";
import { readJson } from "../../../test-utils/fixtures.ts";

type Prim = { t: string; w?: number; h?: number; pts?: [number, number][]; a?: number };

function area(prims: Prim[]): number {
  let sum = 0;
  for (const p of prims) {
    if (p.t === "rect") sum += (p.w ?? 0) * (p.h ?? 0);
    else if (p.t === "poly" && p.pts) {
      let s = 0;
      for (let i = 0; i < p.pts.length; i++) {
        const [x0, y0] = p.pts[i]!;
        const [x1, y1] = p.pts[(i + 1) % p.pts.length]!;
        s += x0 * y1 - x1 * y0;
      }
      sum += Math.abs(s) / 2;
    }
  }
  return sum;
}

describe("art round 3", () => {
  it("a crouched player is a clearly smaller silhouette than a standing one", () => {
    const icon = readJson(join(ART_DIR, "icons", "player.basic.json")) as { prims: Prim[]; states: { crouch: Prim[] } };
    expect(area(icon.states.crouch) / area(icon.prims)).toBeLessThan(0.7);
  });

  it("never more visible crouched in the dark than standing in the dark", () => {
    const states = readJson(join(ART_DIR, "states.json")) as Record<string, { alpha?: number }>;
    expect(states.hiddenCrouch!.alpha!).toBeLessThanOrEqual(states.hidden!.alpha!);
  });

  it("draws character glow without shadowBlur, which made 1440p GPU-bound", () => {
    const art = loadArtPack();
    const icon = art.icons.get("player.basic")!;
    const { ctx, calls } = fakeCtx();
    ctx.setTransform(40, 0, 0, 40, 0, 0);
    art.drawer!.drawIcon(ctx, icon, art, { x: 0, y: 0, rot: 0 });
    expect(calls.some((c) => c.op === "=shadowBlur" && (c.args[0] as number) > 0)).toBe(false);
  });
});
