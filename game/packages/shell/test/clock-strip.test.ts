import { describe, expect, it } from "vitest";
import { clockStrip, clockStripHtml, facilityClockText } from "../src/index.ts";

const H = (h: number, m: number, s = 0) => h * 3600 + m * 60 + s;

describe("facility clock HUD strip (E1)", () => {
  it("shows the facility minute and the next labelled steps with their times", () => {
    const words: Record<string, string> = { "clock.rollCall": "Roll call", "clock.shift": "Shift change" };
    const v = clockStrip(
      { now: H(3, 50, 40), upcoming: [{ step: "roll", label: "clock.rollCall", at: H(3, 51, 30), warn: false }, { step: "shift", label: "clock.shift", at: H(3, 55), warn: false }] },
      (k) => words[k] ?? k,
    );
    expect(v.time).toBe("03:50");
    expect(v.items.map((i) => `${i.text} ${i.at}`)).toEqual(["Roll call 03:51:30", "Shift change 03:55"]);
    expect(v.warn).toBe(false);
    expect(clockStripHtml(v)).toContain("Shift change <b>03:55</b>");
  });

  it("pulses when a step is inside its warning, and shows a missing key as written", () => {
    const v = clockStrip({ now: H(4, 9, 31), upcoming: [{ step: "van", label: "clock.van", at: H(4, 10), warn: true }] });
    expect(v.warn).toBe(true);
    expect(v.items[0]!.text).toBe("clock.van");
    expect(clockStripHtml(v)).toContain('class="step warn"');
  });

  it("formats facility time", () => {
    expect(facilityClockText(H(4, 0))).toBe("04:00");
    expect(facilityClockText(H(4, 0), true)).toBe("04:00:00");
    expect(facilityClockText(H(23, 59, 59) + 1)).toBe("00:00");
  });
});
