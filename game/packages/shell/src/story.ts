// Story views built from content/story files: level and mission texts, documents, chatter, debrief and caught lines.
// Everything here is pure data in, data out, so the game, the preview and the tests share one reading of the content.
import { catalogFromStory, type Catalog } from "./catalog.js";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export type StyleVariant = "ghost" | "nonLethal" | "lethal";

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
  intel: { id: string; source: string; text: string; item: string | null }[];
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
    intel,
  };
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
      files[id] = { title: v.title, location: v.location, stars: v.stars, contract: { ref: v.ref }, unlocks: mission.unlocks };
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
  foot: string | null;
  // The second note when read again (noteOnRead).
  later: { text: string; clue: string | null } | null;
  intel: { ref: string; text: string } | null;
}

/*
 * A readable thing, by the id the game knows it by (item id, prop id or optional objective id).
 * documents.json adds the paper kind, rows and clue; the words themselves stay in the level or mission file.
 */
// `text` is the host's own copy for notes whose words live elsewhere (the map design sidecar's notes).
export function storyDocument(o: { docs: unknown; story: StoryLevel; mission?: unknown; strings: unknown; id: string; text?: string }): DocumentView | null {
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
  const intelLine = o.story.intel.find((n) => n.source === "field" && (n.item === o.id || (d !== null && (n.id === d.intel || n.item === d.note))));
  return {
    id: o.id,
    kind: (str(d?.kind, prop ? str(prop.kind, "paper") : "paper") as DocumentKind),
    label: t(d?.label ?? (item || o.story.itemNotes[o.id] ? `Item · ${o.id.replace(/[-.]/g, " ")}` : "Found on site")),
    title: t(d?.title ?? ""),
    text,
    clue: typeof d?.clue === "string" ? t(d.clue) : null,
    rows: arr(d?.rows).map((r) => arr(r).map((c) => t(c))),
    foot: typeof d?.foot === "string" ? t(d.foot) : null,
    later: laterText ? { text: laterText, clue: typeof d?.laterClue === "string" ? t(d.laterClue) : null } : null,
    intel: intelLine ? { ref: o.story.ref, text: intelLine.text } : null,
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
  event?: string;
}

export interface StoryChatter {
  nameOf(levelId: string, npc: string): string | null;
  characterOf(levelId: string, npc: string): string | null;
  line(q: ChatterQuery): ChatterLine | null;
}

const STATE_ALIAS: Record<string, GuardState> = {
  calm: "calm", idle: "calm", patrol: "calm", working: "calm",
  curious: "suspicious", suspicious: "suspicious", investigate: "suspicious", investigating: "suspicious", searching: "suspicious", search: "suspicious",
  alert: "alert", alarmed: "alert", hunting: "alert", hunt: "alert", chase: "alert", combat: "alert",
};

export function guardState(s: string): GuardState {
  return STATE_ALIAS[s] ?? "calm";
}

/*
 * Named lines for guards and civilians. A character's own `voice` lines come first (two in three picks), then the
 * level's shared pools. No line repeats for a speaker until that speaker has used every line that fits.
 */
export function storyChatter(o: { levels: StoryLevel[]; characters: unknown[]; pools: unknown[]; levelPools?: Record<string, string[]>; seed?: number }): StoryChatter {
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
    const fill = (text: string) => text.replace(/\{other\}/g, others[0] ?? "Hey");
    const voice = c && isObj(c.voice) ? arr(c.voice[state]).filter((x): x is string => typeof x === "string") : [];
    const own = voice.map((text, i) => ({ id: `${id}.${state}.${i}`, text, weight: 1, personal: true }));
    const poolIds = [...new Set([...(c ? arr(c.chatterPools) : []), ...(o.levelPools?.[q.levelId] ?? [])].filter((x): x is string => typeof x === "string"))];
    const shared = poolIds.flatMap((pid) =>
      (pools.get(pid) ?? [])
        .filter((l) => {
          const w = isObj(l.when) ? l.when : {};
          if (!arr(w.state).includes(state)) return false;
          if (arr(w.role).length && !arr(w.role).includes(role)) return false;
          if (arr(w.location).length && q.location && !arr(w.location).includes(q.location)) return false;
          if (arr(w.event).length ? !q.event || !arr(w.event).includes(q.event) : q.event !== undefined) return false;
          // {other} needs a second named person on the floor.
          return !(str(l.text).includes("{other}") && others.length === 0);
        })
        .map((l) => ({ id: `${pid}.${str(l.id)}`, text: str(l.text), weight: num(l.weight) ?? 1, personal: false })),
    );
    const key = id ?? q.npc;
    const seen = used.get(key) ?? new Set<string>();
    used.set(key, seen);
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
    return { speaker, characterId: id, text: fill(chosen.text), lineId: chosen.id, personal: chosen.personal };
  };

  return { nameOf, characterOf, line };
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
}

const TIPS: Record<CaughtCause, string> = {
  seen: "Lit floor shows you from across the room. Cross it crouched, or cut the lights first.",
  touch: "Guards walk the same loop. Wait in a doorway until the back is turned.",
  heard: "Running is loud. Walk near guards, and crouch on hard floors.",
  camera: "Cameras sweep. Count the sweep, then cross behind it.",
  alarm: "An alarm sends everyone. Break sight, then hide before they arrive.",
  body: "A found body puts the floor on alert. Hide bodies in the dark or in a cabinet.",
};

export function caughtView(c: CaughtInput): { line: string; tip: string } {
  const who = c.catcher || "A guard";
  const where = c.room ? ` in the ${c.light && c.light !== "dim" ? `${c.light} ` : ""}${c.room.toLowerCase()}` : "";
  const secs = c.seconds != null && c.seconds > 0 ? ` (${c.seconds.toFixed(1)} s)` : "";
  const line =
    c.cause === "seen" ? `${who} saw you${where}${secs}.`
    : c.cause === "touch" ? `${who} walked straight into you${where}.`
    : c.cause === "heard" ? `${who} heard you and followed the sound${where}.`
    : c.cause === "camera" ? `A camera caught you${where}, and ${c.catcher ?? "a guard"} came running.`
    : c.cause === "body" ? `${who} found a body and searched until finding you${where}.`
    : `The alarm brought ${c.catcher ?? "the guards"} to you${where}.`;
  return { line, tip: TIPS[c.cause] };
}

// ---------- debrief ----------

export interface RunLike {
  objectives: { id: string; done: boolean; optional?: boolean }[];
  stars: { id?: string; kind: string; met: boolean }[];
  stats: { ticks: number; spots: number; kills?: number };
  receipt?: { variant: StyleVariant } | null;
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
  debrief: string[];
  timeS: number;
  spots: number;
  rewinds: number | null;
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
  const style: StyleVariant = d.result.receipt?.variant ?? (kills > 0 ? "lethal" : d.result.stats.spots === 0 ? "ghost" : "nonLethal");
  const tally = s.tally && s.remitted !== null
    ? s.tally.replace("{remitted}", money(s.remitted, false)).replace("{paid}", money(paid, false))
    : null;
  return {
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
    debrief: s.debrief,
    timeS: d.result.stats.ticks / (d.tickRate ?? 20),
    spots: d.result.stats.spots,
    rewinds: d.rewinds === undefined ? 0 : d.rewinds,
  };
}
