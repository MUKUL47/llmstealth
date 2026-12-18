import { describe, expect, it } from "vitest";
import * as THREE from "../src/iso/vendor/three.module.js";
import type { AnimRole } from "../src/iso/anim-driver.js";
import { OUTLINE_ROLES } from "../src/iso/stealth-view.js";
import { gateLamps } from "../src/iso/look.js";

describe("shader warm-up list", () => {
  it("covers the rim of every character role", () => {
    const roles: Record<AnimRole, true> = { player: true, guard: true, civilian: true };
    for (const r of Object.keys(roles)) expect(OUTLINE_ROLES).toContain(r);
  });
});

describe("set shader lamp gate", () => {
  const POINT = "#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )";
  const SPOT = "#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )";
  for (const [name, src] of [
    ["chunk include", "void main() {\n#include <lights_fragment_begin>\n}"],
    ["expanded chunk (lamp mask patched first)", `void main() {\n${THREE.ShaderChunk.lights_fragment_begin}\n}`],
  ] as const) {
    it(`wraps only the point-light loop: ${name}`, () => {
      const out = gateLamps(src);
      const gate = out.indexOf("if ( !ngNoLamps ) {");
      expect(gate).toBeGreaterThan(-1);
      expect(gate).toBeLessThan(out.indexOf(POINT));
      const close = out.indexOf("\n}", out.indexOf("#pragma unroll_loop_end", out.indexOf(POINT)));
      expect(close).toBeLessThan(out.indexOf(SPOT));
      expect(out.split("{").length).toBe(out.split("}").length);
    });
  }
});
