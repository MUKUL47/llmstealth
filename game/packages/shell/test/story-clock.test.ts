import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ClockTalk, CountLog, clockLabel, clockSeconds, countSheet, debriefView, leadBook, ledgerColumn, storyChatter, storyDocument, storyLevel, vaultLog } from "../src/index.ts";

// Story round 4: Records Vault's clock speaks on time, the papers follow the night, the debrief follows the route.
const STORY = fileURLToPath(new URL("../../../../content/story/", import.meta.url));
const read = (p: string): unknown => JSON.parse(readFileSync(p, "utf8"));
const strings = read(STORY + "strings/en.json");
const docs = read(STORY + "documents.json");
const characters = readdirSync(STORY + "characters").map((f) => read(STORY + "characters/" + f));
const pools = readdirSync(STORY + "chatter").map((f) => read(STORY + "chatter/" + f));
const l3 = storyLevel({ level: read(STORY + "levels/c1-l3.json"), strings });
const at = (t: string) => clockSeconds(t)!;

describe("clock windows (S4-2)", () => {
  const lines = (clock: number | undefined, n = 60) => {
    const c = storyChatter({ levels: [l3], characters, pools, levelPools: { "c1-l3": ["ch1-server-vault"] }, seed: 5 });
    return new Set(Array.from({ length: n }, () => c.line({ levelId: "c1-l3", npc: "guard-sable", state: "calm", ...(clock !== undefined ? { clock } : {}) })?.text));
  };

  it("never says three fifty-nine before 03:59 or the lock opening after four", () => {
    const early = lines(at("03:56"));
    expect([...early].some((t) => /fifty-nine/.test(t ?? ""))).toBe(false);
    expect(early.has("Four, the lock opens. Ten past, the van goes. In that order.")).toBe(true);
    const late = lines(at("04:06"));
    expect([...late].some((t) => /lock opens|fifty-nine/.test(t ?? ""))).toBe(false);
    expect(lines(at("03:59:20")).has("Three fifty-nine. One more minute of being a door.")).toBe(true);
  });

  it("drops every timed line where no clock runs", () => {
    expect([...lines(undefined)].some((t) => /fifty-nine|lock opens/.test(t ?? ""))).toBe(false);
  });

  it("keeps the night-guards pool (shift ends at six) off the vault", () => {
    const c = storyChatter({ levels: [l3], characters, pools, levelPools: { "c1-l3": ["ch1-server-vault"] }, seed: 2 });
    const heard = Array.from({ length: 80 }, () => c.line({ levelId: "c1-l3", npc: "guard-teague", state: "calm", clock: at("03:52") })?.text ?? "");
    expect(heard.some((t) => /six|coffee/i.test(t))).toBe(false);
  });

  it("a caught card quotes the catcher's caught line, not his roll-call alarm (S4-12)", () => {
    const c = storyChatter({ levels: [l3], characters, pools, seed: 1 });
    expect(c.line({ levelId: "c1-l3", npc: "guard-sable", state: "alert", event: "caught" })?.text).toBe("Stand where I can see you. Then you sign.");
  });
});

describe("cued clock talk (S4-1)", () => {
  const chat = storyChatter({ levels: [l3], characters, pools, seed: 3 });
  const ent: Record<string, number> = { "g-sable": 1, "g-teague": 2, "g-lowell": 3, "civ-osgood": 4 };
  const run = (o: { alive?: Set<number>; far?: boolean } = {}) => {
    const said: string[] = [];
    const t = new ClockTalk({
      cued: (cue) => chat.cued("c1-l3", cue),
      entityOf: (id) => ent[id],
      canSpeak: (e) => o.alive?.has(e) ?? true,
      heard: () => !o.far,
      say: (_e, line) => said.push(line),
    });
    return { t, said };
  };
  const play = (t: ClockTalk, from: number, ticks: number) => {
    for (let k = from; k < from + ticks; k++) t.tick(k);
  };

  it("plays the 03:55 handover line by line, 2.8 s apart", () => {
    const { t, said } = run();
    t.clockStep("handover", 100);
    play(t, 100, 56 * 3 + 1);
    expect(said).toEqual([
      "Teague: Five to four. Shift change. Machine two still has my coin.",
      "Sable: Leave the coin. You sweep the stacks now. No stops.",
      "Teague: And Lowell?",
      "Sable: Lowell sits by the vault. Nobody watches the dock.",
    ]);
    expect(t.busy()).toBe(false);
  });

  it("answers the count with the guard called, once per roll call", () => {
    const { t, said } = run();
    t.radioCheck("Sable", false, 10);
    t.radioCheck("Teague", false, 60);
    t.radioCheck("Lowell", false, 110);
    play(t, 10, 400);
    expect(said[0]).toBe("Lowell: Control's calling you, Sable.");
    expect(said.length).toBe(3);
  });

  it("a missed answer cuts in, and a downed guard says nothing", () => {
    const { t, said } = run({ alive: new Set([1, 3]) });
    t.radioCheck("Lowell", false, 10);
    t.tick(10);
    t.radioCheck("Teague", true, 20);
    play(t, 20, 300);
    expect(said).toContain("Sable: Count. Teague? Teague.");
    expect(said.some((l) => l.startsWith("Teague:"))).toBe(false);
  });

  it("drops an exchange whose moment passed while no frames ran (a fast-forward)", () => {
    const { t, said } = run();
    t.clockStep("handover", 100);
    t.tick(2000);
    play(t, 2001, 300);
    expect(said).toEqual([]);
  });

  it("stays silent out of earshot", () => {
    const { t, said } = run({ far: true });
    t.clockStep("vault-watch", 0);
    play(t, 0, 300);
    expect(said).toEqual([]);
  });
});

