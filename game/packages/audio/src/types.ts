export type Range = number | [number, number];
export type Scalar = string | number | boolean;

// Recipe layers follow packs/audio/SOUNDS.md; the synth reads them loosely, so they stay untyped here.
export type Layer = Record<string, unknown>;

export type Category = "foley" | "sfx" | "stinger" | "ui" | "bark";

export interface SoundDef {
  category: Category;
  // Mix bus override (sting.caught keeps its sub drop off the high-passed stinger bus).
  bus?: string;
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
  // Seconds before the same sound may caption again (guard steps, idle coughs).
  captionCooldown?: number;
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
  // Gameplay hearing source (detection.json hearing.sources) for the ring, when the payload carries no radius.
  hear?: string;
  // No sound: only a ring from payload.soundRadius (a distraction's stimulus).
  ring?: boolean;
  delay?: number;
  // Waits until the last play of this sound has ended (the win fanfare after the exit release).
  after?: string;
  // Captioned even when the player made it: a thrown coin lands where the player cannot see.
  captionOwn?: boolean;
  // Skipped when one of these sounds played within sec (no chime over a pickup's own signature cue).
  unlessRecent?: { sounds: string[]; sec: number };
}

export interface SpatialConfig {
  unitsPerTile: number;
  refTiles: number;
  maxTiles: number;
  rolloff?: "inverse";
  panWidthTiles: number;
  occlusion: {
    lowpassHz: number;
    // dB per wall's worth of damping (wallCost) between the source and the player.
    gainDb: number;
    // The sim's hearing damping of one wall (detection.json hearing.damping.wall).
    wallCost?: number;
    // [damping, lowpass Hz] points, log-interpolated; below the first point there is no filter (an open door).
    lowpassByCost?: [number, number][];
  };
  // Sources below the player on screen lose a little top end, so north and south differ on plain stereo.
  vertical?: { shelfDb: number; shelfHz: number; tiles: number };
}

export interface StingerRules {
  highestOnly: boolean;
  bandHz?: [number, number];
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
  // Below tension `below` the music plays phrases of phraseBars bars with restSec of silence between them.
  calm?: { below: number; phraseBars: Range; restSec: Range; progressions?: number[][] };
}

export type AmbienceEmitter =
  | { kind: "global" }
  | { kind: "zone"; zone?: string; zoneKind?: string; fadeTiles?: number }
  | { kind: "point"; at: { x: number; y: number }; radius: number }
  // One loop per map light whose flicker is listed, at the lamp, gated by its on state.
  | { kind: "light"; flicker: string[]; radius: number }
  // One loop per NPC carrying the tag, following it, gated by it being up.
  | { kind: "tagged"; tag: string; radius: number };

export interface AmbienceDef {
  label?: string;
  emitter: AmbienceEmitter;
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
  // Heartbeat rate and boost as the nearest guard closes from heartbeatTiles to heartbeatNearTiles.
  heartbeatBpm?: [number, number];
  heartbeatNearTiles?: number;
  heartbeatBoostDb?: number;
  // Heel tick and leather layers only guard boots get, so they read on small speakers.
  layers?: Layer[];
  // The ambience dips this much under a guard step within duckTiles.
  duckAmbienceDb?: number;
  duckTiles?: number;
}

export interface IdleConfig {
  // Seconds between idle sounds per NPC, jittered.
  every: [number, number];
  maxTiles: number;
  gain: number;
  byRole: Record<string, string[]>;
}

export interface VoiceProfile {
  semis: number;
  // Formant (vowel) shift multiplier and syllable-rate multiplier.
  formant: number;
  rate: number;
}

export interface CrouchFoley {
  sound: string;
  strideUnits: number;
  gain: number;
}

export interface LevelAudio {
  music?: string;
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
  rooms: Record<string, { echoSend?: number; reverbSec?: number } | unknown> & { echo: { delay: number; feedback: number; lowpassHz: number; highpassHz?: number } };
  events: Record<string, Rule[]>;
  sounds: Record<string, SoundDef>;
  ambience: Record<string, AmbienceDef | string>;
  music: Record<string, MusicDef>;
  musicTrack?: string;
  levels?: Record<string, LevelAudio>;
  idle?: IdleConfig;
  voiceProfiles?: VoiceProfile[];
  crouch?: CrouchFoley;
  // Seconds of the barks' murmur per word of the bubble line, and the cap.
  murmurFit?: { secPerWord: number; maxSec: number };
  // Spot stinger dropped when the catch follows within this many seconds.
  spotCaughtMergeSec?: number;
  caughtMix?: { musicFadeSec: number; ambienceDb: number; drone?: string; droneDelaySec?: number };
  pause?: { lowpassHz: number; gainDb: number };
}

export interface Point {
  x: number;
  y: number;
}

export interface AmbientSource {
  name: string;
  kind: "light" | "npc";
  // Sim units.
  x: number;
  y: number;
  on: boolean;
  flicker?: string;
  tags?: string[];
}

export interface ZoneInfo {
  id: string;
  kind: string;
  // Tiles.
  rects: { x: number; y: number; w: number; h: number }[];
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
  // The sim's hearing damping (soundCost) on the straight line from a to b; wins over occluded.
  soundCost?(a: Point, b: Point): number;
  // Gameplay reach in units of a hearing source id (door.open, subdue, ...).
  hearRadius?(source: string): number | undefined;
  ambientSources?(): Iterable<AmbientSource>;
  zones?(): ZoneInfo[];
  // "guard" / "civilian" while up; undefined when down, carried or gone.
  npcRole?(entity: number): string | undefined;
  // The bubble line a bark will be shown with, so the murmur can last as long as the line.
  lineFor?(entity: number, e: { type: string; payload: unknown }): string | undefined;
  playerGait?(): string | undefined;
  levelId?(): string | undefined;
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
  // HRTF panning (up/down and behind) for headphone players; speakers keep the stereo pan.
  headphones: boolean;
}
