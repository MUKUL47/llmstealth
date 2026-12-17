// Story views built from content/story files: level and mission texts, documents, chatter, debrief and caught lines.
// Everything here is pure data in, data out, so the game, the preview and the tests share one reading of the content.
import { catalogFromStory, type Catalog } from "./catalog.js";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export type StyleVariant = "ghost" | "nonLethal" | "lethal";

export type DebriefFact = "lethal" | "missedCall" | "gate" | "early" | "witness" | "spotted" | "rewound";
// Worst first: a kill outranks a witness, which outranks being seen. The route facts (an unanswered roll call, the gate
// after the van, a vault opened early) sit above the witness lines because the default slip would contradict them.
export const DEBRIEF_ORDER: readonly DebriefFact[] = ["lethal", "missedCall", "gate", "early", "witness", "spotted", "rewound"];

export type RadioTrigger = "firstRead" | "near" | "exitNoOptional" | "idle" | "failTwice";

export interface RadioLine {
  on: RadioTrigger;
  // Map entity name, for "near".
  target: string | null;
  text: string;
}

// Dot paths into strings/en.json resolve; anything else is literal text. {company} and {agency} come from strings.tokens.
export function storyText(strings: unknown, v: unknown, params?: Obj): string {
  const raw = str(v);
  const hit = raw.includes(".") && !raw.includes(" ")
    ? raw.split(".").reduce<unknown>((o, k) => (isObj(o) ? o[k] : Array.isArray(o) ? o[Number(k)] : undefined), strings)
    : undefined;
  const text = typeof hit === "string" ? hit : raw;
  const tokens = isObj(strings) && isObj(strings.tokens) ? strings.tokens : {};
  return text.replace(/\{(\w+)\}/g, (m, k: string) => {
    const p = params?.[k] ?? tokens[k];
    return p === undefined ? m : String(p);
  });
}

export function money(n: number, cents = true): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
}

export interface StoryObjective {
  id: string;
  text: string;
  optional: boolean;
}

export interface StoryStar {
  star: number;
  kind: string;
  text: string;
}

export interface StoryLevel {
  id: string;
  chapter: string;
  ref: string;
  title: string;
  location: string;
  client: { name: string; presentedAs: string } | null;
  summary: string;
  dossier: string[];
  briefing: string[];
  motif: string;
  objectives: StoryObjective[];
  stars: StoryStar[];
  fee: number;
  bonuses: { star: number; kind: string; amount: number }[];
  // Lantern's ink note on the card: the first handler intel line.
  handler: string | null;
  debrief: string[];
  receipt: Record<StyleVariant, string>;
  remitted: number | null;
  tally: string | null;
  // Entity name in the map -> character id, for chatter and the caught card.
  cast: Record<string, string>;
  itemNotes: Record<string, string>;
  // Player-facing names for item ids ("key.records" -> "Penhale's records keycard").
  itemNames: Record<string, string>;
  // Map exit entity -> the name every prompt, pin and objective uses ("Fire stair").
  exitNames: Record<string, string>;
  // The contract drop: how the card reached Tally.
  drop: string | null;
  // Debrief lines that replace `debrief` when the run shows the fact (first match in DEBRIEF_ORDER).
  debriefBy: Partial<Record<DebriefFact, string[]>>;
  // Authored fallback for the director's one-line debrief remark.
  remark: string | null;
  radio: RadioLine[];
  intel: { id: string; source: string; text: string; item: string | null }[];
  // strings.tokens ({company}, {agency}), so chatter fills the same names the cards do.
  tokens: Record<string, string>;
  // The person the run touched whom the contract didn't count; one line on the receipt.
  uncounted: string | null;
  // Authored debrief remarks keyed on run facts, tried before the director's template.
  remarks: { when: RemarkWhen; text: string }[];
  // Tally's pencil on the card, an Office stamp, and the small-print clause.
  pencil: string | null;
  stamp: string | null;
  clause: string | null;
  // Overrides the briefing map's "N ways out." when a door locks behind you.
  exitsLine: string | null;
  // Pencil line on the carbon when every optional was done (the reader gets a sharper note).
  tallyAllOptional: string | null;
  // The level's own badges; `when` and `used` are missions evaluateBadges input, passed through unread.
  badges: StoryBadge[];
  // The chapter-close card after the chapter's last contract.
  close: ChapterClose | null;
}

export interface ChapterClose {
  title: string;
  // The next chapter's card ref and title, slid in under the stamp.
  nextRef: string;
  nextTitle: string;
  stamp: string;
  // Tally's pencil under the fanned carbons; `matched` replaces it once the ledger was read.
  pencil: string;
  matched: string | null;
  // Shown instead while a contract of the chapter is not on this save yet.
  partial: string | null;
  // Where the demo stops.
  line: string;
}

export interface StoryBadge {
  id: string;
  name: string;
  text: string;
  when: unknown[];
  used: string[];
}

export interface RemarkWhen {
  style?: StyleVariant;
  spottedBy?: string;
  witness?: string | boolean;
  rewound?: boolean;
  allOptional?: boolean;
  spotted?: boolean;
}

