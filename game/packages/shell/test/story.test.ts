import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { caughtView, debriefView, defaultSave, levelStates, mapExits, nextLevel, storyCatalog, storyChatter, storyDocument, storyLevel } from "../src/index.ts";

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
    expect(l1.receipt.ghost).toBe("No file to speak of. Good.");
    expect(l1.objectives.find((o) => o.id === "escape")?.text).toMatch(/ or /);
  });
});

describe("debrief", () => {
  const all = { objectives: h4.objectives.map((o) => ({ id: o.id, done: true })), stars: h4.stars.map((s) => ({ kind: s.kind, met: true })), stats: { ticks: 2400, spots: 0 } };

  it("keeps the prologue gap: 4,800 received, 3,000 paid", () => {
    const v = debriefView({ levelId: "harbour-4", story: h4, result: all });
    expect(v.paid).toBe(3000);
    expect(v.remitted).toBe(4800);
    expect(v.tally).toBe("REMITTED 4,800. PAID 3,000. THE GAP HAS NO LINE.");
    expect(v.earned).toEqual([true, true, true]);
    expect(v.style).toBe("ghost");
    expect(v.timeS).toBe(120);
  });

  it("a star lost to a rewind drops its bonus line", () => {
    const v = debriefView({ levelId: "harbour-4", story: h4, result: all, voided: ["ghost"] });
    expect(v.earned).toEqual([true, false, true]);
    expect(v.stars[1]?.voided).toBe(true);
    expect(v.paid).toBe(2400);
    expect(v.tally).toContain("PAID 2,400");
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
      }
    }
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

  it("maps game states onto calm, suspicious and alert", () => {
    const l = chat.line({ levelId: "c1-l2", npc: "guard-marrow", state: "hunting" });
    expect(l?.speaker).toBe("Marrow");
    expect(l?.text).not.toMatch(/\{other\}/);
  });
});

describe("caught and exits", () => {
  it("says who and how", () => {
    expect(caughtView({ levelId: "x", catcher: "Kestle", cause: "seen", room: "Corridor", light: "lit", seconds: 1.5, canRewind: true }).line).toBe("Kestle saw you in the lit corridor (1.5 s).");
    expect(caughtView({ levelId: "x", catcher: null, cause: "touch", canRewind: false }).line).toBe("A guard walked straight into you.");
  });

  it("counts the stairs of a map as exits", () => {
    expect(mapExits(read(MAPS + "c1-l1.json")).map((e) => e.id).sort()).toEqual(["exit-fire", "exit-main"]);
  });
});
