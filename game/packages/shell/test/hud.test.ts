import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PromptLatch, alarmFull, alarmStrip, assistDetection, backFallback, coldOpen, defaultSave, isAssisted, migrate, peekMatchesCard, textBudget, tipAllowed, type TipGate } from "../src/index.ts";
import { loadDemoData } from "../../headless/src/profile.ts";
import { startDemo } from "../../headless/src/demo.ts";
import { playHash, runScript, type PlayStep } from "../../headless/src/play.ts";
import { HARBOUR4_MAP_URL } from "../../headless/src/walkthrough.ts";

describe("alarm strip (U3-2)", () => {
  it("calm has no clock and no bar", () => {
    const v = alarmStrip({ level: "calm", ticks: 0 }, 0);
    expect(v).toMatchObject({ tier: "calm", label: "CALM", clock: null, frac: 0, note: null });
  });

  it("alert counts down from its full length and drains the bar", () => {
    let full = alarmFull(undefined, { level: "alert", ticks: 1200 });
    full = alarmFull(full, { level: "alert", ticks: 1160 });
    const v = alarmStrip({ level: "alert", ticks: 1160 }, full.full);
    expect(v.clock).toBe("0:58");
    expect(v.frac).toBeCloseTo(1160 / 1200);
    expect(v.note).toMatch(/looking/);
  });

  it("a new tier restarts the full length; lockdown says exits are watched", () => {
    const full = alarmFull({ level: "alert", full: 1200 }, { level: "lockdown", ticks: 2400 });
    expect(full.full).toBe(2400);
    const v = alarmStrip({ level: "lockdown", ticks: 2240 }, full.full);
    expect(v).toMatchObject({ tier: "lockdown", clock: "1:52" });
    expect(v.note).toMatch(/exits watched/i);
  });

  it("a chaser is named with what to do", () => {
    expect(alarmStrip({ level: "alert", ticks: 100 }, 1200, { chaser: "Kestle" }).note).toBe("Kestle is after you: break his line of sight");
    expect(alarmStrip(undefined, 0, { searching: 2 }).note).toBe("2 guards searching");
  });

  it("names the worst live state, the lockdown's real closures, an errand and facility time (U4-8, U4-9)", () => {
    expect(alarmStrip(undefined, 0, { chaser: "Lowell" }).label).toBe("HUNTED");
    expect(alarmStrip(undefined, 0, { searching: 1 }).label).toBe("SEARCHING");
    expect(alarmStrip(undefined, 0, { errand: "Lowell · fixing the breaker" })).toMatchObject({ label: "CALM", note: "Lowell · fixing the breaker" });
    expect(alarmStrip({ level: "lockdown", ticks: 2280 }, 2400, { shut: ["Ramp shutter down"], until: "03:58" })).toMatchObject({ note: "Ramp shutter down · exits watched", clock: "until 03:58" });
  });

  it("an unknown level reads as calm", () => {
    expect(alarmStrip({ level: "weird", ticks: 50 }, 50).tier).toBe("calm");
  });
});

describe("tip gating (U3-5)", () => {
  const calm: TipGate = { stage: "unaware", alarm: "calm", overlay: false, tabHeld: false, movedAgoMs: 500, textGroups: 2 };
  it("shows in a calm moment after a move", () => expect(tipAllowed(calm)).toBe(true));
  it("waits while anyone is past curious, the alarm is up, or someone hunts", () => {
    expect(tipAllowed({ ...calm, stage: "curious" })).toBe(true);
    expect(tipAllowed({ ...calm, stage: "suspicious" })).toBe(false);
    expect(tipAllowed({ ...calm, stage: "spotted" })).toBe(false);
    expect(tipAllowed({ ...calm, alarm: "alert" })).toBe(false);
    expect(tipAllowed({ ...calm, hunted: true })).toBe(false);
  });
  it("waits under an overlay or Tab, before any move, and with the screen full", () => {
    expect(tipAllowed({ ...calm, overlay: true })).toBe(false);
    expect(tipAllowed({ ...calm, tabHeld: true })).toBe(false);
    expect(tipAllowed({ ...calm, movedAgoMs: Infinity })).toBe(false);
    expect(tipAllowed({ ...calm, movedAgoMs: 2500 })).toBe(false);
    expect(tipAllowed({ ...calm, textGroups: 4 })).toBe(false);
  });
  it("the text budget keeps the first four groups in priority order", () => {
    const b = textBudget([["objective", true], ["prompt", true], ["alarm", false], ["caption", true], ["float", true], ["tip", true], ["room", true]]);
    expect([...b]).toEqual(["objective", "prompt", "caption", "float"]);
  });
});