// One reader for both shapes: a chapter level file (levels/<id>.json) or a full mission file (missions/harbour-4.json).
export function storyLevel(src: { level?: unknown; mission?: unknown; strings: unknown }): StoryLevel {
  const S = src.strings;
  const t = (v: unknown, p?: Obj) => storyText(S, v, p);
  const isMission = isObj(src.mission);
  const f: Obj = isMission ? (src.mission as Obj) : isObj(src.level) ? src.level : {};
  const c = isObj(f.contract) ? f.contract : {};
  const client = isObj(c.client) ? { name: t(c.client.name), presentedAs: t(c.client.presentedAs) } : null;
  const pay = isObj(c.pay) ? c.pay : {};
  const stars: StoryStar[] = arr(f.stars).filter(isObj).map((s) => ({
    star: num(s.star) ?? 0,
    kind: str(s.kind),
    text: t(s.text, isObj(s.params) ? s.params : undefined),
  }));
  const starParams: Obj = Object.assign({}, ...arr(f.stars).filter(isObj).map((s) => (isObj(s.params) ? s.params : {})));
  let objectives: StoryObjective[];
  if (isMission) {
    objectives = arr(f.objectives).filter(isObj).map((o) => ({ id: str(o.id), text: t(o.text, isObj(o.params) ? o.params : undefined), optional: o.optional === true }));
  } else {
    const main = isObj(f.objectivesText) ? f.objectivesText : {};
    const opt = isObj(f.optionalText) ? f.optionalText : {};
    objectives = [
      ...Object.entries(main).map(([id, v]) => ({ id, text: t(v, starParams), optional: false })),
      ...Object.entries(opt).map(([id, v]) => ({ id, text: t(v, starParams), optional: true })),
    ];
  }
  const intel = arr(c.intel).filter(isObj).map((n) => ({ id: str(n.id), source: str(n.source), text: t(n.text), item: typeof n.item === "string" ? n.item : null }));
  const chapter = str(f.chapter, isMission ? "prologue" : "");
  const chapterReceipt = isObj(S) && isObj(S.receipt) && isObj(S.receipt[chapter]) ? (S.receipt[chapter] as Obj) : {};
  const rc = isObj(f.receipt) ? f.receipt : chapterReceipt;
  const ledger = isObj(f.ledger) ? f.ledger : {};
  const cast: Record<string, string> = {};
  if (Array.isArray(f.cast)) for (const m of f.cast.filter(isObj)) if (typeof m.entity === "string") cast[m.entity] = str(m.id);
  if (isObj(f.cast)) for (const [k, v] of Object.entries(f.cast)) if (typeof v === "string") cast[k] = v;
  const itemNotes: Record<string, string> = {};
  if (isObj(f.itemNotes)) for (const [k, v] of Object.entries(f.itemNotes)) itemNotes[k] = t(v);
  for (const it of arr(f.items).filter(isObj)) if (typeof it.id === "string" && it.note) itemNotes[it.id] = t(it.note);
  const itemNames: Record<string, string> = {};
  if (isObj(f.itemNames)) for (const [k, v] of Object.entries(f.itemNames)) itemNames[k] = t(v);
  for (const it of arr(f.items).filter(isObj)) if (typeof it.id === "string" && it.name) itemNames[it.id] = t(it.name);
  const exitNames: Record<string, string> = {};
  if (isObj(f.exitNames)) for (const [k, v] of Object.entries(f.exitNames)) exitNames[k] = t(v);
  const debriefBy: Partial<Record<DebriefFact, string[]>> = {};
  if (isObj(f.debriefBy)) for (const k of DEBRIEF_ORDER) if (Array.isArray(f.debriefBy[k])) debriefBy[k] = arr(f.debriefBy[k]).map((d) => t(d));
  const drops = isObj(S) && isObj(S.drop) ? S.drop : {};
  const dropRaw = c.drop ?? drops[chapter];
  const motif = isObj(S) && isObj(S.motif) ? str(S.motif.phrase, "Count the exits.") : "Count the exits.";
  return {
    id: str(f.id),
    chapter,
    ref: str(c.ref),
    title: t(f.title),
    location: t(f.location),
    client,
    summary: t(c.summary),
    dossier: arr(c.dossier).map((d) => t(d)),
    briefing: arr(f.briefing).map((b) => t(b)),
    motif,
    objectives,
    stars,
    fee: num(pay.fee) ?? 0,
    bonuses: arr(pay.bonuses).filter(isObj).map((b) => ({ star: num(b.star) ?? 0, kind: str(b.kind), amount: num(b.amount) ?? 0 })),
    handler: intel.find((n) => n.source === "handler")?.text ?? null,
    debrief: arr(f.debrief).map((d) => t(d)),
    receipt: { ghost: t(rc.ghost), nonLethal: t(rc.nonLethal), lethal: t(rc.lethal) },
    remitted: num(ledger.remitted),
    tally: typeof ledger.tally === "string" ? t(ledger.tally) : null,
    cast,
    itemNotes,
    itemNames,
    exitNames,
    drop: typeof dropRaw === "string" ? t(dropRaw) : null,
    debriefBy,
    remark: typeof f.remark === "string" ? t(f.remark) : null,
    radio: arr(f.radio).filter(isObj).map((r) => ({ on: str(r.on) as RadioTrigger, target: typeof r.target === "string" ? r.target : null, text: t(r.text) })),
    intel,
    tokens: isObj(S) && isObj(S.tokens) ? Object.fromEntries(Object.entries(S.tokens).map(([k, v]) => [k, str(v)])) : {},
    uncounted: typeof f.uncounted === "string" ? t(f.uncounted) : null,
    remarks: arr(f.remarks).filter(isObj).map((r) => ({ when: (isObj(r.when) ? r.when : {}) as RemarkWhen, text: t(r.text) })),
    pencil: typeof c.pencil === "string" ? t(c.pencil) : null,
    stamp: typeof c.stamp === "string" ? t(c.stamp) : null,
    clause: typeof c.clause === "string" ? t(c.clause) : null,
    exitsLine: typeof f.exitsLine === "string" ? t(f.exitsLine) : null,
    tallyAllOptional: typeof ledger.tallyAllOptional === "string" ? t(ledger.tallyAllOptional) : null,
    badges: storyBadges(f.badges, t),
    close: isObj(f.close)
      ? { title: t(f.close.title), nextRef: str(f.close.nextRef), nextTitle: t(f.close.nextTitle), stamp: t(f.close.stamp), pencil: t(f.close.pencil), matched: typeof f.close.matched === "string" ? t(f.close.matched) : null, partial: typeof f.close.partial === "string" ? t(f.close.partial) : null, line: t(f.close.line) }
      : null,
  };
}

