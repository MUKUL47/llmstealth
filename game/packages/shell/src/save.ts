import { DETECTION_ASSISTS, GAME_SPEEDS, defaultAssists, type AssistSettings } from "./hud.js";

export const SAVE_VERSION = 2;
export const SAVE_KEY = "ghostledger.save";
export const BACKUP_KEY = "ghostledger.save.bak";
export const CORRUPT_KEY = "ghostledger.save.corrupt";

export interface AudioSettings {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
  // HRTF panning in the sound engine; it only helps on headphones.
  headphones: boolean;
  // A soft rising cue when an unseen guard closes in; off by default because it may tell too much (audio round 3).
  approachCue: boolean;
}

export type HoldMode = "hold" | "toggle";
export type DetectPalette = "default" | "cbSafe";

export interface AccessSettings {
  reducedMotion: boolean;
  textScale: number;
  highContrastHud: boolean;
  crouchMode: HoldMode;
  runMode: HoldMode;
  detectPalette: DetectPalette;
  sneakMode: HoldMode;
  // Guard lines (barks, radio, chatter) as text in the caption line; bubbles show either way.
  subtitles: boolean;
  // Non-speech sounds that carry information (doors, a coin landing, the alarm) as captions.
  soundCaptions: boolean;
  // Every guard drawn through walls; Easy forces it on whatever this says.
  showAllGuards: boolean;
}

export interface DisplaySettings {
  fullscreen: boolean;
  uiScale: number;
}

export type Difficulty = "easy" | "normal" | "hard";
export const DIFFICULTIES: readonly Difficulty[] = ["easy", "normal", "hard"];

export interface GameSettings {
  difficulty: Difficulty;
}

export interface Settings {
  game: GameSettings;
  assist: AssistSettings;
  audio: AudioSettings;
  access: AccessSettings;
  display: DisplaySettings;
}

export interface LevelProgress {
  cleared: boolean;
  // Index i is star i+1, kept per star because stars are earned across different runs.
  stars: [boolean, boolean, boolean];
  bestTimeS: number | null;
  gadgets: string[];
  // Level badge ids ever earned; absent until the first one.
  badges?: string[];
}

export interface Checkpoint {
  levelId: string;
  checkpointId: string;
  tick: number;
  savedAt: string;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  savedAt: string;
  settings: Settings;
  progress: Record<string, LevelProgress>;
  lastLevel: string | null;
  checkpoint: Checkpoint | null;
  // First-time action prompts already shown (peek, sneak, ...), each once per save.
  tips: string[];
  // The one-time "how do you want to play" card was answered.
  onboarded: boolean;
  // The first-launch cold open into the prologue ran once (UI-1); later launches land on the title.
  introSeen: boolean;
}

export const TEXT_SCALES = [1, 1.15, 1.3] as const;
export const UI_SCALES = [0.85, 1, 1.15, 1.3] as const;

export function defaultSettings(): Settings {
  return {
    game: { difficulty: "normal" },
    assist: defaultAssists(),
    audio: { master: 0.8, music: 0.7, sfx: 0.9, muted: false, headphones: false, approachCue: false },
    access: {
      reducedMotion: false,
      textScale: 1,
      highContrastHud: false,
      // Toggle by default: DESIGN, demo bug-fix pass 2026-12-17.
      crouchMode: "toggle",
      runMode: "hold",
      detectPalette: "default",
      sneakMode: "hold",
      // Guard lines show as bubbles over the guard; the bottom line is the extra subtitle option (owner, 2026-12-17).
      subtitles: false,
      // On by default: a deaf player must get door, coin and alarm cues without hunting for an option (owner, critic round 2 Q3).
      soundCaptions: true,
      showAllGuards: false,
    },
    display: { fullscreen: false, uiScale: 1 },
  };
}

// Stamps come from an injected clock: packages/*/src stay free of wall-clock reads (hygiene scan), so "" means unstamped.
export function defaultSave(now = ""): SaveData {
  return { version: SAVE_VERSION, savedAt: now, settings: defaultSettings(), progress: {}, lastLevel: null, checkpoint: null, tips: [], onboarded: false, introSeen: false };
}

export function emptyProgress(): LevelProgress {
  return { cleared: false, stars: [false, false, false], bestTimeS: null, gadgets: [] };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const pick = <T>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
const nearest = (v: unknown, list: readonly number[], d: number) =>
  typeof v === "number" && Number.isFinite(v) ? list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)) : d;

