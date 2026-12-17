export type Range = number | [number, number];
export type Scalar = string | number | boolean;

// Recipe layers follow packs/audio/SOUNDS.md; the synth reads them loosely, so they stay untyped here.
export type Layer = Record<string, unknown>;

export type Category = "foley" | "sfx" | "stinger" | "ui" | "bark";

export interface SoundDef {
  category: Category;
  description?: string;
  // Honest subtitle text for what the sound actually is ("[puzzled murmur]"); barks are murmurs, never words.
  caption?: string;
  seed?: number;
  gain?: Range;
  pitchSemis?: Range;
  cooldown?: number;
  maxVoices?: number;
  priority?: number;
  layers?: Layer[];
  // Continuous loop voices (ambience style); a sound with voices only makes sense as a rule `loop`.
  voices?: Layer[];
  // Retriggered loop: the one-shot layers are replayed every `every` seconds while the loop is on.
  loop?: { every: Range };
  fx?: { echo?: { send: number; delay: number; feedback: number; lowpassHz: number; tailSec?: number } };
}

export type Stage = "curious" | "suspicious" | "alerting" | "spotted" | "caught";

export interface Rule {
  when?: Record<string, Scalar | Scalar[]>;
  // Only when payload.actor (or npc/observer for those events) is, or is not, the player.
  who?: "player" | "other";
  play?: string;
  // Payload field naming the entity to place the sound at, "xy" for payload x,y, "none" for a flat 2D cue.
  at?: string;
  volume?: number;
  cooldown?: number;
  maxVoices?: number;
  priority?: number;
  stage?: Stage;
  footstep?: boolean;
  loop?: string;
  key?: string;
  stop?: string;
  mix?: "hidden.on" | "hidden.off";
  music?: "stop" | "caught" | "won" | "failed";
}

export interface SpatialConfig {
  unitsPerTile: number;
  refTiles: number;
  maxTiles: number;
  rolloff?: "inverse";
  panWidthTiles: number;
  occlusion: { lowpassHz: number; gainDb: number };
}

export interface StingerRules {
  highestOnly: boolean;
  minGapSec: number;
  noRepeatSameStageSec: number;
  duckMusicDb: number;
}

export interface DuckRule {
  on: string;
  when?: Record<string, Scalar | Scalar[]>;
  bus: string;
  db: number;
  sec: number;
}

export interface MusicLayer {
  id: string;
  kind: "pad" | "steps";
  chord?: number[];
  octave?: number;
  gain?: number;
  velocity?: number;
  drum?: boolean;
  pattern?: (number | null | { v?: number; d?: number })[];
  fade: [number, number][];
  voice: Layer[];
}

export interface MusicDef {
  bpm: [number, number];
  root: number;
  scale: number[];
  progression: number[];
  riseRate: number;
  fallRate: number;
  layers: MusicLayer[];
}

export interface AmbienceDef {
  label?: string;
  emitter: { kind: "global" } | { kind: "zone"; zone: string; fadeTiles?: number } | { kind: "point"; at: { x: number; y: number }; radius: number };
  roomGain?: Record<string, number>;
  follows?: string;
  voices: Layer[];
}

export interface SurfaceDef {
  gain?: number;
  pitchSemis?: number;
  echoSend?: number;
  filter?: { type: BiquadFilterType; freq: number };
  layers?: Layer[];
}

export type Gait = "sneak" | "walk" | "run";

export interface GuardSteps {
  pitchSemis: number;
  gain: number;
  // Hearing reach in tiles: a guard step past it is never played.
  maxTiles: number;
  // Units per second at or above which a guard reads as walking / running; below walk it is a cautious creep.
  gaitSpeeds?: { walk: number; run: number };
  // Below this speed the guard is standing still (turning on the spot, idling).
  minSpeed?: number;
  maxVoicesPerGuard?: number;
  priority?: number;
  // A hidden player hears a heartbeat when a guard is this close.
  heartbeatTiles?: number;
}

export interface SoundsData {
  buses: Record<string, number | string>;
  rules: {
    stingers: StingerRules;
    duck: DuckRule[];
    hidden: { lowpassHz: number; buses: string[]; gainDb: number; glideSec: number };
    spatial: SpatialConfig;
    voices?: { max: number; defaultMaxPerSound: number };
  };
  tension: {
    byStage: Record<string, number>;
    holdSec: Record<string, number>;
    caught: number;
    alarm?: Record<string, number>;
  };
  footsteps: {
    surfaceGain: Record<string, number>;
    fallbackSurface: string;
    surfaceByKind?: Record<string, string>;
    surfaces: Record<string, SurfaceDef>;
    strideUnits?: Record<string, number>;
    guards?: GuardSteps;
  };
  rooms: Record<string, { echoSend?: number } | unknown> & { echo: { delay: number; feedback: number; lowpassHz: number; highpassHz?: number } };
  events: Record<string, Rule[]>;
  sounds: Record<string, SoundDef>;
  ambience: Record<string, AmbienceDef | string>;
  music: Record<string, MusicDef>;
  musicTrack?: string;
}

export interface Point {
  x: number;
  y: number;
}

// Everything the sound layer reads about the game, all read-only. Positions are in sim units.
export interface AudioListener {
  player(): Point | undefined;
  playerId?(): number | undefined;
  positionOf?(entity: number): Point | undefined;
  // Zone kind at a point (office, corridor, server, ...): room tone, echo and footstep surface.
  zoneKindAt?(p: Point): string | undefined;
  zoneIdAt?(p: Point): string | undefined;
  // True when a wall or closed door stands between the listener and p.
  occluded?(p: Point): boolean;
  assetOf?(entity: number): string | undefined;
  // Gates `follows` ambience loops by map entity name (a lamp's on state, a civilian present).
  isOn?(name: string): boolean;
  // Entities whose movement makes footsteps (guards, civilians). Without it the director only knows the NPCs
  // that have appeared in an event.
  npcs?(): Iterable<number>;
}

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
}
