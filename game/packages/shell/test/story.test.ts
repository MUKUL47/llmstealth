import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { caughtView, leadBook, rewindLabel, chatterClock, ledgerColumn, overheardCaption, debriefView, defaultSave, levelStates, mapExits, nextAfter, nextLevel, recordRun, storyCatalog, storyChatter, storyDocument, storyLevel, storyRadio } from "../src/index.ts";

const STORY = fileURLToPath(new URL("../../../../content/story/", import.meta.url));
const MAPS = fileURLToPath(new URL("../../../maps/", import.meta.url));
const read = (p: string): unknown => JSON.parse(readFileSync(p, "utf8"));
const strings = read(STORY + "strings/en.json");
const manifest = read(STORY + "manifest.json") as { levels: { id: string; file: string }[]; prologue: { id: string; mission: string } };
const levels = Object.fromEntries(manifest.levels.map((l) => [l.id, read(STORY + l.file)]));
const mission = read(STORY + manifest.prologue.mission);
const docs = read(STORY + "documents.json");
const characters = readdirSync(STORY + "characters").map((f) => read(STORY + "characters/" + f));
const pools = readdirSync(STORY + "chatter").map((f) => read(STORY + "chatter/" + f));

const h4 = storyLevel({ mission, strings });
const l1 = storyLevel({ level: levels["c1-l1"], strings });
const l2 = storyLevel({ level: levels["c1-l2"], strings });

describe("story level view", () => {
  it("resolves the prologue mission through strings and tokens", () => {
    expect(h4.ref).toBe("HO-0100");
    expect(h4.title).toBe("Carbon Copy");
    expect(h4.client?.name).toBe("Halyard Office");
    expect(h4.briefing[1]).toBe("Tidewell facilities, Harbour Street, floor 4.");
    expect(h4.briefing.at(-1)).toBe(h4.motif);
    expect(h4.objectives.map((o) => o.optional)).toEqual([false, false, true]);
    expect(h4.cast["guard-post"]).toBe("g-kestle");
  });

  it("reads a chapter level file and fills objective counts from star params", () => {
    expect(l1.objectives.find((o) => o.id === "find-chips")?.text).toBe("Find the hidden data chips (3)");
    expect(l1.receipt.ghost).toBe("Nothing to file.");
    expect(l1.objectives.find((o) => o.id === "escape")?.text).toMatch(/ or /);
  });
});

