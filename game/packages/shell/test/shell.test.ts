import { describe, expect, it } from "vitest";
import {
  BACKUP_KEY,
  catalogFromStory,
  closesShell,
  markTip,
  storyLevels,
  tipSeen,
  CORRUPT_KEY,
  defaultSave,
  exportSave,
  importSave,
  isUnlocked,
  levelStates,
  loadSave,
  migrate,
  nextLevel,
  recordRun,
  SAVE_KEY,
  SAVE_VERSION,
  SaveError,
  writeSave,
  type KeyValueStore,
} from "../src/index.ts";

function store(init: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

const manifest = {
  chapters: [
    { id: "c1", title: "One", task: "t", levels: [{ id: "a1" }, { id: "a2" }, { id: "a3" }] },
    { id: "c2", title: "Two", task: "t", levels: [{ id: "b1" }, { id: "b2" }] },
  ],
  levels: [{ id: "b2", title: "Unbuilt" }],
};
const lvl = (id: string, next: string[]) => ({ id, title: id.toUpperCase(), stars: [{ star: 2, text: "Under {seconds} s", params: { seconds: 90 } }], unlocks: { levels: next, gadgets: [] } });
// a3 unlocks nothing; b1 is opened by a2 (a skip), b2 has no data file.
const files = { a1: lvl("a1", ["a2"]), a2: lvl("a2", ["b1"]), a3: lvl("a3", []), b1: lvl("b1", ["b2"]) };
const catalog = catalogFromStory(manifest, files);

describe("save migration", () => {
  it("lifts a v1 save to the current version", () => {
    const v1 = { version: 1, audio: { master: 0.5, music: 2, sfx: 0.3, muted: true }, levels: { a1: { stars: 2, bestMs: 81234 } }, lastLevel: "a1" };
    const s = migrate(v1);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.settings.audio).toEqual({ master: 0.5, music: 1, sfx: 0.3, muted: true, headphones: false, approachCue: false });
    expect(s.settings.access.subtitles).toBe(false);
    expect(s.progress.a1).toEqual({ cleared: true, stars: [true, true, false], bestTimeS: 81.2, gadgets: [] });
    expect(s.lastLevel).toBe("a1");
    expect(s.checkpoint).toBeNull();
  });

  it("treats unversioned data as v1", () => {
    expect(migrate({ levels: { a1: { stars: 1 } } }).progress.a1?.cleared).toBe(true);
  });

  it("rejects a save from a newer build and non-objects", () => {
    expect(() => migrate({ version: SAVE_VERSION + 1 })).toThrow(SaveError);
    expect(() => migrate([1, 2])).toThrow(SaveError);
    expect(() => migrate("x")).toThrow(SaveError);
  });

  it("repairs bad fields one by one instead of dropping the save", () => {
    const s = migrate({ version: SAVE_VERSION, settings: { audio: { master: "loud" }, access: { textScale: 1.28, crouchMode: "sideways" } }, progress: { a1: { stars: [true, "yes", true], bestTimeS: -4 } } });
    expect(s.settings.audio.master).toBe(defaultSave().settings.audio.master);
    expect(s.settings.access.textScale).toBe(1.3);
    expect(s.settings.access.crouchMode).toBe("toggle");
    expect(s.progress.a1).toEqual({ cleared: true, stars: [true, false, true], bestTimeS: null, gadgets: [] });
  });
});

