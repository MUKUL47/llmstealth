import { describe, expect, it } from "vitest";
import { clockStampText, clockStrip, clockStripHtml, facilityClockText, scheduleRail, scheduleRailHtml } from "../src/index.ts";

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
    expect(clockStripHtml(v)).toContain("Shift change</span> <b>03:55</b>");
    // The card carries seconds, as the steps do (U4-7).
    expect(clockStripHtml(v)).toContain(">03:50:40<");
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

  it("counts the first step down in real seconds inside 30 s, and only the first (U4-7)", () => {
    const v = clockStrip({ now: H(3, 51, 6), upcoming: [{ step: "roll", label: "r", at: H(3, 51, 30), warn: true, inSeconds: 7.2 }, { step: "shift", label: "s", at: H(3, 55), warn: false, inSeconds: 28 }] });
    expect(v.items.map((i) => i.countdown)).toEqual(["0:08", null]);
    expect(clockStripHtml(v)).toContain('<span class="cd">in 0:08</span>');
  });

  it("strikes a step whose consequence already happened and stops warning for it (U4-4)", () => {
    const v = clockStrip({ now: H(3, 59, 40), upcoming: [{ step: "lock", label: "Vault opens", at: H(4, 0), warn: true, inSeconds: 6, done: "open early" }] });
    expect(v.warn).toBe(false);
    expect(v.items[0]).toMatchObject({ done: "open early", countdown: null });
    expect(clockStripHtml(v)).toContain('class="step done"');
  });

  it("shows a roll call's cost, lasting chips and the stamp of a step that fired (U4-10, UI4-5)", () => {
    const v = clockStrip({ now: H(3, 52, 20), upcoming: [{ step: "roll", label: "Roll call", at: H(3, 55, 15), warn: false, cost: "1 won't answer" }], chips: ["Ramp shut"], stamp: clockStampText("dock", "clock.dock", H(3, 52, 15)) });
    const html = clockStripHtml(v);
    expect(html).toContain('class="step cost"');
    expect(html).toContain("1 won't answer");
    expect(html).toContain('<span class="chip">Ramp shut</span>');
    expect(html).toContain('<span class="stamp">03:52:15 · Ramp shut</span>');
    expect(clockStampText("van", "clock.van", H(4, 10))).toBe("04:10 · Van gone · gate open");
    expect(clockStampText("other", "clock.x", H(4, 1), () => "Other")).toBe("04:01 · Other");
  });

  it("lays the night out as a rail with a now needle and rows in time order (UI4-1)", () => {
    const v = scheduleRail({ start: H(3, 50), end: H(4, 10), now: H(4, 0), rows: [{ at: H(4, 10), text: "Van leaves" }, { at: H(3, 55), text: "Shift change", state: "done" }] });
    expect(v.from).toBe("03:50");
    expect(v.to).toBe("04:10");
    expect(v.now).toBeCloseTo(0.5);
    expect(v.rows.map((r) => r.text)).toEqual(["Shift change", "Van leaves"]);
    const html = scheduleRailHtml(v);
    expect(html).toContain('class="needle" style="left:50.0%"');
    expect(html).toContain('<li class="done"><b>03:55</b> Shift change</li>');
  });
});
