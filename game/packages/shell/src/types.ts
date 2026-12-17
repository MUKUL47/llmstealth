import type { Catalog } from "./catalog.js";
import type { ActionView, BindingsView, ControlView } from "./glyphs.js";
import type { Checkpoint, KeyValueStore, RunResult, SaveData, Settings } from "./save.js";
import type { CaughtInput, DebriefInput, DebriefView, DocumentView, StoryLevel } from "./story.js";
import type { MapMarks } from "./mapstill.js";

export type ScreenId = "title" | "setup" | "levels" | "settings" | "credits" | "pause" | "briefing" | "document" | "debrief" | "caught";
// Screens that sit over a running level; the rest are menus.
export type OverlayId = "pause" | "briefing" | "document" | "debrief" | "caught";

export interface BriefingInput {
  levelId: string;
  story: StoryLevel;
  // The level map JSON (game/maps/<id>.json) for the still with the exits counted.
  map?: unknown;
  // Start mark and pins, so the briefing map reads like the pause and Tab maps (U3-11).
  marks?: MapMarks;
  // Said after the exit count, e.g. which exit locks behind you (U3-4).
  exitNote?: string;
}

export interface CreditLine {
  role: string;
  text: string;
}

export interface ShellOptions {
  catalog: Catalog;
  // Pass @llmstealth/input DEFAULT_BINDINGS (or the player's) and ACTIONS; the Controls tab shows them.
  bindings?: BindingsView;
  actions?: ActionView[];
  // @llmstealth/input controlRows(): when given, the Controls tables show these instead of bindings and actions.
  controls?: ControlView[];
  // Defaults to window.localStorage; pass null to keep everything in memory.
  storage?: KeyValueStore | null;
  version?: string;
  // ISO time for save stamps (the host reads the wall clock); without it saves are unstamped.
  now?: () => string;
  credits?: CreditLine[];
  // Screen to open on mount; null mounts hidden.
  start?: Exclude<ScreenId, OverlayId> | null;
  // Map JSON drawn dimmed behind the menus, with one guard cone sweeping; without it a generic plan is drawn.
  backdropMap?: unknown;
}

export interface ShellEvents {
  play: { levelId: string };
  continue: { levelId: string; checkpoint: Checkpoint | null };
  resume: Record<string, never>;
  restart: { levelId: string | null };
  // to: where the shell went after leaving the level.
  quit: { levelId: string | null; to?: "title" | "levels" };
  // The briefing was dismissed: start the clock.
  begin: { levelId: string };
  rewind: { levelId: string };
  // Restart from the run's last checkpoint (caught card); free, and on every difficulty.
  checkpoint: { levelId: string };
  documentClosed: { id: string };
  settings: Settings;
  open: { screen: ScreenId };
  // Menu sound cues for the host's sound engine; the shell itself plays nothing.
  sound: { id: "ui.move" | "ui.confirm" | "ui.back" | "ui.stamp" | "ui.tally" };
  close: Record<string, never>;
}

// Live state of the run for the pause card: where the player is, what is left to do and where.
export interface PauseInfo {
  story?: StoryLevel;
  map?: unknown;
  objectives: { text: string; done: boolean; optional: boolean; current: boolean }[];
  marks?: MapMarks;
  // Every first-time tip, the ones seen so far first; html is built by the page from its own escaped strings.
  tips?: { id: string; html: string; seen: boolean }[];
  // A clock level's whole-night schedule (UI4-1, scheduleRailHtml), built by the page from escaped strings.
  schedule?: string;
}

export interface ShellHandle {
  show(screen: Exclude<ScreenId, OverlayId>): void;
  pause(levelId: string, info?: PauseInfo): void;
  // Pre-mission screen over the paused, dimmed level. Any key emits "begin" and closes it.
  brief(b: BriefingInput): void;
  // Reading overlay for a picked-up document; resolves when closed, after the "Intel added" toast is queued.
  readDocument(doc: DocumentView): Promise<void>;
  // The win card: stars, objectives and the receipt. Records the run in the save unless record is false.
  debrief(run: DebriefInput): DebriefView;
  caught(c: CaughtInput): void;
  toast(text: string, kind?: "ok" | "warn" | "info", title?: string): void;
  // A minor pickup (keycard, chip): a side card that closes itself and never pauses; kept for the pause card's Intel tab.
  sideCard(doc: DocumentView, ms?: number): void;
  // A Lantern radio line: always logged for the pause card; drawn as a toast only when `shown` and no screen is up.
  radio(text: string, shown: boolean): void;
  // Drops side cards and radio toasts still on screen or queued, when the run ends.
  clearRunCards(): void;
  resetTips(): void;
  markIntroSeen(): void;
  // First-time prompts: each id shows once per save.
  tipSeen(id: string): boolean;
  markTip(id: string): void;
  hide(): void;
  readonly isOpen: boolean;
  readonly screen: ScreenId | null;
  on<K extends keyof ShellEvents>(ev: K, fn: (e: ShellEvents[K]) => void): () => void;
  readonly save: SaveData;
  readonly settings: Settings;
  recordRun(run: RunResult): void;
  setCheckpoint(cp: Checkpoint | null): void;
  setCatalog(c: Catalog): void;
  destroy(): void;
}

// What screens get from the shell: state, navigation and a few actions.
export interface Ctx {
  catalog: Catalog;
  save: SaveData;
  bindings: BindingsView | null;
  actions: ActionView[];
  controls: ControlView[] | null;
  // Minor pickups seen this run (side cards), for the pause card.
  intel: DocumentView[];
  radioLog: string[];
  version: string;
  credits: CreditLine[];
  pauseLevel: string | null;
  pauseInfo: PauseInfo | null;
  // Data for the story screens (briefing, document, debrief, caught).
  payload: unknown;
  go(screen: ScreenId): void;
  back(): void;
  emit<K extends keyof ShellEvents>(ev: K, e: ShellEvents[K]): void;
  setSettings(fn: (s: Settings) => Settings): void;
  replaceSave(s: SaveData): void;
  confirm(o: { title: string; body: string; ok: string; danger?: boolean }): Promise<boolean>;
  toast(text: string, kind?: "ok" | "warn" | "info"): void;
  rerender(): void;
  // Saves that the one-time setup card was answered.
  setOnboarded(): void;
  resetTips(): void;
}