describe("save round trip", () => {
  it("export then import gives the same save", () => {
    let s = defaultSave("2026-12-17T00:00:00.000Z");
    s = recordRun(s, { levelId: "a1", stars: [true, false, true], timeS: 70.5, gadgets: ["lockpick"] });
    s = { ...s, checkpoint: { levelId: "a2", checkpointId: "cp1", tick: 300, savedAt: "x" }, settings: { ...s.settings, access: { ...s.settings.access, detectPalette: "cbSafe", runMode: "toggle" } } };
    expect(importSave(exportSave(s))).toEqual(s);
  });

  it("write then load through the store", () => {
    const st = store();
    const s = recordRun(defaultSave(), { levelId: "a1", stars: [true, true, true], timeS: 50 });
    writeSave(st, s);
    const back = loadSave(st);
    expect(back.notice).toBe("ok");
    expect(back.save.progress).toEqual(s.progress);
  });

  it("import refuses text that is not a save", () => {
    expect(() => importSave("not json")).toThrow(SaveError);
  });

  it("a worse run never takes stars, gadgets or a best time away", () => {
    let s = recordRun(defaultSave(), { levelId: "a1", stars: [true, true, false], timeS: 60, gadgets: ["g"] });
    s = recordRun(s, { levelId: "a1", stars: [true, false, true], timeS: 90 });
    s = recordRun(s, { levelId: "a1", stars: [false, false, false], timeS: 10 });
    expect(s.progress.a1).toEqual({ cleared: true, stars: [true, true, true], bestTimeS: 60, gadgets: ["g"] });
  });
});

describe("corrupt save recovery", () => {
  it("restores the backup and keeps the broken text aside", () => {
    const st = store();
    const good = recordRun(defaultSave(), { levelId: "a1", stars: [true, false, false], timeS: 99 });
    writeSave(st, good);
    writeSave(st, recordRun(good, { levelId: "a2", stars: [true, false, false], timeS: 99 }));
    st.setItem(SAVE_KEY, '{"version":2,"progress":');
    const r = loadSave(st);
    expect(r.notice).toBe("restoredBackup");
    expect(r.save.progress.a1?.cleared).toBe(true);
    expect(st.getItem(CORRUPT_KEY)).toBe('{"version":2,"progress":');
    expect(loadSave(st).notice).toBe("ok");
  });

  it("starts fresh when both copies are unreadable", () => {
    const st = store({ [SAVE_KEY]: "garbage", [BACKUP_KEY]: "[]" });
    const r = loadSave(st);
    expect(r.notice).toBe("reset");
    expect(r.save.progress).toEqual({});
    expect(st.getItem(CORRUPT_KEY)).toBe("garbage");
  });

  it("an empty store is a fresh start, not a recovery", () => {
    expect(loadSave(store()).notice).toBe("fresh");
  });

  it("an unreadable save is never rotated into the backup", () => {
    const st = store({ [SAVE_KEY]: "garbage" });
    writeSave(st, defaultSave());
    expect(st.getItem(BACKUP_KEY)).toBeNull();
  });
});

describe("unlock rules", () => {
  const lock = (s: ReturnType<typeof defaultSave>) => Object.fromEntries(levelStates(catalog, s).map((x) => [x.level.id, x.lock]));

  it("only the first level is open on a new save; levels without data are unavailable", () => {
    expect(lock(defaultSave())).toEqual({ a1: "open", a2: "locked", a3: "locked", b1: "locked", b2: "unavailable" });
  });

  it("clearing a level opens what it lists in unlocks.levels", () => {
    const s = recordRun(defaultSave(), { levelId: "a1", stars: [true, false, false], timeS: 1 });
    expect(isUnlocked(catalog, s, "a2")).toBe(true);
    const s2 = recordRun(s, { levelId: "a2", stars: [true, false, false], timeS: 1 });
    expect(isUnlocked(catalog, s2, "b1")).toBe(true);
  });

  it("a level nobody lists falls back to the previous level being cleared", () => {
    const s = recordRun(defaultSave(), { levelId: "a2", stars: [true, false, false], timeS: 1 });
    expect(isUnlocked(catalog, s, "a3")).toBe(true);
    expect(levelStates(catalog, defaultSave()).find((x) => x.level.id === "a3")?.needs?.id).toBe("a2");
  });

  it("a failed run does not unlock anything", () => {
    const s = recordRun(defaultSave(), { levelId: "a1", stars: [false, true, true], timeS: 1 });
    expect(isUnlocked(catalog, s, "a2")).toBe(false);
  });

  it("a cleared level stays open even if content stops pointing at it", () => {
    const s = { ...defaultSave(), progress: { b1: { cleared: true, stars: [true, false, false] as [boolean, boolean, boolean], bestTimeS: 5, gadgets: [] } } };
    expect(isUnlocked(catalog, s, "b1")).toBe(true);
    expect(isUnlocked(catalog, s, "b2")).toBe(false);
  });

  it("Play picks the first open level not yet cleared", () => {
    expect(nextLevel(catalog, defaultSave())?.id).toBe("a1");
    const s = recordRun(defaultSave(), { levelId: "a1", stars: [true, false, false], timeS: 1 });
    expect(nextLevel(catalog, s)?.id).toBe("a2");
  });

  it("fills star goal text from level params", () => {
    expect(catalog.chapters[0]?.levels[0]?.goals[0]?.text).toBe("Under 90 s");
  });
});

