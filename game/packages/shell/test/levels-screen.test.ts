import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { catalogFromStory, defaultSave, type Catalog, type SaveData } from "../src/index.ts";
import { levelsScreen } from "../src/screens/levels.ts";
import type { Ctx } from "../src/types.ts";

// The shell tests run in node; this is just enough DOM for the Level select builder (U4-1).
class FakeNode {
  children: FakeNode[] = [];
  attrs = new Map<string, string>();
  listeners = new Map<string, Array<(e: unknown) => void>>();
  className = "";
  text = "";
  constructor(readonly tag: string) {}
  get dataset(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of this.attrs) if (k.startsWith("data-")) out[k.slice(5).replace(/-(\w)/g, (_, c: string) => c.toUpperCase())] = v;
    return out;
  }
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  addEventListener(ev: string, fn: (e: unknown) => void): void {
    this.listeners.set(ev, [...(this.listeners.get(ev) ?? []), fn]);
  }
  append(...kids: Array<FakeNode | string>): void {
    for (const k of kids) this.children.push(typeof k === "string" ? Object.assign(new FakeNode("#text"), { text: k }) : k);
  }
  replaceChildren(...kids: FakeNode[]): void {
    this.children = [];
    this.append(...kids);
  }
  get textContent(): string {
    return this.text + this.children.map((c) => c.textContent).join("");
  }
  all(pred: (n: FakeNode) => boolean): FakeNode[] {
    return [...(pred(this) ? [this] : []), ...this.children.flatMap((c) => c.all(pred))];
  }
  querySelector(): null {
    return null;
  }
  focus(): void {}
}

const manifest = {
  chapters: [{ id: "c1", title: "Night Shift", task: "t", levels: [{ id: "a1" }, { id: "a2" }] }],
  levels: [],
};
const lvl = (id: string, next: string[]) => ({
  id,
  title: id.toUpperCase(),
  stars: [{ star: 1, text: "Leave" }],
  unlocks: { levels: next, gadgets: [] },
  badges: [{ id: "count", name: "On the count", text: "Every roll call answered." }],
});

function withExtras(): Catalog {
  const cat = catalogFromStory(manifest, { a1: lvl("a1", ["a2"]), a2: lvl("a2", []) });
  // The web demo's Extras rows: test rooms with no story file.
  cat.chapters.push({
    id: "x",
    title: "Extras",
    task: "Test rooms",
    extra: true,
    levels: [{ id: "room", chapterId: "x", title: "Room", location: "", ref: "", goals: [], unlocksLevels: [], unlocksGadgets: [], playable: true, badges: [] }],
  });
  return cat;
}

function allCleared(cat: Catalog): SaveData {
  const s = defaultSave("");
  for (const ch of cat.chapters) for (const l of ch.levels) s.progress[l.id] = { cleared: true, stars: [true, false, false], bestTimeS: 60, gadgets: [], badges: l.id === "a1" ? ["count"] : [] };
  return s;
}

function ctx(cat: Catalog, save: SaveData): Ctx {
  return { catalog: cat, save, emit: () => {} } as unknown as Ctx;
}

const g = globalThis as { document?: unknown };
let had: unknown;
beforeAll(() => {
  had = g.document;
  g.document = { createElement: (t: string) => new FakeNode(t), createElementNS: (_: string, t: string) => new FakeNode(t) };
});
afterAll(() => {
  g.document = had;
});

describe("level select (U4-1)", () => {
  it("renders with every level cleared, opening on the Extras chapter", () => {
    const cat = withExtras();
    const root = levelsScreen(ctx(cat, allCleared(cat))) as unknown as FakeNode;
    const cards = root.all((n) => n.className === "card");
    expect(cards.map((c) => c.getAttribute("data-key"))).toEqual(["lv-room"]);
    expect(root.textContent).toContain("Extras");
  });

  it("switches to the story chapter and shows badge conditions, hollow when unearned", () => {
    const cat = withExtras();
    const root = levelsScreen(ctx(cat, allCleared(cat))) as unknown as FakeNode;
    const chap = root.all((n) => n.getAttribute("data-chapter") === "c1")[0]!;
    for (const fn of chap.listeners.get("focus") ?? []) fn({});
    const cards = root.all((n) => n.className === "card");
    expect(cards).toHaveLength(2);
    expect(cards[0]!.textContent).toContain("Every roll call answered.");
    const badgeIcon = (c: FakeNode) => c.all((n) => n.className === "goals badges")[0]!.all((n) => n.tag === "path")[0]!.getAttribute("d");
    expect(badgeIcon(cards[0]!)).not.toEqual(badgeIcon(cards[1]!));
  });
});