export function storyBadges(v: unknown, t: (v: unknown) => string = (x) => str(x)): StoryBadge[] {
  return arr(v).filter(isObj).map((b) => ({ id: str(b.id), name: t(b.name), text: t(b.text), when: arr(b.when), used: arr(b.used).filter((x): x is string => typeof x === "string") }));
}

// ---------- catalog with the prologue ----------

/*
 * The playable game catalog: the prologue mission first (manifest.prologue), then the chapters. A level is playable only
 * when the host has a map for it, so star totals never count levels that are not built.
 */
export function storyCatalog(o: { manifest: unknown; levels: Record<string, unknown>; missions: Record<string, unknown>; strings: unknown; playable?: (id: string) => boolean }): Catalog {
  const m = isObj(o.manifest) ? o.manifest : {};
  const files: Record<string, unknown> = { ...o.levels };
  const chapters = arr(m.chapters).filter(isObj);
  const pro = isObj(m.prologue) ? m.prologue : null;
  if (pro) {
    const id = str(pro.id);
    const mission = o.missions[id];
    if (isObj(mission)) {
      const v = storyLevel({ mission, strings: o.strings });
      files[id] = { title: v.title, location: v.location, stars: v.stars, contract: { ref: v.ref }, unlocks: mission.unlocks, badges: mission.badges };
      chapters.unshift({ id: str(pro.chapter, "c0"), title: str(pro.title, "Prologue"), task: v.summary, levels: [{ id }] });
    }
  }
  const cat = catalogFromStory({ ...m, chapters }, files);
  if (o.playable) for (const ch of cat.chapters) for (const l of ch.levels) l.playable = l.playable && o.playable(l.id);
  return cat;
}

// ---------- documents ----------

export type DocumentKind = "stubs" | "sticky" | "slip" | "label" | "sign" | "whiteboard" | "card" | "terminal" | "paper";

export interface DocumentView {
  id: string;
  kind: DocumentKind;
  // Small caps line above the paper: "Item · stub book".
  label: string;
  title: string;
  text: string;
  // The clue part of text; gets the marker swipe.
  clue: string | null;
  rows: string[][];
  // Row index that gets the marker (the one row that matters in a log).
  mark: number | null;
  foot: string | null;
  // Tally's own note beside the printed paper, so commentary never reads as printed text.
  aside: { text: string; clue: string | null } | null;
  // The second note when read again (noteOnRead).
  later: { text: string; clue: string | null } | null;
  intel: { ref: string; text: string } | null;
  // Carries the story (a carried item, a log, intel or Tally's aside), as opposed to wayfinding; firstRead waits for one.
  story: boolean;
}

/*
 * A readable thing, by the id the game knows it by (item id, prop id or optional objective id).
 * documents.json adds the paper kind, rows and clue; the words themselves stay in the level or mission file.
 */
// `text` is the host's own copy for notes whose words live elsewhere (the map design sidecar's notes).
// `read` holds "<level>:<id>" for every paper read so far (any level): an `asideIf` note shows only once its paper was
// read, so Tally remarks on a match only when the player has both halves.
export function storyDocument(o: { docs: unknown; story: StoryLevel; mission?: unknown; strings: unknown; id: string; text?: string; read?: ReadonlySet<string> }): DocumentView | null {
  const t = (v: unknown) => storyText(o.strings, v);
  const lv = isObj(o.docs) && isObj(o.docs[o.story.id]) ? (o.docs[o.story.id] as Obj) : {};
  const d = isObj(lv[o.id]) ? (lv[o.id] as Obj) : null;
  const mission = isObj(o.mission) ? o.mission : {};
  const item = arr(mission.items).filter(isObj).find((x) => x.id === o.id);
  const prop = arr(mission.props).filter(isObj).find((x) => x.id === o.id);
  const objective = arr(mission.objectives).filter(isObj).find((x) => x.id === o.id);
  const noteRef = d && typeof d.note === "string" ? o.story.itemNotes[d.note] : undefined;
  const text = d && d.text ? t(d.text) : noteRef ?? (item ? t(item.note) : prop ? t(prop.text) : objective?.reveal ? t(objective.reveal) : (o.story.itemNotes[o.id] ?? o.text ?? ""));
  if (!text && !d) return null;
  const laterText = d && d.later ? t(d.later) : item?.noteOnRead ? t(item.noteOnRead) : "";
  const intelLine = d && typeof d.intel === "string"
    ? o.story.intel.find((n) => n.id === d.intel)
    : o.story.intel.find((n) => n.source === "field" && (n.item === o.id || (d !== null && n.item === d.note)));
  const read = o.read ?? new Set<string>();
  const cond = arr(d?.asideIf).filter(isObj).find((a) => arr(a.read).some((r) => read.has(str(r).includes(":") ? str(r) : `${o.story.id}:${str(r)}`)));
  const asideKey = cond ? str(cond.text) : d && typeof d.aside === "string" ? d.aside : null;
  const asideText = asideKey ? (o.story.itemNotes[asideKey] ?? t(asideKey)) : "";
  const asideClue = cond ? cond.clue : d?.asideClue;
  return {
    id: o.id,
    kind: (str(d?.kind, prop ? str(prop.kind, "paper") : "paper") as DocumentKind),
    label: t(d?.label ?? (item || o.story.itemNotes[o.id] ? `Item · ${o.id.replace(/[-.]/g, " ")}` : "Found on site")),
    title: t(d?.title ?? ""),
    text,
    clue: typeof d?.clue === "string" ? t(d.clue) : null,
    rows: arr(d?.rows).map((r) => arr(r).map((c) => t(c))),
    mark: num(d?.mark),
    aside: asideText ? { text: asideText, clue: typeof asideClue === "string" ? t(asideClue) : null } : null,
    foot: typeof d?.foot === "string" ? t(d.foot) : null,
    later: laterText ? { text: laterText, clue: typeof d?.laterClue === "string" ? t(d.laterClue) : null } : null,
    intel: intelLine ? { ref: o.story.ref, text: intelLine.text } : null,
    story: !!item || o.id in o.story.itemNotes || (d !== null && (arr(d.rows).length > 0 || typeof d.note === "string")) || !!intelLine || !!asideText,
  };
}

