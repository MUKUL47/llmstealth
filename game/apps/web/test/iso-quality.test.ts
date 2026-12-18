import { describe, expect, it } from "vitest";
import { classifyDraw } from "../src/iso/perf-probe.js";
import { DEFAULT_TIER, dprOverride, nextTier, outlinePx, pickTier, renderPixelRatio } from "../src/iso/quality.js";

describe("graphics tiers", () => {
  it("renders native by default and only low caps the ratio", () => {
    expect(DEFAULT_TIER).toBe("native");
    expect(renderPixelRatio(1.5, "native")).toBe(1.5);
    expect(renderPixelRatio(2, "native")).toBe(2);
    expect(renderPixelRatio(1.5, "low")).toBe(1);
    expect(renderPixelRatio(1, "native")).toBe(1);
  });
  it("lets ?dpr= override the cap within sane bounds", () => {
    expect(renderPixelRatio(2, "native", 1)).toBe(1);
    expect(renderPixelRatio(2, "low", 9)).toBe(3);
    expect(dprOverride("?dpr=0.75")).toBe(0.75);
    expect(dprOverride("?dpr=x")).toBeUndefined();
  });
  it("picks URL, then the old isoq, then the saved choice, then native; old names map to native", () => {
    expect(pickTier("?gfx=high", "low")).toEqual({ tier: "native", pinned: true });
    expect(pickTier("?gfx=medium", null)).toEqual({ tier: "native", pinned: true });
    expect(pickTier("?isoq=low", null)).toEqual({ tier: "low", pinned: true });
    expect(pickTier("", "medium")).toEqual({ tier: "native", pinned: true });
    expect(pickTier("", "junk")).toEqual({ tier: DEFAULT_TIER, pinned: false });
  });
  it("toggles low and native", () => {
    expect(nextTier("low")).toBe("native");
    expect(nextTier("native")).toBe("low");
  });
  it("draws the outline 2 CSS px wide in whole device pixels", () => {
    expect(outlinePx(1)).toBe(2);
    expect(outlinePx(1.5)).toBe(3);
    expect(outlinePx(2)).toBe(4);
    expect(outlinePx(0.25)).toBe(1);
  });
});

describe("perf probe billing", () => {
  it("bills outline, look, characters and overlays apart from the set", () => {
    expect(classifyDraw({}, { depthFunc: 6 }, "set", true)).toBe("rim");
    expect(classifyDraw({ isSkinnedMesh: true }, { side: 1, type: "MeshNormalMaterial" }, undefined, true)).toBe("hull");
    expect(classifyDraw({}, {}, "look", true)).toBe("look");
    expect(classifyDraw({ isSkinnedMesh: true }, {}, "set", true)).toBe("chars");
    expect(classifyDraw({}, { transparent: true }, "set", true)).toBe("overlay");
    expect(classifyDraw({}, {}, "set", true)).toBe("set");
    expect(classifyDraw({}, {}, undefined, false)).toBe("post");
  });
});