describe("papers that follow the night", () => {
  const doc = (id: string, read?: Set<string>) => storyDocument({ docs, story: l3, strings, id, ...(read ? { read } : {}) })!;

  it("the count sheet ticks live and circles a missed name (S4-8)", () => {
    const log = new CountLog();
    log.roll("03:51:30", 600);
    for (const n of ["Sable", "Teague", "Lowell"]) log.check(n, false, 610);
    log.roll("03:54:30", 1800);
    log.check("Sable", false, 1810);
    log.check("Teague", true, 1860);
    const d = countSheet(doc("roll-call"), { calls: log.calls(2000), upcoming: ["03:57:30"] });
    expect(d.rows).toEqual([
      ["03:51:30", "Sable ✓", "Teague ✓", "Lowell ✓"],
      ["03:54:30", "Sable ✓", "Teague —?", "Lowell"],
      ["03:57:30", "Sable", "Teague", "Lowell"],
    ]);
    expect(d.foot).toMatch(/^Teague: no answer, 03:54:30\./);
    // A rewind to before the second call takes its row back off the sheet.
    expect(log.calls(1000).length).toBe(1);
  });

  it("the vault sheet carries the 02:14 Haskett override and tonight's opening (S4-I2)", () => {
    const d = vaultLog(doc("vault-log"), { at: "04:00", by: "lock" });
    expect(d.rows.some((r) => r.includes("02:14") && r.includes("badge G. HASKETT"))).toBe(true);
    expect(d.rows.at(-1)).toEqual(["Tonight", "04:00", "opened by time lock", "S. Sable"]);
  });

  it("the ledger prints only the account; Tally's match waits for the docket (S4-3)", () => {
    const ledger = doc("ledger");
    expect(ledger.rows.slice(1).every((r) => r[1] === "a/c …0417")).toBe(true);
    expect(JSON.stringify(ledger.rows)).not.toMatch(/Pellam/);
    expect(ledger.aside).toBeNull();
    expect(doc("ledger", new Set(["c1-l3:van-docket"])).aside?.text).toMatch(/our client's/);
    expect(doc("van-docket").text).toMatch(/Pellam & Strand, a\/c …0417/);
  });

  it("the memo prints its routing foot (S4-5)", () => {
    const m = doc("memo");
    expect(m.foot).toBe("G. Haskett: leave extended, indefinite, per Tern Works maint.");
    expect(m.text).toMatch(/^From: Facilities, floor 4\. To: Basement records, S\. Sable\./);
  });

  it("the prologue's side-door note pins the side door (levels ask)", () => {
    expect(leadBook(docs, "harbour-4").read("note-side-door")?.pin?.entity).toBe("door-manager-side");
  });

  it("labels the clock", () => {
    expect(clockLabel(at("03:51:30"))).toBe("03:51:30");
    expect(clockLabel(at("04:00"))).toBe("04:00");
  });
});

describe("route-true debrief and the chapter close (S4-4, S4-10, S4-15)", () => {
  const base = { objectives: [{ id: "take-ledger", done: true }, { id: "escape", done: true }], stars: [{ kind: "finish", met: true }], stats: { ticks: 6000, spots: 0 } };
  const view = (facts: Record<string, unknown>, extra: Record<string, unknown> = {}) => debriefView({ levelId: "c1-l3", story: l3, result: { ...base, facts }, record: false, ...extra });

  it("never says 'in the van' after the gate, and names the early open", () => {
    expect(view({}).debrief[0]).toMatch(/^In the van/);
    expect(view({ missedVan: true }).debrief[0]).toBe("You walked. Osgood left on time; he always does.");
    expect(view({ openedEarly: true }).debrief[0]).toBe("Sable signed for a door that was already open.");
    expect(view({ rollCallsMissed: 1 }).debrief[0]).not.toMatch(/even/);
  });

  it("closes the chapter with every carbon, ticking only once the ledger was read", () => {
    const column = ledgerColumn(["harbour-4", "c1-l1", "c1-l2", "c1-l3"], (id) => (id === "c1-l3" ? l3 : { ...l3, ref: id, remitted: 1 }), "c1-l3", (id) => id !== "c1-l1");
    expect(column.map((c) => c.remitted)).toEqual([1, null, 1]);
    const v = view({}, { column });
    expect(v.close?.stamp).toBe("Pellam & Strand: account settled");
    expect(v.close?.carbons.length).toBe(4);
    expect(v.close?.ticked).toBe(false);
    expect(view({}, { column, read: ["ledger"] }).close?.ticked).toBe(true);
  });
});