// ---------- leads ----------

// An opportunity note (documents.json `lead`): one short line for the Tab view and the device or spot it names, pinned
// on the pause map and in the Tab world once read.
export interface Lead {
  id: string;
  text: string;
  pin: { entity: string; label: string } | null;
}

export function leadOf(docs: unknown, levelId: string, id: string): Lead | null {
  const lv = isObj(docs) && isObj(docs[levelId]) ? (docs[levelId] as Obj) : {};
  const d = isObj(lv[id]) ? (lv[id] as Obj) : null;
  const l = d && isObj(d.lead) ? d.lead : null;
  if (!l || typeof l.text !== "string") return null;
  return { id, text: l.text, pin: typeof l.pin === "string" ? { entity: l.pin, label: str(l.pinLabel, l.pin) } : null };
}

// The leads read this run, in reading order; read() answers only the first read of each.
export function leadBook(docs: unknown, levelId: string): { read(id: string): Lead | null; list(): Lead[] } {
  const got: Lead[] = [];
  return {
    read(id) {
      if (got.some((x) => x.id === id)) return null;
      const l = leadOf(docs, levelId, id);
      if (l) got.push(l);
      return l;
    },
    list: () => [...got],
  };
}

// Splits text around the clue so a screen can wrap only that part.
export function splitClue(text: string, clue: string | null): [string, string, string] {
  const i = clue ? text.indexOf(clue) : -1;
  return i < 0 || !clue ? [text, "", ""] : [text.slice(0, i), clue, text.slice(i + clue.length)];
}

// ---------- chatter ----------

export type GuardState = "calm" | "suspicious" | "alert";

export interface ChatterLine {
  speaker: string;
  characterId: string | null;
  text: string;
  lineId: string;
  // True for the character's own lines, false for the shared pool.
  personal: boolean;
}

export interface ChatterQuery {
  levelId: string;
  // The map entity name (guard-patrol) or a character id (g-brannock).
  npc: string;
  // Game AI states are mapped onto calm / suspicious / alert.
  state: string;
  location?: string;
  // Zone label for {room} in a line; a generator suffix like "(2)" is dropped.
  room?: string;
  event?: string;
  // Seconds on a clock that runs across retries; with it no line repeats within noRepeatS (audio S3-21).
  at?: number;
  // Facility time, seconds since midnight (a clock level). A line with a `when.clock` window plays only inside it, and
  // never on a level without a clock: "three fifty-nine" at 03:56 would teach the wrong schedule (story S4-2).
  clock?: number;
}

// "03:59" or "03:59:30" -> seconds since midnight; null if it does not parse.
export function clockSeconds(v: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(str(v));
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0) : null;
}

// A line's `when.clock` {after, before} window: after is inclusive, before exclusive; no window always fits.
export function inClockWindow(when: unknown, clock: number | undefined): boolean {
  const c = isObj(when) && isObj(when.clock) ? when.clock : null;
  if (!c) return true;
  if (clock === undefined) return false;
  return clock >= (clockSeconds(c.after) ?? -Infinity) && clock < (clockSeconds(c.before) ?? Infinity);
}

export interface ExchangeLine {
  characterId: string;
  speaker: string;
  text: string;
}

export interface Exchange {
  id: string;
  lines: ExchangeLine[];
}

export interface StoryChatter {
  nameOf(levelId: string, npc: string): string | null;
  characterOf(levelId: string, npc: string): string | null;
  line(q: ChatterQuery): ChatterLine | null;
  // Character ids this NPC has overheard exchanges with.
  partners(levelId: string, npc: string): string[];
  // The next unused exchange between two NPCs (map names or character ids), cycling once all are used.
  exchange(levelId: string, a: string, b: string): Exchange | null;
  // A cued exchange (pool `cue`, e.g. a clock step's exchange id), optionally only one naming this NPC; cycles like exchange.
  cued(levelId: string, cue: string, npc?: string): Exchange | null;
}

const STATE_ALIAS: Record<string, GuardState> = {
  calm: "calm", idle: "calm", patrol: "calm", working: "calm",
  curious: "suspicious", suspicious: "suspicious", investigate: "suspicious", investigating: "suspicious", searching: "suspicious", search: "suspicious",
  alert: "alert", alarmed: "alert", hunting: "alert", hunt: "alert", chase: "alert", combat: "alert",
  // Detain is the catch itself: never a calm line.
  detain: "alert",
};

export function guardState(s: string): GuardState {
  return STATE_ALIAS[s] ?? "calm";
}

/*
 * Named lines for guards and civilians. A character's own `voice` lines come first (two in three picks), then the
 * level's shared pools. No line repeats for a speaker until that speaker has used every line that fits.
 */
