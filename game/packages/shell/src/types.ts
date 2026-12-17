import type { Catalog } from "./catalog.js";
import type { ActionView, BindingsView } from "./glyphs.js";
import type { Checkpoint, KeyValueStore, RunResult, SaveData, Settings } from "./save.js";

export type ScreenId = "title" | "levels" | "settings" | "credits" | "pause";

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
  start?: ScreenId | null;
}

export interface ShellEvents {
  play: { levelId: string };
  continue: { levelId: string; checkpoint: Checkpoint | null };
  resume: Record<string, never>;
  restart: { levelId: string | null };
  quit: { levelId: string | null };
  settings: Settings;
  open: { screen: ScreenId };
  close: Record<string, never>;
}

export interface ShellHandle {
  show(screen: Exclude<ScreenId, "pause">): void;
  pause(levelId: string): void;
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
  go(screen: ScreenId): void;
  back(): void;
  emit<K extends keyof ShellEvents>(ev: K, e: ShellEvents[K]): void;
  setSettings(fn: (s: Settings) => Settings): void;
  replaceSave(s: SaveData): void;
  confirm(o: { title: string; body: string; ok: string; danger?: boolean }): Promise<boolean>;
  toast(text: string, kind?: "ok" | "warn" | "info"): void;
  rerender(): void;
}