describe("prompt and use key share one target (U3-10)", () => {
  type P = { target: number; verb: string };
  const door: P = { target: 11, verb: "close" };
  const guard: P = { target: 7, verb: "subdue" };

  it("what the card shows is what E reads, frame by frame", () => {
    const l = new PromptLatch<P>(250);
    expect(l.pick(door, false, 0, () => door)).toBe(door);
    expect(l.shown).toBe(door);
    // Another plain candidate inside the hold window: the card keeps the door, and so does E.
    expect(l.pick({ target: 12, verb: "take" }, false, 100, (t) => (t === 11 ? door : undefined))).toBe(door);
    expect(l.shown?.target).toBe(11);
  });

  it("a valid take-down takes the card at once, so E never acts on the stale door", () => {
    const l = new PromptLatch<P>(250);
    l.pick(door, false, 0, () => door);
    expect(l.pick(guard, true, 50, () => door)).toBe(guard);
    expect(l.shown).toBe(guard);
  });

  it("after the hold window the fresh target wins", () => {
    const l = new PromptLatch<P>(250);
    l.pick(door, false, 0, () => door);
    const note = { target: 12, verb: "take" };
    expect(l.pick(note, false, 300, () => door)).toBe(note);
  });

  it("a held peek only goes to the card's door", () => {
    expect(peekMatchesCard(11, 11)).toBe(true);
    expect(peekMatchesCard(11, 14)).toBe(false);
    expect(peekMatchesCard(undefined, 11)).toBe(false);
    expect(peekMatchesCard(11, undefined)).toBe(false);
  });
});

describe("menus (U3-1, UI-1)", () => {
  it("Back with nothing under a menu goes to the title", () => {
    expect(backFallback("levels", true)).toBe("title");
    expect(backFallback("settings", true)).toBe("title");
    expect(backFallback("levels", false)).toBeNull();
    expect(backFallback("title", true)).toBeNull();
    expect(backFallback("pause", true)).toBeNull();
  });
  it("cold open on a fresh save only", () => {
    expect(coldOpen(defaultSave())).toBe(true);
    expect(coldOpen({ ...defaultSave(), introSeen: true })).toBe(false);
    // A save from before the field that already played lands on the title.
    expect(coldOpen(migrate({ version: 2, progress: { a1: { cleared: true, stars: [true, false, false] } } }))).toBe(false);
  });
});

describe("assists (UI-16)", () => {
  const data = loadDemoData();
  if (!data.ok) throw new Error(data.errors.join("\n"));
  const map = JSON.parse(readFileSync(HARBOUR4_MAP_URL, "utf8"));
  const STEPS: readonly PlayStep[] = [{ wait: 20 }, { go: [1.5, 6.5], mode: "run" }, { go: [3.5, 6.5], mode: "run" }, { go: [3.5, 4.5], mode: "walk" }, { wait: 120 }];
  const run = (detection: typeof data.data.detection) => {
    const r = startDemo({ ...data.data, detection }, map, 7);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    runScript(r.demo.session, STEPS);
    return { hash: playHash(r.demo.session), events: r.demo.session.events.length };
  };

  it("at 100 % the detection config is the same object, so an unassisted run is unchanged", () => {
    const d = data.data.detection;
    expect(assistDetection(d, "normal", 1)).toBe(d);
    expect(run(assistDetection(d, "normal", 1))).toEqual(run(d));
  });

  it("an assisted run is itself deterministic, and only the chosen difficulty's speed changes", () => {
    const d = data.data.detection;
    const slow = assistDetection(d, "normal", 0.5);
    expect(slow.difficulty.normal).toBe(Math.round(d.difficulty.normal! * 0.5));
    expect(slow.difficulty.hard).toBe(d.difficulty.hard);
    expect(d.difficulty.normal).toBe(1000);
    expect(run(slow)).toEqual(run(slow));
  });

  it("only help counts as assisted", () => {
    expect(isAssisted({ detection: 1, gameSpeed: 1, keepStars: false })).toBe(false);
    expect(isAssisted({ detection: 1.5, gameSpeed: 1, keepStars: false })).toBe(false);
    expect(isAssisted({ detection: 0.75, gameSpeed: 1, keepStars: false })).toBe(true);
    expect(isAssisted({ detection: 1, gameSpeed: 0.8, keepStars: false })).toBe(true);
    expect(isAssisted({ detection: 1, gameSpeed: 1, keepStars: true })).toBe(true);
  });

  it("assist settings survive a save round trip and bad values fall back", () => {
    const s = migrate({ ...defaultSave(), settings: { assist: { detection: 0.74, gameSpeed: 3, keepStars: "yes" } } });
    expect(s.settings.assist).toEqual({ detection: 0.75, gameSpeed: 1, keepStars: false });
  });
});
