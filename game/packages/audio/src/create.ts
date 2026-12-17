import type { EventBus, GameEvent } from "@llmstealth/core";
import { AudioDirector, type AudioEvent, type BarkCue, type HeardCue, type Outcome, type SoundCaption } from "./director.js";
import type { AudioListener, Gait, Settings, SoundsData } from "./types.js";
import { WebAudioBackend } from "./webaudio.js";

// A bus is subscribed with on("*"); anything else is an event source the caller feeds (a replay, a test stream).
export type EventSource = Pick<EventBus, "on"> | { subscribe(fn: (e: AudioEvent) => void): () => void };

export interface GameAudio {
  director: AudioDirector;
  // Feed one event by hand (only needed when the source is not a bus).
  handle(e: AudioEvent): void;
  settings(s?: Partial<Settings>): Settings;
  // Start a new run in this engine (restart, retry after caught) without a new AudioContext. keepMusic: a rewind
  // carries the score on; newMap: another level, so the ambience is rebuilt from its map.
  reset(opts?: { keepMusic?: boolean; newMap?: boolean; tension?: number }): void;
  // Listen to another run's bus (a rewind or restart swaps the bus) without a new engine.
  rebind(source: EventSource): void;
  // Pause screen: the mix goes under a lowpass and the director's clock (stage holds, tension) stops.
  pause(on: boolean): void;
  // A flat UI cue (rewind, menu clicks).
  ui(id: string): void;
  // For hosts with no positionOf/npcs (the feel mock): report an NPC's position each frame, in sim units.
  npcMoved(npc: number, x: number, y: number, gait?: Gait): Outcome | undefined;
  dispose(): void;
}

export interface CreateAudioOptions {
  settings?: Partial<Settings>;
  ctx?: AudioContext;
  // Milliseconds between director ticks (music tension, moving loops, ambience position).
  tickMs?: number;
  // Every positional sound as it plays: where, how far it carries, muffled or not (sound-you-can-see rings).
  onCue?: (c: HeardCue) => void;
  // Non-speech sound captions ("[door opens]"), for the sound-captions setting.
  onCaption?: (c: SoundCaption) => void;
  // Barks from reaction events (startle, lost track, radio): text for a bubble over the speaker.
  onBark?: (b: BarkCue) => void;
}

// Browsers keep a new AudioContext suspended until a user gesture; the first key or click starts sound.
function unlockOnGesture(ctx: AudioContext): () => void {
  const unlock = () => {
    if (document.visibilityState === "visible") void ctx.resume();
  };
  const gestures = ["pointerdown", "keydown", "touchstart"] as const;
  for (const g of gestures) addEventListener(g, unlock, { passive: true });
  const onVisibility = () => void (document.hidden ? ctx.suspend() : ctx.resume());
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    for (const g of gestures) removeEventListener(g, unlock);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

// One call wires everything: listens to every bus event, plays sound, never emits or writes anything back.
export function createAudio(source: EventSource, data: SoundsData, listener: AudioListener, opts: CreateAudioOptions = {}): GameAudio {
  const backend = new WebAudioBackend(data, listener, opts.ctx);
  const ctx = backend.ctx;
  let pausedAt: number | undefined;
  let pausedTotal = 0;
  const clock = () => (pausedAt ?? ctx.currentTime) - pausedTotal;
  const director = new AudioDirector(data, backend, listener, clock);
  const applySettings = (s: Partial<Settings>): Settings => {
    if (s.approachCue !== undefined) director.setApproachCue(s.approachCue);
    return backend.setSettings(s);
  };
  if (opts.settings) applySettings(opts.settings);
  director.onCue = opts.onCue;
  director.onCaption = opts.onCaption;
  director.onBark = opts.onBark;

  const onEvent = (e: GameEvent | AudioEvent) => void director.handle({ type: e.type, payload: e.payload });
  const subscribe = (s: EventSource) => ("on" in s ? s.on("*", onEvent) : s.subscribe(onEvent));
  let off = subscribe(source);

  const tickMs = opts.tickMs ?? 50;
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    director.tick(Math.min(0.25, (now - last) / 1000));
    last = now;
  }, tickMs);
  const release = unlockOnGesture(ctx);

  return {
    director,
    handle: (e) => void director.handle(e),
    settings: (s) => (s ? applySettings(s) : backend.getSettings()),
    reset: (o = {}) => {
      if (o.newMap) backend.resetMap();
      director.reset(o);
    },
    rebind(s) {
      off();
      off = subscribe(s);
    },
    pause(on) {
      if (on && pausedAt === undefined) pausedAt = ctx.currentTime;
      if (!on && pausedAt !== undefined) {
        pausedTotal += ctx.currentTime - pausedAt;
        pausedAt = undefined;
      }
      director.setPaused(on);
    },
    ui: (id) => backend.playUi(id),
    npcMoved: (npc, x, y, gait) => director.npcMoved(npc, { x, y }, gait),
    dispose() {
      off();
      clearInterval(timer);
      release();
      backend.dispose();
    },
  };
}

export interface MenuAudio {
  ui(id: string): void;
  // The menu bed (data.levels.menu.music) on or off.
  bed(on: boolean): void;
  settings(s?: Partial<Settings>): Settings;
  dispose(): void;
}

// Title, level select, settings and debrief: UI cues and a quiet bed, with no game listener behind them.
export function createMenuAudio(data: SoundsData, opts: { settings?: Partial<Settings>; ctx?: AudioContext } = {}): MenuAudio {
  const backend = new WebAudioBackend(data, { player: () => undefined }, opts.ctx, { menu: true });
  if (opts.settings) backend.setSettings(opts.settings);
  backend.music("stop");
  const timer = setInterval(() => backend.frame(undefined), 100);
  const release = unlockOnGesture(backend.ctx);
  return {
    ui: (id) => backend.playUi(id),
    bed: (on) => backend.music(on ? "start" : "stop"),
    settings: (s) => (s ? backend.setSettings(s) : backend.getSettings()),
    dispose() {
      clearInterval(timer);
      release();
      backend.dispose();
    },
  };
}