// Field by field so one bad value costs that value, not the whole save.
export function sanitizeSettings(raw: unknown): Settings {
  const d = defaultSettings();
  const r = isObj(raw) ? raw : {};
  const a = isObj(r.audio) ? r.audio : {};
  const x = isObj(r.access) ? r.access : {};
  const p = isObj(r.display) ? r.display : {};
  const g = isObj(r.game) ? r.game : {};
  const as = isObj(r.assist) ? r.assist : {};
  return {
    game: { difficulty: pick(g.difficulty, DIFFICULTIES, d.game.difficulty) },
    assist: {
      detection: nearest(as.detection, DETECTION_ASSISTS, d.assist.detection),
      gameSpeed: nearest(as.gameSpeed, GAME_SPEEDS, d.assist.gameSpeed),
      keepStars: bool(as.keepStars, d.assist.keepStars),
    },
    audio: {
      master: num(a.master, d.audio.master, 0, 1),
      music: num(a.music, d.audio.music, 0, 1),
      sfx: num(a.sfx, d.audio.sfx, 0, 1),
      muted: bool(a.muted, d.audio.muted),
      headphones: bool(a.headphones, d.audio.headphones),
      approachCue: bool(a.approachCue, d.audio.approachCue),
    },
    access: {
      reducedMotion: bool(x.reducedMotion, d.access.reducedMotion),
      textScale: nearest(x.textScale, TEXT_SCALES, d.access.textScale),
      highContrastHud: bool(x.highContrastHud, d.access.highContrastHud),
      crouchMode: pick(x.crouchMode, ["hold", "toggle"] as const, d.access.crouchMode),
      runMode: pick(x.runMode, ["hold", "toggle"] as const, d.access.runMode),
      detectPalette: pick(x.detectPalette, ["default", "cbSafe"] as const, d.access.detectPalette),
      sneakMode: pick(x.sneakMode, ["hold", "toggle"] as const, d.access.sneakMode),
      subtitles: bool(x.subtitles, d.access.subtitles),
      soundCaptions: bool(x.soundCaptions, d.access.soundCaptions),
      showAllGuards: bool(x.showAllGuards, d.access.showAllGuards),
    },
    display: {
      fullscreen: bool(p.fullscreen, d.display.fullscreen),
      uiScale: nearest(p.uiScale, UI_SCALES, d.display.uiScale),
    },
  };
}

function sanitizeProgress(raw: unknown): LevelProgress {
  const r = isObj(raw) ? raw : {};
  const s = Array.isArray(r.stars) ? r.stars : [];
  const stars: [boolean, boolean, boolean] = [s[0] === true, s[1] === true, s[2] === true];
  const cleared = bool(r.cleared, false) || stars[0];
  const t = r.bestTimeS;
  return {
    cleared,
    stars: [cleared, stars[1], stars[2]],
    bestTimeS: typeof t === "number" && Number.isFinite(t) && t > 0 ? t : null,
    gadgets: Array.isArray(r.gadgets) ? [...new Set(r.gadgets.filter((g): g is string => typeof g === "string"))] : [],
    ...(Array.isArray(r.badges) && r.badges.length > 0 ? { badges: [...new Set(r.badges.filter((g): g is string => typeof g === "string"))] } : {}),
  };
}

function sanitizeCheckpoint(raw: unknown): Checkpoint | null {
  if (!isObj(raw)) return null;
  const levelId = str(raw.levelId);
  const checkpointId = str(raw.checkpointId);
  if (!levelId || !checkpointId) return null;
  return { levelId, checkpointId, tick: num(raw.tick, 0, 0, Number.MAX_SAFE_INTEGER), savedAt: str(raw.savedAt) ?? "" };
}

function sanitizeCurrent(r: Obj): SaveData {
  const progress: Record<string, LevelProgress> = {};
  if (isObj(r.progress)) for (const [id, p] of Object.entries(r.progress)) progress[id] = sanitizeProgress(p);
  return {
    version: SAVE_VERSION,
    savedAt: typeof r.savedAt === "string" ? r.savedAt : "",
    settings: sanitizeSettings(r.settings),
    progress,
    lastLevel: str(r.lastLevel),
    checkpoint: sanitizeCheckpoint(r.checkpoint),
    tips: Array.isArray(r.tips) ? [...new Set(r.tips.filter((t): t is string => typeof t === "string"))] : [],
    // A save that already cleared a level predates the card; asking that player again would only get in the way.
    onboarded: bool(r.onboarded, Object.keys(progress).length > 0),
    introSeen: bool(r.introSeen, Object.keys(progress).length > 0 || r.onboarded === true),
  };
}

// v1 (first draft): flat audio block, `levels` with a star count and best time in ms, no accessibility or checkpoint.
function fromV1(r: Obj): Obj {
  const levels = isObj(r.levels) ? r.levels : {};
  const progress: Obj = {};
  for (const [id, l] of Object.entries(levels)) {
    if (!isObj(l)) continue;
    const n = num(l.stars, 0, 0, 3);
    const ms = l.bestMs;
    progress[id] = {
      cleared: n >= 1,
      // A count cannot say which star was earned; the lowest ones are the safe guess.
      stars: [n >= 1, n >= 2, n >= 3],
      bestTimeS: typeof ms === "number" && ms > 0 ? Math.round(ms / 100) / 10 : null,
      gadgets: Array.isArray(l.gadgets) ? l.gadgets : [],
    };
  }
  return { version: 2, savedAt: r.savedAt, settings: { audio: r.audio }, progress, lastLevel: r.lastLevel ?? null, checkpoint: null };
}

