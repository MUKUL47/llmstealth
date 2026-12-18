import { describe, expect, it } from "vitest";
import { defaultSettings } from "@llmstealth/shell";
import { pressToggles, type GaitToggles } from "../src/gait-toggles.js";

const off: GaitToggles = { run: false, crouch: false, sneak: false };
const crouchOnly: GaitToggles = { run: false, crouch: true, sneak: false };
const allToggle: GaitToggles = { run: true, crouch: true, sneak: true };

describe("crouch is a toggle (DESIGN, critic 3D round 1)", () => {
  it("defaults to toggle in fresh settings", () => {
    expect(defaultSettings().access.crouchMode).toBe("toggle");
  });

  it("a press crouches, holding or releasing keeps it, a second press stands", () => {
    let s = pressToggles(off, crouchOnly, crouchOnly);
    expect(s.crouch).toBe(true);
    s = pressToggles(s, crouchOnly, off);
    expect(s.crouch).toBe(true);
    s = pressToggles(s, crouchOnly, crouchOnly);
    expect(s.crouch).toBe(false);
  });

  it("crouching ends a toggled run and sneak; a toggled run stands up", () => {
    const crouched = pressToggles({ run: true, crouch: false, sneak: true }, allToggle, crouchOnly);
    expect(crouched).toEqual({ run: false, crouch: true, sneak: false });
    expect(pressToggles(crouched, allToggle, { run: true, crouch: false, sneak: false })).toEqual({ run: true, crouch: false, sneak: false });
  });

  it("in hold mode a press changes nothing here", () => {
    expect(pressToggles(off, off, crouchOnly)).toEqual(off);
  });
});