describe("debrief", () => {
  const all = { objectives: h4.objectives.map((o) => ({ id: o.id, done: true })), stars: h4.stars.map((s) => ({ kind: s.kind, met: true })), stats: { ticks: 2400, spots: 0 } };

  it("keeps the prologue gap: 4,800 received, 3,000 paid, and Tally points at the stub match", () => {
    const v = debriefView({ levelId: "harbour-4", story: h4, result: all });
    expect(v.paid).toBe(3000);
    expect(v.remitted).toBe(4800);
    expect(v.tally).toBe("4,800. same as every stub. and 451 was blank.");
    expect(v.earned).toEqual([true, true, true]);
    expect(v.style).toBe("ghost");
    expect(v.timeS).toBe(120);
  });

  it("shows notices, the never-noticed badge and par only when given (G3-3, LI-14)", () => {
    const v = debriefView({ levelId: "harbour-4", story: h4, result: { ...all, stats: { ...all.stats, noticed: 0 }, badges: ["never-noticed"] }, parSeconds: 130 });
    expect([v.noticed, v.neverNoticed, v.parS]).toEqual([0, true, 130]);
    const w = debriefView({ levelId: "harbour-4", story: h4, result: { ...all, stats: { ...all.stats, noticed: 3 } } });
    expect([w.noticed, w.neverNoticed, w.parS]).toEqual([3, false, null]);
  });

  it("a star lost to a rewind drops its bonus line", () => {
    const v = debriefView({ levelId: "harbour-4", story: h4, result: all, voided: ["ghost"] });
    expect(v.earned).toEqual([true, false, true]);
    expect(v.stars[1]?.voided).toBe(true);
    expect(v.paid).toBe(2400);
  });

  it("debrief lines follow the run: a kill or a spot replaces the clean-run lines", () => {
    expect(debriefView({ levelId: "harbour-4", story: h4, result: all }).debrief[0]).toMatch(/read past the first stub/);
    // Lantern reacts to the act and never states the finding (critic round 3 W3-1).
    expect(h4.debrief.join(" ")).not.toMatch(/same amount|4,800/);
    const lethal = debriefView({ levelId: "harbour-4", story: h4, result: { ...all, stats: { ticks: 10, spots: 2, kills: 1 } } });
    expect(lethal.debrief.join(" ")).not.toMatch(/Good/);
    expect(debriefView({ levelId: "harbour-4", story: h4, result: { ...all, stats: { ticks: 10, spots: 2 } } }).debrief[0]).toMatch(/description/);
    expect(debriefView({ levelId: "c1-l1", story: l1, result: all, witness: true }).debrief[0]).toMatch(/Mags/);
  });

  it("the remark is the director's line when given, else the authored one", () => {
    expect(debriefView({ levelId: "harbour-4", story: h4, result: all }).remark).toBe(h4.remark);
    expect(debriefView({ levelId: "harbour-4", story: h4, result: all, remark: "x" }).remark).toBe("x");
  });

  it("play style picks the receipt line; kills read as lethal without a receipt variant", () => {
    const v = debriefView({ levelId: "c1-l1", story: l1, result: { ...all, objectives: [], stats: { ticks: 0, spots: 3, kills: 1 } } });
    expect(v.style).toBe("lethal");
    expect(v.styleLine).toBe(l1.receipt.lethal);
  });
});

describe("catalog", () => {
  const built = new Set(["harbour-4", "c1-l1", "c1-l2"]);
  const cat = storyCatalog({ manifest, levels, missions: { "harbour-4": mission }, strings, playable: (id) => built.has(id) });

  it("puts the prologue first and makes it the new contract", () => {
    expect(cat.chapters[0]?.levels[0]?.id).toBe("harbour-4");
    expect(cat.chapters[0]?.levels[0]?.ref).toBe("HO-0100");
    expect(nextLevel(cat, defaultSave())?.title).toBe("Carbon Copy");
  });

  it("Next contract follows the campaign path (prologue, Open Plan, Dead Hours) and never steps back", () => {
    const c = { ...cat, path: ["harbour-4", "c1-l1", "c1-l2"] };
    // The prologue also opens Dead Hours, so the demo can jump to it.
    for (const ch of c.chapters) for (const l of ch.levels) if (l.id === "harbour-4") l.unlocksLevels = ["c1-l1", "c1-l2"];
    let save = recordRun(defaultSave(), { levelId: "harbour-4", stars: [true, false, false], timeS: 60 });
    expect(nextAfter(c, save, "harbour-4")?.id).toBe("c1-l1");
    expect(nextLevel(c, save)?.id).toBe("c1-l1");
    expect(levelStates(c, save).find((x) => x.level.id === "c1-l2")?.lock).toBe("open");
    save = recordRun(save, { levelId: "c1-l1", stars: [true, false, false], timeS: 60 });
    expect(nextAfter(c, save, "c1-l1")?.id).toBe("c1-l2");
    // Dead Hours jumped to first, Open Plan still open: Next goes back to it rather than nowhere.
    const jump = recordRun(recordRun(defaultSave(), { levelId: "harbour-4", stars: [true, false, false], timeS: 60 }), { levelId: "c1-l2", stars: [true, false, false], timeS: 60 });
    expect(nextAfter(c, jump, "c1-l2")?.id).toBe("c1-l1");
    save = recordRun(save, { levelId: "c1-l2", stars: [true, false, false], timeS: 60 });
    expect(nextAfter(c, save, "c1-l2")).toBeNull();
  });

  it("counts stars only for built levels", () => {
    const playable = levelStates(cat, defaultSave()).filter((s) => s.lock !== "unavailable").length;
    expect(playable * 3).toBe(9);
  });
});