describe("screen flow (critic round 2 U1)", () => {
  it("a start that opened the briefing keeps it open; one that opened nothing closes the shell", () => {
    expect(closesShell("play", true)).toBe(false);
    expect(closesShell("continue", true)).toBe(false);
    expect(closesShell("restart", true)).toBe(false);
    expect(closesShell("play", false)).toBe(true);
    expect(closesShell("begin", false)).toBe(true);
    expect(closesShell("resume", false)).toBe(true);
    expect(closesShell("quit", false)).toBe(false);
    expect(closesShell("settings", false)).toBe(false);
  });
});

describe("settings defaults (critic round 2)", () => {
  it("sound captions on, bark subtitles off, show all guards off, sneak held", () => {
    const a = defaultSave().settings.access;
    expect(a.soundCaptions).toBe(true);
    expect(a.subtitles).toBe(false);
    expect(a.showAllGuards).toBe(false);
    expect(a.sneakMode).toBe("hold");
  });

  it("an older save without the new fields gets the defaults, and the new fields survive a round trip", () => {
    const s = migrate({ version: SAVE_VERSION, settings: { access: { subtitles: true } } });
    expect(s.settings.access).toMatchObject({ subtitles: true, soundCaptions: true, showAllGuards: false });
    const t = { ...s, settings: { ...s.settings, access: { ...s.settings.access, showAllGuards: true, soundCaptions: false } } };
    expect(importSave(exportSave(t)).settings.access).toMatchObject({ showAllGuards: true, soundCaptions: false });
  });
});

describe("first-time prompts and the setup card", () => {
  it("a tip is stored once and stays seen after a reload", () => {
    let s = defaultSave();
    expect(tipSeen(s, "peek")).toBe(false);
    s = markTip(s, "peek");
    s = markTip(s, "peek");
    expect(s.tips).toEqual(["peek"]);
    const st = store();
    writeSave(st, s);
    expect(tipSeen(loadSave(st).save, "peek")).toBe(true);
    expect(tipSeen(loadSave(st).save, "coin")).toBe(false);
  });

  it("a fresh save asks the setup card; a save with progress from before the card does not", () => {
    expect(defaultSave().onboarded).toBe(false);
    expect(migrate({ version: SAVE_VERSION, progress: { a1: { stars: [true, false, false] } } }).onboarded).toBe(true);
    expect(migrate({ version: SAVE_VERSION }).onboarded).toBe(false);
  });
});

describe("totals skip extras (critic round 2 U15)", () => {
  it("storyLevels leaves out chapters marked extra", () => {
    const c = { chapters: [...catalog.chapters, { id: "x", title: "Extras", task: "", extra: true, levels: [{ ...catalog.chapters[0]!.levels[0]!, id: "t1", chapterId: "x" }] }] };
    expect(storyLevels(c).map((l) => l.id)).not.toContain("t1");
    expect(storyLevels(c)).toHaveLength(5);
  });
});