export function storyChatter(o: { levels: StoryLevel[]; characters: unknown[]; pools: unknown[]; levelPools?: Record<string, string[]>; seed?: number; noRepeatS?: number }): StoryChatter {
  const noRepeatS = o.noRepeatS ?? 300;
  const heardAt = new Map<string, number>();
  const chars = new Map<string, Obj>();
  for (const c of o.characters) if (isObj(c) && typeof c.id === "string") chars.set(c.id, c);
  const pools = new Map<string, Obj[]>();
  for (const p of o.pools) if (isObj(p) && typeof p.id === "string") pools.set(p.id, arr(p.lines).filter(isObj));
  const levels = new Map(o.levels.map((l) => [l.id, l]));
  const used = new Map<string, Set<string>>();
  // Small LCG: chatter is presentation only, but a seed keeps screenshots and tests stable.
  let seed = (o.seed ?? 1) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

  const characterOf = (levelId: string, npc: string): string | null => {
    if (chars.has(npc)) return npc;
    const lv = levels.get(levelId);
    const id = lv?.cast[npc];
    if (id && chars.has(id)) return id;
    return null;
  };
  const nameOf = (levelId: string, npc: string): string | null => {
    const id = characterOf(levelId, npc);
    const c = id ? chars.get(id) : undefined;
    return c ? str(c.name) || null : null;
  };

  const line = (q: ChatterQuery): ChatterLine | null => {
    const id = characterOf(q.levelId, q.npc);
    const c = id ? chars.get(id) : undefined;
    const state = guardState(q.state);
    const role = str(c?.role, "guard");
    const speaker = c ? str(c.name) : role === "civilian" ? "Civilian" : "Guard";
    const others = Object.values(levels.get(q.levelId)?.cast ?? {}).filter((x) => x !== id).map((x) => str(chars.get(x)?.name)).filter(Boolean);
    const room = (q.room ?? "room").replace(/\s*\(\d+\)$/, "").toLowerCase();
    const tokens: Record<string, string> = { ...levels.get(q.levelId)?.tokens, other: others[0] ?? "Hey", room };
    const fill = (text: string) => text.replace(/\{(\w+)\}/g, (m, k: string) => tokens[k] ?? m);
    const never = c && Array.isArray(c.never) && c.never.length ? new RegExp(`\\b(${arr(c.never).map((w) => str(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i") : null;
    // A voice line is a string or {text, when: {clock, event}}; an event line plays only on its event, and wins there.
    const voice = (c && isObj(c.voice) ? arr(c.voice[state]) : []).map((x, i) => ({ i, text: isObj(x) ? str(x.text) : str(x), when: isObj(x) && isObj(x.when) ? x.when : {} }));
    const fits = voice.filter((v) => v.text && inClockWindow(v.when, q.clock) && (!arr(v.when.event).length || (q.event !== undefined && arr(v.when.event).includes(q.event))));
    const onEvent = fits.filter((v) => arr(v.when.event).length > 0);
    const own = (onEvent.length ? onEvent : fits).map((v) => ({ id: `${id}.${state}.${v.i}`, text: v.text, weight: 1, personal: true }));
    const poolIds = [...new Set([...(c ? arr(c.chatterPools) : []), ...(o.levelPools?.[q.levelId] ?? [])].filter((x): x is string => typeof x === "string"))];
    const shared = poolIds.flatMap((pid) =>
      (pools.get(pid) ?? [])
        .filter((l) => {
          const w = isObj(l.when) ? l.when : {};
          if (!arr(w.state).includes(state)) return false;
          if (arr(w.role).length && !arr(w.role).includes(role)) return false;
          if (arr(w.location).length && q.location && !arr(w.location).includes(q.location)) return false;
          if (arr(w.event).length ? !q.event || !arr(w.event).includes(q.event) : q.event !== undefined) return false;
          if (!inClockWindow(w, q.clock)) return false;
          // A shared line a character would never say (Kestle sits all night: no laps) stays in the pool for others.
          if (never && never.test(str(l.text))) return false;
          // {other} needs a second named person on the floor.
          return !(str(l.text).includes("{other}") && others.length === 0);
        })
        .map((l) => ({ id: `${pid}.${str(l.id)}`, text: str(l.text), weight: num(l.weight) ?? 1, personal: false })),
    );
    if (onEvent.length) shared.length = 0;
    const key = id ?? q.npc;
    const seen = used.get(key) ?? new Set<string>();
    used.set(key, seen);
    // Silence beats a repeat: a line heard in the last noRepeatS is not a candidate at all.
    const recent = (x: { id: string }) => q.at !== undefined && q.at - (heardAt.get(x.id) ?? -Infinity) < noRepeatS;
    if (q.at !== undefined) {
      own.splice(0, own.length, ...own.filter((x) => !recent(x)));
      shared.splice(0, shared.length, ...shared.filter((x) => !recent(x)));
    }
    const fresh = (xs: typeof own) => xs.filter((x) => !seen.has(x.id));
    let pick = own.length && (rnd() < 2 / 3 || !shared.length) ? fresh(own) : fresh(shared);
    if (!pick.length) pick = fresh([...own, ...shared]);
    if (!pick.length) {
      for (const x of [...own, ...shared]) seen.delete(x.id);
      pick = [...own, ...shared];
    }
    if (!pick.length) return null;
    const total = pick.reduce((a, x) => a + x.weight, 0);
    let r = rnd() * total;
    const chosen = pick.find((x) => (r -= x.weight) < 0) ?? pick[pick.length - 1]!;
    seen.add(chosen.id);
    if (q.at !== undefined) heardAt.set(chosen.id, q.at);
    return { speaker, characterId: id, text: fill(chosen.text), lineId: chosen.id, personal: chosen.personal };
  };

  const exchanges = o.pools.filter(isObj).flatMap((p) =>
    arr(p.exchanges).filter(isObj).map((x) => ({
      id: `${str(p.id)}.${str(x.id)}`,
      between: arr(x.between).map((c) => str(c)),
      lines: arr(x.lines).filter(isObj).map((l) => ({ by: str(l.by), text: str(l.text) })),
      cue: typeof x.cue === "string" ? x.cue : null,
    })),
  );
  // Cued talk is tied to a moment ("Lowell, desk." at 04:00), so a chance meeting never plays it.
  const casual = exchanges.filter((x) => x.cue === null);
  const usedEx = new Set<string>();
  const pairOf = (levelId: string, a: string, b: string) => [characterOf(levelId, a), characterOf(levelId, b)];
  const partners = (levelId: string, npc: string): string[] => {
    const id = characterOf(levelId, npc);
    return id ? [...new Set(casual.filter((x) => x.between.includes(id)).flatMap((x) => x.between.filter((c) => c !== id)))] : [];
  };
  const pick = (levelId: string, fits: typeof exchanges): Exchange | null => {
    if (!fits.length) return null;
    let fresh = fits.filter((x) => !usedEx.has(x.id));
    if (!fresh.length) {
      for (const x of fits) usedEx.delete(x.id);
      fresh = fits;
    }
    const x = fresh[Math.floor(rnd() * fresh.length)]!;
    usedEx.add(x.id);
    const tokens = levels.get(levelId)?.tokens ?? {};
    return { id: x.id, lines: x.lines.map((l) => ({ characterId: l.by, speaker: str(chars.get(l.by)?.name, l.by), text: l.text.replace(/\{(\w+)\}/g, (m, k: string) => tokens[k] ?? m) })) };
  };
  const exchange = (levelId: string, a: string, b: string): Exchange | null => {
    const [ca, cb] = pairOf(levelId, a, b);
    if (!ca || !cb || ca === cb) return null;
    return pick(levelId, casual.filter((x) => x.between.includes(ca) && x.between.includes(cb)));
  };
  const cued = (levelId: string, cue: string, npc?: string): Exchange | null => {
    const id = npc === undefined ? null : characterOf(levelId, npc);
    if (npc !== undefined && !id) return null;
    return pick(levelId, exchanges.filter((x) => x.cue === cue && (!id || x.between.includes(id))));
  };

  return { nameOf, characterOf, line, partners, exchange, cued };
}

/*
 * When calm chatter is due. The first line comes 8-12 s after someone is in earshot, then one every 15-25 s while
 * anyone stays in earshot; 5 s out of earshot re-arms the short first wait. Pure and seeded, so tests can count lines.
 */
export interface ChatterClock {
  step(tick: number, inRange: boolean): boolean;
  reset(): void;
}

export function chatterClock(o: { tickRate: number; seed?: number; firstS?: [number, number]; gapS?: [number, number] }): ChatterClock {
  const [f0, f1] = o.firstS ?? [8, 12];
  const [g0, g1] = o.gapS ?? [15, 25];
  let seed = (o.seed ?? 1) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const ticks = (a: number, b: number) => Math.round((a + rnd() * (b - a)) * o.tickRate);
  let due: number | null = null;
  let lastIn = -Infinity;
  return {
    step(tick, inRange) {
      if (!inRange) {
        // A patrol that steps behind a corner for a moment keeps its place in the queue.
        if (tick - lastIn > 5 * o.tickRate) due = null;
        return false;
      }
      lastIn = tick;
      if (due === null) {
        due = tick + ticks(f0, f1);
        return false;
      }
      if (tick < due) return false;
      due = tick + ticks(g0, g1);
      return true;
    },
    reset() {
      due = null;
    },
  };
}

// ---------- overheard ----------

const COMPASS = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];

// Screen up is north, as on the briefing map.
export function compass(dx: number, dy: number): string {
  return COMPASS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8]!;
}

/*
 * Speech from someone the player cannot see. The voice stays a wordless murmur, so the caption is the only carrier and
 * shows by default. The speaker is named only once Tally has seen them; before that it is a voice from a direction.
 */
export function overheardCaption(o: { speaker: string; text: string; seen: boolean; dx?: number; dy?: number }): string {
  if (o.seen) return `${o.speaker}: ${o.text}`;
  const dir = o.dx !== undefined && o.dy !== undefined && o.dx * o.dx + o.dy * o.dy > 1 ? ` (${compass(o.dx, o.dy)})` : "";
  return `Voice${dir}: ${o.text}`;
}

// ---------- Lantern's prologue cards ----------

// Lantern's words for the HUD's first-time tips, keyed by tip id, plus "handoff" for the first second of Open Plan.
export function lanternCards(strings: unknown): Record<string, string> {
  const l = isObj(strings) && isObj(strings.lantern) && isObj(strings.lantern.cards) ? strings.lantern.cards : {};
  return Object.fromEntries(Object.entries(l).filter(([, v]) => typeof v === "string").map(([k, v]) => [k, storyText(strings, v)]));
}

// ---------- caught ----------

export type CaughtCause = "seen" | "touch" | "heard" | "camera" | "alarm" | "body";

export interface CaughtInput {
  levelId: string;
  catcher: string | null;
  cause: CaughtCause;
  // Room label where it happened ("corridor").
  room?: string | null;
  light?: "lit" | "dim" | "dark" | null;
  // How long the catcher had sight before the grab.
  seconds?: number | null;
  canRewind: boolean;
  // What the rewind does here (rewindLabel()).
  rewindLabel?: string;
  // The run's last checkpoint ("Checkpoint 04:00"); absent when the run has none.
  checkpointLabel?: string;
  // Seconds from the catcher's last spot to the catch; over 2 s the card says he never lost sight (G3-13).
  chaseSeconds?: number | null;
  // The catcher's own alert line ("Kestle: I see you."), quoted above the tip.
  quote?: string | null;
  // A newcomer caught again (2nd catch, setup card never answered): the card offers gentler settings (UI4-10 / U4-15).
  offerAssist?: boolean;
}

const TIPS: Record<CaughtCause, string> = {
  seen: "Lit floor shows you from across the room. Cross it crouched, or cut the lights first.",
  touch: "Guards walk the same loop. Wait in a doorway until the back is turned.",
  heard: "Running is loud. Walk near guards, and crouch on hard floors.",
  camera: "Cameras sweep. Count the sweep, then cross behind it.",
  alarm: "An alarm sends everyone. Break sight, then hide before they arrive.",
  body: "A found body puts the floor on alert. Hide bodies in the dark or in a cabinet.",
};

// "Seen" depends on the light where it happened, so the tip follows the room rather than repeating one line.
const SEEN_BY_LIGHT: Record<"lit" | "dim" | "dark", string> = {
  lit: TIPS.seen,
  dim: "Dim light hides you only at a distance. Crouch, and keep two tiles clear of a guard.",
  dark: "Dark hides you, not your outline up close. Wait for the back to turn before you pass.",
};

// Lantern's one margin word per cause: present, never a speech.
const MARGIN: Record<CaughtCause, string> = {
  seen: "Noted.",
  touch: "Too close.",
  heard: "Loud.",
  camera: "Noted.",
  alarm: "Expensive.",
  body: "Untidy.",
};

// The rewind lands on the last calm moment, not a fixed 10 s (GI-14); `left` is Infinity when charges are unlimited.
export function rewindLabel(caughtTick: number, targetTick: number, left: number, tickRate = 20): string {
  const charges = Number.isFinite(left) ? `${left} left` : "";
  if (targetTick <= 0) return charges ? `Back to the start (${charges})` : "Back to the start";
  const ago = Math.max(1, Math.round((caughtTick - targetTick) / tickRate));
  return `Back to the last quiet moment (${ago} s ago${charges ? `, ${charges}` : ""})`;
}

const CHASE_LINE = "He never lost sight of you.";
const CHASE_TIP = "Break line of sight: a door, a corner, a hiding spot.";

export function caughtView(c: CaughtInput): { line: string; tip: string; quote: string | null; margin: string } {
  const who = c.catcher || "A guard";
  const where = c.room ? ` in the ${c.light && c.light !== "dim" ? `${c.light} ` : ""}${c.room.toLowerCase()}` : "";
  // Says what the number is (U3-21): how long he had you in view before the catch.
  const secs = c.seconds != null && c.seconds > 0 ? ` You were in view for ${c.seconds.toFixed(1)} s` : "";
  const line =
    c.cause === "seen" ? `${who} saw you${where}.${secs}${secs ? "." : ""}`
    : c.cause === "touch" ? `${who} walked straight into you${where}.`
    : c.cause === "heard" ? `${who} heard you and followed the sound${where}.`
    : c.cause === "camera" ? `A camera caught you${where}, and ${c.catcher ?? "a guard"} came running.`
    : c.cause === "body" ? `${who} found a body and searched until finding you${where}.`
    : `The alarm brought ${c.catcher ?? "the guards"} to you${where}.`;
  const chased = c.cause === "seen" && c.chaseSeconds != null && c.chaseSeconds > 2;
  if (chased) return { line: `${who} saw you${where}. ${CHASE_LINE}`, tip: CHASE_TIP, quote: c.quote ?? null, margin: MARGIN[c.cause] };
  const tip = c.cause === "seen" && c.light ? SEEN_BY_LIGHT[c.light] : TIPS[c.cause];
  return { line, tip, quote: c.quote ?? null, margin: MARGIN[c.cause] };
}

// ---------- debrief ----------

export interface RunLike {
  objectives: { id: string; done: boolean; optional?: boolean }[];
  stars: { id?: string; kind: string; met: boolean }[];
  stats: { ticks: number; spots: number; kills?: number; noticed?: number };
  receipt?: { variant: StyleVariant } | null;
  badges?: string[];
  // missions RunFacts: the route the run took on a clock level.
  facts?: { rollCallsMissed?: number; openedEarly?: boolean; missedVan?: boolean };
}

export interface DebriefInput {
  levelId: string;
  story: StoryLevel;
  result: RunLike;
  // Star kinds the run met but may not keep (normal difficulty: the ghost star after a rewind).
  voided?: string[];
  // null when rewinds are off (hard).
  rewinds?: number | null;
  tickRate?: number;
  // Default true: the shell records stars and time in the save before it shows the card.
  record?: boolean;
  // A civilian raised the alarm or ran for help.
  witness?: boolean;
  // The director's line for this run (already checked), else the level's authored remark is used.
  remark?: string | null;
  // Earlier contracts' carbons in campaign order (ledgerColumn), stacked down the side of this one; null = not played.
  column?: { ref: string; remitted: number | null }[];
  // Papers read this run (map ids): the chapter close ticks the column against the ledger only once it was read.
  read?: string[];
  // An assist was on (UI-16): the receipt gets a small stamp, nothing else changes.
  assisted?: boolean;
  // Par in seconds, given only once the level has a clear (missions parShown, LI-14).
  parSeconds?: number | null;
  // The level's own badges this run earned (ids from story.badges).
  badges?: string[];
}

export function debriefFacts(d: Pick<DebriefInput, "result" | "rewinds" | "witness">, style: StyleVariant): Set<DebriefFact> {
  const f = new Set<DebriefFact>();
  if (style === "lethal") f.add("lethal");
  const rf = d.result.facts;
  if ((rf?.rollCallsMissed ?? 0) > 0) f.add("missedCall");
  if (rf?.missedVan) f.add("gate");
  if (rf?.openedEarly) f.add("early");
  if (d.witness) f.add("witness");
  if (d.result.stats.spots > 0) f.add("spotted");
  if ((d.rewinds ?? 0) > 0) f.add("rewound");
  return f;
}

export interface DebriefView {
  levelId: string;
  ref: string;
  title: string;
  stars: { star: number; text: string; met: boolean; voided: boolean }[];
  earned: [boolean, boolean, boolean];
  objectives: { text: string; done: boolean; optional: boolean }[];
  fee: number;
  feeEarned: boolean;
  lines: { star: number; text: string; amount: number; earned: boolean }[];
  paid: number;
  remitted: number | null;
  style: StyleVariant;
  styleLine: string;
  tally: string | null;
  column: { ref: string; remitted: number | null }[];
  uncounted: string | null;
  debrief: string[];
  // Lantern's one-line remark on this run, in the margin.
  remark: string | null;
  timeS: number;
  parS: number | null;
  spots: number;
  noticed: number | null;
  neverNoticed: boolean;
  badges: { id: string; name: string; text: string }[];
  rewinds: number | null;
  assisted: boolean;
  close: ChapterCloseView | null;
}

export interface ChapterCloseView extends ChapterClose {
  // Every carbon of the chapter, this one last; null = a contract not played on this save.
  carbons: { ref: string; remitted: number | null }[];
  // The ledger was read this run, so the pencil ticks the matching rows.
  ticked: boolean;
}

export function debriefView(d: DebriefInput): DebriefView {
  const s = d.story;
  const voided = new Set(d.voided ?? []);
  const metKind = (kind: string) => d.result.stars.some((x) => x.kind === kind && x.met);
  const stars = [1, 2, 3].map((n) => {
    const def = s.stars.find((x) => x.star === n);
    const kind = def?.kind ?? (n === 1 ? "finish" : "");
    const met = kind !== "" && metKind(kind);
    const lost = met && voided.has(kind);
    return { star: n, text: def?.text ?? "", met: met && !lost, voided: lost };
  });
  const earned = stars.map((x) => x.met) as [boolean, boolean, boolean];
  const feeEarned = earned[0];
  const lines = s.bonuses.map((b) => ({ star: b.star, text: stars[b.star - 1]?.text ?? b.kind, amount: b.amount, earned: feeEarned && (stars[b.star - 1]?.met ?? false) }));
  const paid = (feeEarned ? s.fee : 0) + lines.reduce((a, l) => a + (l.earned ? l.amount : 0), 0);
  const kills = d.result.stats.kills ?? 0;
  const raw: StyleVariant = d.result.receipt?.variant ?? (kills > 0 ? "lethal" : d.result.stats.spots === 0 ? "ghost" : "nonLethal");
  // A rewound or voided run never reads "Nobody saw you": the slip says what the stars say (critic round 3 W3-10).
  const style: StyleVariant = raw === "ghost" && ((d.rewinds ?? 0) > 0 || voided.size > 0) ? "nonLethal" : raw;
  const facts = debriefFacts(d, style);
  const fact = DEBRIEF_ORDER.find((k) => facts.has(k) && (s.debriefBy[k]?.length ?? 0) > 0);
  const opts = d.result.objectives.filter((o) => o.optional ?? s.objectives.find((x) => x.id === o.id)?.optional);
  const pencil = s.tallyAllOptional && opts.length > 0 && opts.every((o) => o.done) ? s.tallyAllOptional : s.tally;
  const tally = pencil && s.remitted !== null
    ? pencil.replace("{remitted}", money(s.remitted, false)).replace("{paid}", money(paid, false))
    : null;
  return {
    assisted: d.assisted === true,
    levelId: d.levelId,
    ref: s.ref,
    title: s.title,
    stars,
    earned,
    objectives: d.result.objectives.map((o) => {
      const so = s.objectives.find((x) => x.id === o.id);
      return { text: so?.text ?? o.id, done: o.done, optional: o.optional ?? so?.optional ?? false };
    }),
    fee: s.fee,
    feeEarned,
    lines,
    paid,
    remitted: s.remitted,
    style,
    styleLine: s.receipt[style],
    tally,
    column: d.column ?? [],
    uncounted: s.uncounted,
    debrief: fact ? s.debriefBy[fact]! : s.debrief,
    remark: d.remark ?? s.remark,
    timeS: d.result.stats.ticks / (d.tickRate ?? 20),
    parS: d.parSeconds ?? null,
    spots: d.result.stats.spots,
    noticed: d.result.stats.noticed ?? null,
    neverNoticed: d.result.badges?.includes("never-noticed") ?? false,
    badges: s.badges.filter((b) => d.badges?.includes(b.id)).map((b) => ({ id: b.id, name: b.name, text: b.text })),
    rewinds: d.rewinds === undefined ? 0 : d.rewinds,
    close: s.close
      ? { ...s.close, carbons: [...(d.column ?? []), ...(s.remitted !== null ? [{ ref: s.ref, remitted: s.remitted }] : [])], ticked: (d.read ?? []).includes("ledger") }
      : null,
  };
}

// ---------- the pencil column ----------

// The carbons before `upTo`, in play order; ids are the catalog order (prologue first), stories read each one.
// `cleared` (the save): a contract not cleared yet keeps its line blank, so the column reads as earned (story S4-15).
export function ledgerColumn(ids: string[], storyOf: (id: string) => StoryLevel | undefined, upTo: string, cleared?: (id: string) => boolean): { ref: string; remitted: number | null }[] {
  const at = ids.indexOf(upTo);
  if (at < 0) return [];
  return ids.slice(0, at).flatMap((id) => {
    const st = storyOf(id);
    return st && st.remitted !== null ? [{ ref: st.ref, remitted: !cleared || cleared(id) ? st.remitted : null }] : [];
  });
}

// ---------- Lantern on the radio ----------

// Each authored trigger speaks once per run; the host decides when a trigger holds and keeps it quiet during a chase.
export function storyRadio(story: StoryLevel): { line(on: RadioTrigger, target?: string): string | null; targets(): string[] } {
  const said = new Set<RadioLine>();
  return {
    line(on, target) {
      const r = story.radio.find((x) => x.on === on && !said.has(x) && (on !== "near" || x.target === target));
      if (!r) return null;
      said.add(r);
      return r.text;
    },
    targets: () => story.radio.filter((x) => x.on === "near" && x.target).map((x) => x.target!),
  };
}
