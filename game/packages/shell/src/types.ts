import type { Catalog } from "./catalog.js";
import type { ActionView, BindingsView } from "./glyphs.js";
import type { Checkpoint, KeyValueStore, RunResult, SaveData, Settings } from "./save.js";
import type { CaughtInput, DebriefInput, DebriefView, DocumentView, StoryLevel } from "./story.js";

export type ScreenId = "title" | "levels" | "settings" | "credits" | "pause" | "briefing" | "document" | "debrief" | "caught";
// Screens that sit over a running level; the rest are menus.
export type OverlayId = "pause" | "briefing" | "document" | "debrief" | "caught";

export interface BriefingInput {
  levelId: string;
  story: StoryLevel;
  // The level map JSON (game/maps/<id>.json) for the still with the exits counted.
  map?: unknown;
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
  documentClosed: { id: string };
  settings: Settings;
  open: { screen: ScreenId };
  close: Record<string, never>;
}

export interface ShellHandle {
  show(screen: Exclude<ScreenId, OverlayId>): void;
  pause(levelId: string): void;
  // Pre-mission screen over the paused, dimmed level. Any key emits "begin" and closes it.
  brief(b: BriefingInput): void;
  // Reading overlay for a picked-up document; resolves when closed, after the "Intel added" toast is queued.
  readDocument(doc: DocumentView): Promise<void>;
  // The win card: stars, objectives and the receipt. Records the run in the save unless record is false.
  debrief(run: DebriefInput): DebriefView;
  caught(c: CaughtInput): void;
  toast(text: string, kind?: "ok" | "warn" | "info", title?: string): void;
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
  version: string;
  credits: CreditLine[];
  pauseLevel: string | null;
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
}
