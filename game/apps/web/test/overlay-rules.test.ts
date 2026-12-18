import { describe, expect, it } from "vitest";
import { BADGE_NEAR, LABEL_BUSY_CLEAR, OVERLAY_ORDER, alertLabel, badgeShown, clearSpot, outlineColor, pickLabel, rank, roomNameAlpha } from "../src/iso/overlay-rules.js";
import { placeCard } from "../src/hud-place.js";
import { mergeRects } from "../src/iso/set-post.js";

describe("overlay priority", () => {
  it("puts threat, then the player, then the prompt above the quiet layers", () => {
    expect(OVERLAY_ORDER[0]).toBe("threat");
    expect(rank("player")).toBeLessThan(rank("prompt"));
    expect(rank("prompt")).toBeLessThan(rank("badge"));
    expect(rank("badge")).toBeLessThan(rank("roomName"));
  });
  it("shows one floating label: the highest rank, the nearest among equals", () => {
    expect(pickLabel([{ kind: "route" as const }, { kind: "lastSeen" as const }])?.kind).toBe("lastSeen");
    expect(pickLabel([{ kind: "badge" as const, d: 3 }, { kind: "badge" as const, d: 1 }])?.d).toBe(1);
    expect(pickLabel([])).toBeUndefined();
  });
  it("shows badges only near the player, or all in the plan view", () => {
    expect(badgeShown(BADGE_NEAR, false)).toBe(true);
    expect(badgeShown(BADGE_NEAR + 0.5, false)).toBe(false);
    expect(badgeShown(20, true)).toBe(true);
    expect(badgeShown(0.3, false)).toBe(false);
  });
  it("hides the player's own room name and lifts the objective's", () => {
    const here = new Set(["Dock Yard"]);
    const hot = new Set(["Records Vault"]);
    expect(roomNameAlpha("Dock Yard", here, hot)).toBe(0);
    expect(roomNameAlpha("Records Vault", here, hot)).toBeGreaterThan(roomNameAlpha("Vending Corner", here, hot));
  });
  it("speaks the meter's stage words; facility tiers and a chase keep theirs", () => {
    expect(alertLabel("calm", false, undefined)).toBeNull();
    expect(alertLabel("calm", false, "unaware")).toBeNull();
    expect(alertLabel("calm", false, "curious")).toBe("CURIOUS");
    expect(alertLabel("calm", true, "curious")).toBe("SPOTTED");
    expect(alertLabel("lockdown", false, "suspicious")).toBe("LOCKDOWN");
  });
  it("lightens the role colour for the outline, keeping its hue", () => {
    expect(outlineColor("#ffffff")).toBe("#dbdbdb");
    expect(outlineColor("#000000")).toBe("#b3b3b3");
    const lum = (h: string) => [1, 3, 5].reduce((a, i) => a + parseInt(h.slice(i, i + 2), 16), 0);
    for (const c of ["#6fcf7a", "#d9677a", "#a99be0"]) expect(lum(outlineColor(c))).toBeGreaterThanOrEqual(lum(c));
    const g = outlineColor("#6fcf7a");
    expect(parseInt(g.slice(3, 5), 16)).toBeGreaterThan(parseInt(g.slice(1, 3), 16));
  });
  it("keeps one label per entity: the route label skips spots by a guard with an icon or speech", () => {
    const busy = [{ x: 10, y: 10 }];
    expect(clearSpot([{ x: 10.5, y: 10 }, { x: 20, y: 10 }], busy)).toEqual({ x: 20, y: 10 });
    expect(clearSpot([{ x: 10 + LABEL_BUSY_CLEAR, y: 10 }], busy)).toEqual({ x: 10 + LABEL_BUSY_CLEAR, y: 10 });
    expect(clearSpot([{ x: 11, y: 10 }], busy)).toBeUndefined();
    expect(clearSpot([{ x: 11, y: 10 }], [])).toEqual({ x: 11, y: 10 });
  });
});

describe("prompt card placement", () => {
  const size = { w: 200, h: 60 };
  const view = { w: 1440, h: 900 };
  it("never covers a guard showing a stage icon", () => {
    const guardAbove = { l: 700, t: 150, r: 900, b: 290 };
    const s = placeCard(size, { x: 800, y: 300 }, { x: 800, y: 420 }, [{ l: 1200, t: 300, r: 1270, b: 500 }, guardAbove], view);
    expect(s.side).not.toBe("above");
  });
});

describe("outline boxes", () => {
  it("merges overlapping screen boxes so no pixel is searched twice", () => {
    expect(mergeRects([[0, 0, 1, 1], [0.5, 0.5, 2, 2], [5, 5, 6, 6]])).toEqual([[0, 0, 2, 2], [5, 5, 6, 6]]);
  });
});
