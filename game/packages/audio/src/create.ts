import type { EventBus, GameEvent } from "@llmstealth/core";
import { AudioDirector, type AudioEvent, type HeardCue, type Outcome } from "./director.js";
import type { AudioListener, Gait, Settings, SoundsData } from "./types.js";
import { WebAudioBackend } from "./webaudio.js";

// A bus is subscribed with on("*"); anything else is an event source the caller feeds (a replay, a test stream).
export type EventSource = Pick<EventBus, "on"> | { subscribe(fn: (e: AudioEvent) => void): () => void };

export interface GameAudio {
  director: AudioDirector;
  // Feed one event by hand (only needed when the source is not a bus).
  handle(e: AudioEvent): void;
  settings(s?: Partial<Settings>): Settings;
  // Start a new run in this engine (restart, retry after caught) without a new AudioContext.
  reset(): void;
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
}

// One call wires everything: listens to every bus event, plays sound, never emits or writes anything back.
export function createAudio(source: EventSource, data: SoundsData, listener: AudioListener, opts: CreateAudioOptions = {}): GameAudio {
  const backend = new WebAudioBackend(data, listener, opts.ctx);
  const ctx = backend.ctx;
  const director = new AudioDirector(data, backend, listener, () => ctx.currentTime);
  if (opts.settings) backend.setSettings(opts.settings);
  director.onCue = opts.onCue;

  const onEvent = (e: GameEvent | AudioEvent) => void director.handle({ type: e.type, payload: e.payload });
  const off = "on" in source ? source.on("*", onEvent) : source.subscribe(onEvent);

  const tickMs = opts.tickMs ?? 50;
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    director.tick(Math.min(0.25, (now - last) / 1000));
    last = now;
  }, tickMs);

  // Browsers keep a new AudioContext suspended until a user gesture; the first key or click starts sound.
  const unlock = () => {
    if (document.visibilityState === "visible") void ctx.resume();
  };
  const gestures = ["pointerdown", "keydown", "touchstart"] as const;
  for (const g of gestures) addEventListener(g, unlock, { passive: true });
  const onVisibility = () => void (document.hidden ? ctx.suspend() : ctx.resume());
  document.addEventListener("visibilitychange", onVisibility);

  return {
    director,
    handle: (e) => void director.handle(e),
    settings: (s) => (s ? backend.setSettings(s) : backend.getSettings()),
    reset: () => director.reset(),
    npcMoved: (npc, x, y, gait) => director.npcMoved(npc, { x, y }, gait),
    dispose() {
      off();
      clearInterval(timer);
      for (const g of gestures) removeEventListener(g, unlock);
      document.removeEventListener("visibilitychange", onVisibility);
      backend.dispose();
    },
  };
}