describe("documents", () => {
  it("the stub book carries rows, the clue, the second note and no intel", () => {
    const d = storyDocument({ docs, story: h4, mission, strings, id: "stub-book" });
    expect(d?.kind).toBe("stubs");
    expect(d?.text).toContain(d?.clue ?? "?");
    expect(d?.rows).toHaveLength(5);
    expect(d?.later?.text).toContain("signed and blank");
    expect(d?.intel).toBeNull();
  });

  it("the backup log adds field intel under the contract ref", () => {
    const d = storyDocument({ docs, story: h4, mission, strings, id: "read-backup-log" });
    expect(d?.kind).toBe("terminal");
    expect(d?.intel).toEqual({ ref: "HO-0100", text: "Someone keeps the manager's office out of the nightly backup." });
    expect(storyDocument({ docs, story: h4, mission, strings, id: "terminal-server" })?.intel?.ref).toBe("HO-0100");
  });

  it("every clue is found in its own text", () => {
    for (const [lid, story] of [["harbour-4", h4], ["c1-l1", l1], ["c1-l2", l2]] as const) {
      for (const id of Object.keys((docs as Record<string, Record<string, unknown>>)[lid] ?? {})) {
        const d = storyDocument({ docs, story, mission: lid === "harbour-4" ? mission : undefined, strings, id, text: "host text" });
        if (d?.clue && d.text !== "host text") expect(d.text, `${lid}.${id}`).toContain(d.clue);
        if (d?.aside?.clue) expect(d.aside.text, `${lid}.${id} aside`).toContain(d.aside.clue);
      }
    }
  });

  it("the access log is readable: swipe rows with one marked clue row", () => {
    const d = storyDocument({ docs, story: l2, strings, id: "access-log" });
    expect(d?.rows.length).toBeGreaterThanOrEqual(5);
    expect(d?.rows[d.mark ?? -1]?.join(" ")).toMatch(/Haskett.*on leave/);
  });

  it("the chip intel comes from the cleaning rota, not from a chip", () => {
    expect(storyDocument({ docs, story: l1, strings, id: "note-rota", text: "host" })?.intel?.ref).toBe("HO-0101");
    expect(storyDocument({ docs, story: l1, strings, id: "chip-1" })?.intel).toBeNull();
    expect(storyDocument({ docs, story: l1, strings, id: "chip-3" })?.text).toMatch(/9,600/);
  });
});

describe("chatter", () => {
  const chat = storyChatter({ levels: [h4, l1, l2], characters, pools, seed: 7 });

  it("names the guard by map entity", () => {
    expect(chat.nameOf("harbour-4", "guard-patrol")).toBe("Brannock");
    expect(chat.nameOf("c1-l2", "guard-pike")).toBe("Pike");
    expect(chat.nameOf("c1-l1", "cleaner")).toBe("Mags");
    expect(chat.nameOf("c1-l1", "nobody")).toBeNull();
  });

  it("gives a named line for the state and does not repeat until the lines run out", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const l = chat.line({ levelId: "harbour-4", npc: "civ-break", state: "calm" });
      expect(l?.speaker).toBe("Noor");
      expect(seen.has(l!.lineId)).toBe(false);
      seen.add(l!.lineId);
    }
    expect(chat.line({ levelId: "harbour-4", npc: "civ-break", state: "calm" })).not.toBeNull();
  });

  it("never repeats a line within 5 minutes, even once the pool is used up (audio S3-21)", () => {
    const c = storyChatter({ levels: [h4], characters, pools, seed: 3 });
    const heard: { id: string; at: number }[] = [];
    // One calm line every 10 s for 20 minutes.
    for (let at = 0; at < 1200; at += 10) {
      const l = c.line({ levelId: "harbour-4", npc: "civ-break", state: "calm", at });
      if (l) heard.push({ id: l.lineId, at });
    }
    for (const [i, a] of heard.entries()) for (const b of heard.slice(i + 1)) if (a.id === b.id) expect(b.at - a.at).toBeGreaterThanOrEqual(300);
    // Noor's deeper pool keeps her talking most of the time.
    expect(heard.length).toBeGreaterThan(30);
  });

  it("maps game states onto calm, suspicious and alert", () => {
    const l = chat.line({ levelId: "c1-l2", npc: "guard-marrow", state: "hunting" });
    expect(l?.speaker).toBe("Marrow");
    expect(l?.text).not.toMatch(/\{other\}/);
  });
});

