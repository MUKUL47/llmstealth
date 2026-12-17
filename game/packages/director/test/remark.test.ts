import { describe, expect, it } from "vitest";
import { checkRemark, createMockRemarkBackend, debriefRemark, debriefRemarkAsync, memoryRemarkCache, remarkKey, rulesRemark, rulesRemarkBackend, type RemarkBackend, type RunFacts } from "../src/index.ts";

const facts = (over: Partial<RunFacts> = {}): RunFacts => ({
  levelId: "harbour-4",
  seed: 11,
  style: "ghost",
  spottedBy: [],
  kills: 0,
  witness: null,
  rewinds: 0,
  timeS: 95,
  optionalDone: 1,
  optionalTotal: 1,
  cast: ["Brannock", "Kestle", "Noor"],
  ...over,
});
const rules = { maxChars: 60, knownNames: ["Brannock", "Kestle", "Noor", "Marrow", "Odile", "Fenn"], blocked: ["Agent"] };
const FALLBACK = "Brannock will count forty-one again tomorrow.";

describe("debrief remark", () => {
  it("the rules backend says the most telling fact, within the limits", () => {
    expect(rulesRemark(facts())).toBe("In and out in 1:35. Nobody looked up.");
    expect(rulesRemark(facts({ style: "nonLethal", spottedBy: ["Kestle"] }))).toBe("Kestle saw you. Kestle will mention it.");
    expect(rulesRemark(facts({ style: "lethal", kills: 1, spottedBy: ["Kestle"] }))).toMatch(/file/);
    expect(rulesRemark(facts({ style: "nonLethal", optionalDone: 0 }))).toMatch(/unread/);
    for (const f of [facts(), facts({ kills: 2, style: "lethal" }), facts({ witness: "Noor" }), facts({ rewinds: 3 }), facts({ spottedBy: ["Brannock", "Kestle"] })]) {
      expect(checkRemark(rulesRemark(f), f, rules), JSON.stringify(f)).toBe("");
    }
  });

  it("falls back to the authored line on silence, errors and rejected lines", () => {
    for (const force of ["silent", "throw", "long", "praise", "reason", "stranger"] as const) {
      const f = facts({ kills: force === "praise" ? 1 : 0, style: force === "praise" ? "lethal" : "ghost" });
      const r = debriefRemark({ facts: f, fallback: FALLBACK, backend: createMockRemarkBackend(force), rules });
      expect(r.source, force).toBe("fallback");
      expect(r.text).toBe(FALLBACK);
      expect(r.why).not.toBe("");
    }
    expect(debriefRemark({ facts: facts(), fallback: FALLBACK, rules }).text).toBe(FALLBACK);
  });

  it("blocks words and names nobody on the floor", () => {
    expect(checkRemark("Agent work.", facts(), rules)).toMatch(/blocked/);
    expect(checkRemark("Marrow saw you.", facts(), rules)).toMatch(/not on this floor/);
    expect(checkRemark("Kestle saw you.", facts(), rules)).toBe("");
  });

  it("caches per level, seed and facts, so a replay reads the same line", () => {
    const cache = memoryRemarkCache();
    let calls = 0;
    const counting: RemarkBackend = { name: "count", sync: true, remark: () => `Line ${++calls}.` };
    const a = debriefRemark({ facts: facts(), fallback: FALLBACK, backend: counting, cache, rules });
    const b = debriefRemark({ facts: facts(), fallback: FALLBACK, backend: counting, cache, rules });
    expect(a.text).toBe("Line 1.");
    expect(b).toEqual({ text: "Line 1.", source: "cache", why: "" });
    expect(debriefRemark({ facts: facts({ seed: 12 }), fallback: FALLBACK, backend: counting, cache, rules }).text).toBe("Line 2.");
    expect(remarkKey(facts())).not.toBe(remarkKey(facts({ spottedBy: ["Kestle"] })));
    // A fallback is cached too: the replay must not swap lines if the backend answers next time.
    const c2 = memoryRemarkCache();
    debriefRemark({ facts: facts(), fallback: FALLBACK, backend: createMockRemarkBackend("silent"), cache: c2, rules });
    expect(debriefRemark({ facts: facts(), fallback: FALLBACK, backend: rulesRemarkBackend, cache: c2, rules }).text).toBe(FALLBACK);
  });

  it("an async backend goes through the same checks", async () => {
    const remote: RemarkBackend = { name: "remote", sync: false, remark: async () => "Kestle will remember the shoes." };
    expect(debriefRemark({ facts: facts(), fallback: FALLBACK, backend: remote, rules }).source).toBe("fallback");
    expect((await debriefRemarkAsync({ facts: facts(), fallback: FALLBACK, backend: remote, rules })).text).toBe("Kestle will remember the shoes.");
    const bad: RemarkBackend = { name: "remote", sync: false, remark: async () => "Odile Fenn says hi." };
    expect((await debriefRemarkAsync({ facts: facts(), fallback: FALLBACK, backend: bad, rules })).text).toBe(FALLBACK);
  });
});