const MIGRATIONS: Record<number, (r: Obj) => Obj> = { 1: fromV1 };

export class SaveError extends Error {}

// Throws SaveError when the data is not a save at all; otherwise returns a valid current save.
export function migrate(raw: unknown): SaveData {
  if (!isObj(raw)) throw new SaveError("save is not an object");
  let r = raw;
  // Unversioned data predates the version field and has the v1 shape.
  let v = typeof r.version === "number" ? r.version : 1;
  if (!Number.isInteger(v) || v < 1) throw new SaveError(`bad save version ${String(r.version)}`);
  if (v > SAVE_VERSION) throw new SaveError(`save version ${v} is newer than this build (${SAVE_VERSION})`);
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) throw new SaveError(`no migration from version ${v}`);
    r = step(r);
    v++;
  }
  return sanitizeCurrent(r);
}

export function exportSave(s: SaveData): string {
  return JSON.stringify(s, null, 2);
}

export function importSave(text: string): SaveData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SaveError("file is not valid JSON");
  }
  return migrate(raw);
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadNotice = "fresh" | "ok" | "migrated" | "restoredBackup" | "reset";

export interface LoadResult {
  save: SaveData;
  notice: LoadNotice;
}

function tryRead(text: string | null): { save: SaveData; migrated: boolean } | null {
  if (text === null) return null;
  try {
    const raw: unknown = JSON.parse(text);
    const save = migrate(raw);
    return { save, migrated: !(isObj(raw) && raw.version === SAVE_VERSION) };
  } catch {
    return null;
  }
}

export function loadSave(store: KeyValueStore): LoadResult {
  const main = store.getItem(SAVE_KEY);
  if (main === null && store.getItem(BACKUP_KEY) === null) return { save: defaultSave(), notice: "fresh" };
  const ok = tryRead(main);
  if (ok) return { save: ok.save, notice: ok.migrated ? "migrated" : "ok" };
  // Keep the unreadable text so a player (or a bug report) can still recover it by hand.
  if (main !== null) store.setItem(CORRUPT_KEY, main);
  const bak = tryRead(store.getItem(BACKUP_KEY));
  if (bak) {
    writeSave(store, bak.save, false);
    return { save: bak.save, notice: "restoredBackup" };
  }
  const fresh = defaultSave();
  writeSave(store, fresh, false);
  return { save: fresh, notice: "reset" };
}

// The previous good save becomes the backup, so a write that dies half way still leaves one readable copy.
export function writeSave(store: KeyValueStore, s: SaveData, rotate = true, now?: () => string): void {
  if (rotate) {
    const prev = store.getItem(SAVE_KEY);
    if (prev !== null && tryRead(prev)) store.setItem(BACKUP_KEY, prev);
  }
  store.setItem(SAVE_KEY, exportSave(now ? { ...s, savedAt: now() } : s));
}

export interface RunResult {
  levelId: string;
  // Stars earned this run, same indexing as LevelProgress.stars.
  stars: [boolean, boolean, boolean];
  timeS: number;
  gadgets?: string[];
  badges?: string[];
}

// Stars and gadgets only accumulate; a worse run never takes anything away.
export function recordRun(s: SaveData, run: RunResult): SaveData {
  const old = s.progress[run.levelId] ?? emptyProgress();
  const cleared = old.cleared || run.stars[0];
  const next: LevelProgress = {
    cleared,
    stars: [old.stars[0] || run.stars[0], old.stars[1] || run.stars[1], old.stars[2] || run.stars[2]],
    bestTimeS: run.stars[0] ? (old.bestTimeS === null ? run.timeS : Math.min(old.bestTimeS, run.timeS)) : old.bestTimeS,
    gadgets: [...new Set([...old.gadgets, ...(run.stars[0] ? (run.gadgets ?? []) : [])])],
  };
  const badges = [...new Set([...(old.badges ?? []), ...(run.stars[0] ? (run.badges ?? []) : [])])];
  if (badges.length > 0) next.badges = badges;
  const checkpoint = s.checkpoint?.levelId === run.levelId ? null : s.checkpoint;
  return { ...s, progress: { ...s.progress, [run.levelId]: next }, lastLevel: run.levelId, checkpoint };
}

export function tipSeen(s: SaveData, id: string): boolean {
  return s.tips.includes(id);
}

export function markTip(s: SaveData, id: string): SaveData {
  return tipSeen(s, id) ? s : { ...s, tips: [...s.tips, id] };
}

export function resetTips(s: SaveData): SaveData {
  return { ...s, tips: [] };
}

export function starCount(p: LevelProgress | undefined): number {
  return p ? p.stars.filter(Boolean).length : 0;
}