describe("chatter clock", () => {
  // A calm patrol in earshot must be heard within about 30 s (critic round 2 W12).
  it("first line 8-12 s after coming in range, then every 15-25 s", () => {
    for (const seed of [1, 2, 3, 9, 42]) {
      const clock = chatterClock({ tickRate: 20, seed });
      const fired: number[] = [];
      for (let t = 0; t < 20 * 60; t++) if (clock.step(t, true)) fired.push(t / 20);
      expect(fired[0]).toBeGreaterThanOrEqual(8);
      expect(fired[0]).toBeLessThanOrEqual(12);
      for (let i = 1; i < fired.length; i++) {
        expect(fired[i]! - fired[i - 1]!).toBeGreaterThanOrEqual(15);
        expect(fired[i]! - fired[i - 1]!).toBeLessThanOrEqual(25);
      }
      expect(fired.filter((s) => s <= 30).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("is silent with nobody in range, and a short step out of range keeps the queue", () => {
    const clock = chatterClock({ tickRate: 20 });
    for (let t = 0; t < 2000; t++) expect(clock.step(t, false)).toBe(false);
    let first = -1;
    for (let t = 2000; t < 3000 && first < 0; t++) if (clock.step(t, !(t > 2100 && t < 2140))) first = t;
    expect((first - 2000) / 20).toBeLessThanOrEqual(12);
  });
});

describe("overheard exchanges and the radio", () => {
  const chat = storyChatter({ levels: [h4, l1, l2], characters, pools, seed: 3 });

  it("pairs Brannock with Kestle and Marrow with Pike, speakers alternating", () => {
    expect(chat.partners("harbour-4", "guard-patrol")).toEqual(["g-kestle"]);
    const x = chat.exchange("c1-l2", "guard-pike", "guard-marrow");
    expect(x?.lines.length).toBeGreaterThanOrEqual(3);
    expect(new Set(x?.lines.map((l) => l.speaker))).toEqual(new Set(["Marrow", "Pike"]));
    expect(chat.exchange("c1-l1", "cleaner", "cleaner")).toBeNull();
  });

  it("cued exchanges play only on their cue, and a roll-call answer comes from the guard called", () => {
    const l3 = storyLevel({ level: levels["c1-l3"], strings });
    const c = storyChatter({ levels: [l3], characters, pools, seed: 3 });
    for (let i = 0; i < 8; i++) expect(c.exchange("c1-l3", "guard-sable", "guard-lowell")?.id ?? "").not.toMatch(/lowell-desk|vault-watch|roll-call/);
    expect(c.cued("c1-l3", "lowell-desk")?.lines[0]?.text).toMatch(/Lowell, desk/);
    expect(c.cued("c1-l3", "roll-call", "guard-teague")?.lines.some((l) => l.speaker === "Teague")).toBe(true);
    expect(c.cued("c1-l3", "driver-cab", "civ-driver")?.lines[0]?.speaker).toBe("Osgood");
  });

  it("each radio trigger speaks once", () => {
    const r = storyRadio(h4);
    expect(r.line("near", "door-stair")).toBe("Stair door. Read the sign, then ignore it.");
    expect(r.line("near", "door-stair")).toBeNull();
    expect(r.line("firstRead")).not.toBeNull();
  });
});

describe("caught and exits", () => {
  it("says who and how", () => {
    expect(caughtView({ levelId: "x", catcher: "Kestle", cause: "seen", room: "Corridor", light: "lit", seconds: 1.5, canRewind: true }).line).toBe("Kestle saw you in the lit corridor. You were in view for 1.5 s.");
    expect(caughtView({ levelId: "x", catcher: null, cause: "touch", canRewind: false }).line).toBe("A guard walked straight into you.");
  });

  it("a chase over 2 s says he never lost sight, with the line-of-sight tip (G3-13)", () => {
    const base = { levelId: "x", catcher: "Kestle", cause: "seen" as const, room: "Corridor", light: "lit" as const, canRewind: true };
    const v = caughtView({ ...base, chaseSeconds: 4.5 });
    expect(v.line).toBe("Kestle saw you in the lit corridor. He never lost sight of you.");
    expect(v.tip).toBe("Break line of sight: a door, a corner, a hiding spot.");
    expect(caughtView({ ...base, chaseSeconds: 1.5 }).line).not.toMatch(/never lost sight/);
    expect(caughtView({ ...base, cause: "heard", chaseSeconds: 9 }).line).not.toMatch(/never lost sight/);
  });

  it("the rewind button names the calm moment and the charges left (GI-14)", () => {
    expect(rewindLabel(900, 660, 2)).toBe("Back to the last quiet moment (12 s ago, 2 left)");
    expect(rewindLabel(900, 660, Infinity)).toBe("Back to the last quiet moment (12 s ago)");
    expect(rewindLabel(150, 0, 0)).toBe("Back to the start (0 left)");
  });

  it("counts the stairs of a map as exits", () => {
    expect(mapExits(read(MAPS + "c1-l1.json")).map((e) => e.id).sort()).toEqual(["exit-fire", "exit-main"]);
  });
});

describe("story round 3", () => {
  const all = { objectives: h4.objectives.map((o) => ({ id: o.id, done: true })), stars: h4.stars.map((s) => ({ kind: s.kind, met: true })), stats: { ticks: 2400, spots: 0 } };

  it("a rewound run never gets the ghost line, and every receipt names who was not counted", () => {
    const v = debriefView({ levelId: "harbour-4", story: h4, result: all, rewinds: 1 });
    expect(v.style).toBe("nonLethal");
    expect(v.styleLine).not.toMatch(/Nobody saw you/);
    expect(v.debrief[0]).toMatch(/second look/);
    expect(v.uncounted).toMatch(/^Noor/);
    expect(l1.uncounted).toMatch(/^Mags/);
  });

  it("the pencil sharpens for the reader and the carbons stack in play order", () => {
    const opt = { objectives: l1.objectives.map((o) => ({ id: o.id, done: true, optional: o.optional })), stars: l1.stars.map((s) => ({ kind: s.kind, met: true })), stats: { ticks: 900, spots: 0 } };
    expect(debriefView({ levelId: "c1-l1", story: l1, result: opt }).tally).toMatch(/slip under the desk/);
    const none = { ...opt, objectives: opt.objectives.map((o) => ({ ...o, done: !o.optional })) };
    expect(debriefView({ levelId: "c1-l1", story: l1, result: none }).tally).toMatch(/twice a number/);
    const byId: Record<string, typeof h4> = { "harbour-4": h4, "c1-l1": l1, "c1-l2": l2 };
    expect(ledgerColumn(["harbour-4", "c1-l1", "c1-l2"], (id) => byId[id], "c1-l2")).toEqual([{ ref: "HO-0100", remitted: 4800 }, { ref: "HO-0101", remitted: 9600 }]);
  });

  it("chatter fills every token and keeps a character's never words out of his mouth", () => {
    const chat = storyChatter({ levels: [h4, l2], characters, pools, levelPools: { "c1-l2": ["ch1-night-guards"] }, seed: 3 });
    const said: string[] = [];
    for (let i = 0; i < 200; i++) said.push(chat.line({ levelId: "harbour-4", npc: "guard-post", state: "calm", room: "corridor" })?.text ?? "");
    for (let i = 0; i < 200; i++) said.push(chat.line({ levelId: "c1-l2", npc: "guard-pike", state: "calm", room: "corridor" })?.text ?? "");
    expect(said.join(" ")).not.toMatch(/[{}]/);
    expect(said.filter((t, i) => i < 200 && /\blaps?\b|\bwalk/i.test(t))).toEqual([]);
  });

  it("an unseen speaker is a voice from a direction until Tally has seen them", () => {
    expect(overheardCaption({ speaker: "Kestle", text: "Who watches the stair?", seen: false, dx: 6, dy: 0 })).toBe("Voice (east): Who watches the stair?");
    expect(overheardCaption({ speaker: "Kestle", text: "Nobody.", seen: true })).toBe("Kestle: Nobody.");
  });

  it("wayfinding signs are not story papers, and the caught card gets a Lantern word", () => {
    expect(storyDocument({ docs, story: h4, mission, strings, id: "note-whiteboard" })?.story).toBe(false);
    expect(storyDocument({ docs, story: h4, mission, strings, id: "stub-book" })?.story).toBe(true);
    expect(caughtView({ levelId: "harbour-4", catcher: "Kestle", cause: "seen", canRewind: true }).margin).toBe("Noted.");
  });
});

describe("leads and level badges", () => {
  it("reading an opportunity note pins the device it names, once", () => {
    const book = leadBook(docs, "c1-l2");
    expect(book.read("note-rota")).toBeNull();
    const lead = book.read("note-breaker");
    expect(lead?.pin).toEqual({ entity: "breaker-ups", label: "Breaker B3" });
    expect(lead?.text.length).toBeGreaterThan(0);
    expect(book.read("note-breaker")).toBeNull();
    expect(book.list().map((l) => l.id)).toEqual(["note-breaker"]);
    expect(leadBook(docs, "c1-l1").read("note-supply-door")?.pin?.entity).toBe("door-supply-records");
    expect(leadBook(docs, "harbour-4").read("note-kettle")?.pin?.entity).toBe("door-manager-side");
  });

  it("every lead pin names an entity on its level's map", () => {
    const maps: Record<string, string> = { "harbour-4": "harbour-4.json", "c1-l1": "c1-l1.json", "c1-l2": "c1-l2.json" };
    for (const [lv, file] of Object.entries(maps)) {
      const ids = new Set(JSON.stringify(read(MAPS + file)).match(/"id":\s*"[^"]+"/g)!.map((m) => m.split('"')[3]));
      for (const [id, d] of Object.entries((docs as Record<string, Record<string, { lead?: { pin?: string } }>>)[lv]!)) if (d.lead?.pin) expect(ids.has(d.lead.pin), `${lv}.${id}`).toBe(true);
    }
  });

  it("each built level names 2-3 badges; the debrief shows the earned ones and the save keeps them", () => {
    for (const st of [h4, l1, l2]) expect(st.badges.length, st.id).toBeGreaterThanOrEqual(2);
    for (const st of [h4, l1, l2]) expect(st.badges.length, st.id).toBeLessThanOrEqual(3);
    const result = { objectives: [], stars: [{ kind: "finish", met: true }], stats: { ticks: 2000, spots: 0, noticed: 0 }, badges: ["never-noticed"] };
    const v = debriefView({ levelId: "c1-l2", story: l2, result, badges: ["lights-out", "never-noticed"] });
    expect(v.badges.map((b) => b.name)).toEqual(["Lights out", "Never noticed"]);
    expect(v.neverNoticed).toBe(true);
    let save = recordRun(defaultSave(), { levelId: "c1-l2", stars: [true, false, false], timeS: 90, badges: ["lights-out"] });
    save = recordRun(save, { levelId: "c1-l2", stars: [false, false, false], timeS: 10, badges: ["never-noticed"] });
    expect(save.progress["c1-l2"]!.badges).toEqual(["lights-out"]);
    const cat = storyCatalog({ manifest, levels, missions: { "harbour-4": mission }, strings });
    const lv = cat.chapters.flatMap((c) => c.levels).find((l) => l.id === "c1-l2")!;
    expect(lv.badges.map((b) => b.id)).toEqual(["lights-out", "never-noticed"]);
  });
});
