import { starCount, type SaveData } from "./save.js";

export interface StarGoal {
  star: number;
  text: string;
}

export interface CatalogLevel {
  id: string;
  chapterId: string;
  title: string;
  location: string;
  // Contract ref (HO-0101), empty when the level file has none.
  ref: string;
  goals: StarGoal[];
  unlocksLevels: string[];
  unlocksGadgets: string[];
  // False when the level has no data yet; shown as "coming later".
  playable: boolean;
  // text: the condition line ("Every roll call answered."), shown under the name (U4-17).
  badges: { id: string; name: string; text?: string }[];
}

export interface CatalogChapter {
  id: string;
  title: string;
  task: string;
  levels: CatalogLevel[];
  // Test rooms and proposals: listed, but kept out of star and level totals.
  extra?: boolean;
}

export interface Catalog {
  chapters: CatalogChapter[];
  // Play order of the story when it differs from the listing.
  path?: string[];
  // Playtest switch: opens every playable level regardless of progress.
  unlockAll?: boolean;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const s = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

const fill = (text: string, params: unknown) =>
  text.replace(/\{(\w+)\}/g, (m, k: string) => (isObj(params) && params[k] !== undefined ? String(params[k]) : m));

// Builds from content/story/manifest.json plus the level files it lists (keyed by level id).
export function catalogFromStory(manifest: unknown, levelFiles: Record<string, unknown>): Catalog {
  const m = isObj(manifest) ? manifest : {};
  const titles = new Map<string, string>();
  for (const l of Array.isArray(m.levels) ? m.levels : []) if (isObj(l)) titles.set(s(l.id), s(l.title));
  const chapters: CatalogChapter[] = [];
  for (const c of Array.isArray(m.chapters) ? m.chapters : []) {
    if (!isObj(c)) continue;
    const levels: CatalogLevel[] = [];
    for (const ref of Array.isArray(c.levels) ? c.levels : []) {
      const id = isObj(ref) ? s(ref.id) : s(ref);
      if (!id) continue;
      const f = levelFiles[id];
      const file = isObj(f) ? f : null;
      const unlocks = file && isObj(file.unlocks) ? file.unlocks : {};
      const goals = file && Array.isArray(file.stars)
        ? file.stars.filter(isObj).map((g) => ({ star: typeof g.star === "number" ? g.star : 0, text: fill(s(g.text), g.params) }))
        : [];
      levels.push({
        id,
        chapterId: s(c.id),
        title: s(file?.title, titles.get(id) ?? id),
        location: s(file?.location),
        ref: file && isObj(file.contract) ? s(file.contract.ref) : "",
        goals,
        unlocksLevels: strs(unlocks.levels),
        unlocksGadgets: strs(unlocks.gadgets),
        playable: file !== null,
        badges: file && Array.isArray(file.badges) ? file.badges.filter(isObj).map((b) => ({ id: s(b.id), name: s(b.name), ...(typeof b.text === "string" ? { text: b.text } : {}) })) : [],
      });
    }
    chapters.push({ id: s(c.id), title: s(c.title), task: s(c.task), levels });
  }
  return { chapters };
}

export type LevelLock = "open" | "locked" | "unavailable";

export interface LevelState {
  level: CatalogLevel;
  lock: LevelLock;
  // For a locked level: the level whose clear opens it.
  needs: CatalogLevel | null;
  stars: number;
  bestTimeS: number | null;
  cleared: boolean;
}

export function allLevels(c: Catalog): CatalogLevel[] {
  return c.chapters.flatMap((ch) => ch.levels);
}

/*
 * Unlock rules:
 * 1. A level without data is unavailable, whatever the save says.
 * 2. The first level of the campaign is always open.
 * 3. A level is open when a cleared level lists it in unlocks.levels.
 * 4. A level that no level lists falls back to "the previous level in campaign order is cleared".
 * 5. A level the save already shows as cleared stays open, so content edits never lock out progress.
 * 6. Levels in an extras chapter are always open.
 */
export function levelStates(c: Catalog, save: SaveData): LevelState[] {
  const all = allLevels(c);
  const openedBy = new Map<string, CatalogLevel[]>();
  for (const l of all) for (const t of l.unlocksLevels) openedBy.set(t, [...(openedBy.get(t) ?? []), l]);
  const cleared = (id: string) => save.progress[id]?.cleared === true;
  const extras = new Set(c.chapters.filter((ch) => ch.extra).flatMap((ch) => ch.levels.map((l) => l.id)));
  return all.map((level, i) => {
    const p = save.progress[level.id];
    const base = { level, stars: starCount(p), bestTimeS: p?.bestTimeS ?? null, cleared: cleared(level.id) };
    if (!level.playable) return { ...base, lock: "unavailable" as const, needs: null };
    // Extras are test rooms and proposals, so they never wait on story progress.
    if (i === 0 || c.unlockAll || base.cleared || extras.has(level.id)) return { ...base, lock: "open" as const, needs: null };
    const sources = openedBy.get(level.id) ?? (all[i - 1] ? [all[i - 1]!] : []);
    const open = sources.some((src) => cleared(src.id));
    return { ...base, lock: open ? ("open" as const) : ("locked" as const), needs: open ? null : (sources[0] ?? null) };
  });
}

export function isUnlocked(c: Catalog, save: SaveData, levelId: string): boolean {
  return levelStates(c, save).find((st) => st.level.id === levelId)?.lock === "open";
}

// Story levels in play order: the path first, then any story level the path leaves out, in listing order.
export function playOrder(c: Catalog): CatalogLevel[] {
  const story = storyLevels(c);
  const byId = new Map(story.map((l) => [l.id, l]));
  const head = (c.path ?? []).map((id) => byId.get(id)).filter((l): l is CatalogLevel => !!l);
  return [...head, ...story.filter((l) => !head.includes(l))];
}

// "Play" goes to the first open level not yet cleared, in play order, else the last open one.
export function nextLevel(c: Catalog, save: SaveData): CatalogLevel | null {
  const open = new Map(levelStates(c, save).filter((x) => x.lock === "open").map((x) => [x.level.id, x]));
  const st = playOrder(c).map((l) => open.get(l.id)).filter((x): x is LevelState => !!x);
  return (st.find((x) => !x.cleared) ?? st[st.length - 1])?.level ?? null;
}

/*
 * "Next contract" after finishing `levelId`: the first open, uncleared level after it in play order. Only when none
 * is left ahead does it fall back to an uncleared level earlier in the path, so the story never steps backwards.
 */
export function nextAfter(c: Catalog, save: SaveData, levelId: string): CatalogLevel | null {
  const open = new Set(levelStates(c, save).filter((x) => x.lock === "open" && !x.cleared).map((x) => x.level.id));
  const order = playOrder(c);
  const i = order.findIndex((l) => l.id === levelId);
  const ahead = i < 0 ? order : order.slice(i + 1);
  return ahead.find((l) => open.has(l.id)) ?? (i < 0 ? null : order.slice(0, i).find((l) => open.has(l.id) && l.id !== levelId) ?? null);
}

// Levels that count toward the player's totals (no extras chapters).
export function storyLevels(c: Catalog): CatalogLevel[] {
  return c.chapters.filter((ch) => !ch.extra).flatMap((ch) => ch.levels);
}

export function findLevel(c: Catalog, id: string): CatalogLevel | null {
  return allLevels(c).find((l) => l.id === id) ?? null;
}

export function formatTime(sec: number): string {
  const t = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
