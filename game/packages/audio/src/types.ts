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
  // A thought, not speech (shown in a think bubble): a closed-mouth hum, never fitted to the line's words.
  thought?: boolean;
}

export type Stage = "curious" | "suspicious" | "alerting" | "spotted" | "caught";

export interface Rule {
  when?: Record<string, Scalar | Scalar[]>;
  // Only when payload.actor (or npc/observer for those events) is, or is not, the player.
  who?: "player" | "other";
  play?: string;
  // Payload field naming the entity to place the sound at, "xy" for payload x,y, "none" for a flat 2D cue.
  at?: string;
  // A map entity by name (clock steps carry no position): placed there through listener.entityNamed, flat when the
  // map has no such entity.
  atName?: string;
  // Play the sound id held in this payload field (a clock step's `cue`), when that sound exists.
  playField?: string;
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
  // Only when the observer (or npc) was calm before this event: unaware or curious. A stage event reads its `from`.
  ifCalm?: boolean;
  // Only when the player is, or is not, in a hiding spot.
  ifHidden?: boolean;
  // Only when no NPC is still hunting (investigate, search, chase, detain): the relief note.
  ifAllCalm?: boolean;
  // One of these sounds instead of `play`, never the same one twice in a row (check-in variants).
  variants?: string[];
  // A bark held back by the guard's last bark waits up to this long (default rules.barks.maxWaitSec).
  maxWaitSec?: number;
  // Extra cues played with this rule, each with its own gate (a guard's startle under the alerting stinger).
  also?: Rule[];
  // Carry for this cue in tiles, in place of rules.spatial.maxTiles (the time lock heard through the basement).
  maxTiles?: number;
  // A far layer: plays flat (panned toward the named entity) only where the placed sound from that entity reaches
  // the player under farBelow gain, so the clock is heard map-wide without doubling up near its source.
  farFrom?: string;
  farBelow?: number;
  // Caption text in place of the sound's own (a clock caption with its facility time).
  caption?: string;
  // For this many seconds after this rule's caption, other sound captions are held back (the clock wins over doors).
  captionHoldSec?: number;
  // Only when one of these sounds started within sec (Sable's grunt at his own scheduled door).
  ifRecent?: { sounds: string[]; sec: number };
  // Only when the event's npc is, or is not, the living guard nearest the player.
  ifNearestGuard?: boolean;
  // Only from this roll call on (clock steps `roll` counted this run).
  minRoll?: number;
  // A clock warning that locks the score to the facility seconds until the step (payload inTicks).
  musicLock?: boolean;
}

// Facility-clock audio of one level, driven by the facility time (listener.facilityTime), not by sim events: what
// changes no gameplay (the time lock's ticking, the van's cab radio) needs no clock step of its own.
export interface ClockLoop {
  // "HH:MM" or "HH:MM:SS"; the loop plays while from <= facility time < to.
  from: string;
  to: string;
  loop: string;
  key: string;
  atName?: string;
  maxTiles?: number;
  volume?: number;
  // Clock step ids that end the loop for the rest of the run (the vault opened early).
  endOn?: string[];
}

export interface ClockMark extends Rule {
  at: string;
}

// Short one-shots scattered through a level's rooms (pipes knock, paper settles): some are red herrings.
export interface ScatterDef {
  sounds: string[];
  every: [number, number];
  // At a random free spot of a zone of these kinds, or at one of these named entities.
  zoneKinds?: string[];
  atNames?: string[];
  volume?: number;
  maxTiles?: number;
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
  // Share of the stereo pan kept on top of HRTF: HRTF alone narrows left and right on its own.
  hrtfKeepPan?: number;
}

export interface StingerRules {
  highestOnly: boolean;
  bandHz?: [number, number];
  // The gap only holds back a stage at or below the last one played; a higher stage always plays.
  minGapSec: number;
  // Stages never held back by the gap or the no-repeat rule (the "spotted" cue), only deduped within dedupeSec.
  neverGate?: Stage[];
  dedupeSec?: number;
  noRepeatSameStageSec: number;
  duckMusicDb: number;
  // Stages below spotted wait this long, so a ladder climbed in a blink plays only its top step (the higher sting
  // cuts the waiting lower one).
  collapseSec?: number;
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
  // Only on these level ids; without it, on every level.
  levels?: string[];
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
  // A step muffled by walls up to maxCost of damping keeps a low-mid thud layer and dips the ambience harder, so a
  // hidden guard can still be tracked by ear.
  walled?: { maxCost: number; layers: Layer[]; duckAmbienceDb: number };
  // While hidden and the heart beats, the room and the music thin out as the guard closes (dB at the closest).
  heartbeatDuck?: { ambienceDb: number; musicDb: number };
}

export interface IdleConfig {
  // Seconds between idle sounds per NPC, jittered.
  every: [number, number];
  maxTiles: number;
  gain: number;
  byRole: Record<string, string[]>;
  // Story character id -> own idle set, in place of the role's (the van driver smokes, he does not type).
  byCharacter?: Record<string, string[]>;
}

// A character's habit heard while he walks or stands (Teague's coin flip): every [min, max] seconds at the NPC.
export interface HabitDef {
  sound: string;
  every: [number, number];
  maxTiles?: number;
  volume?: number;
}

export interface VoiceProfile {
  semis: number;
  // Formant (vowel) shift multiplier and syllable-rate multiplier.
  formant: number;
  rate: number;
  // Added to every murmur's breath share: a rasp for a smoker or an old voice.
  breath?: number;
}

// A bark's voice under a facility alarm tier: added semitones, multiplied rate, formant and gain.
export interface BarkTier {
  semis: number;
  rate: number;
  formant?: number;
  gain?: number;
}

export interface BarkRules {
  // No two barks from one guard start closer than this.
  perGuardGapSec: number;
  // A bark that would break the gap waits up to this long, else it is dropped (a chase shout right after a startle).
  maxWaitSec: number;
  // A startle needs the guard to have been unaware or curious this recently: the sim always passes through
  // suspicious, so the stage just before the jump is never calm.
  startleWindowSec?: number;
  // Bark rank by event type (reaction over state over chatter): a higher bark cuts a lower one instead of waiting.
  priorityByEvent?: Record<string, number>;
}

// Hold still this long and the room dips while the guards' sounds rise: listening, audio only.
export interface ListenRules {
  stillSec: number;
  // Movement under this many tiles still counts as still.
  moveTiles: number;
  ambienceDb: number;
  musicDb: number;
  // Added to guard steps, idle sounds and barks.
  boostDb: number;
  glideSec: number;
}

// An unseen guard (behind a wall or a closed door) closing in: a soft rising two-note, faster as he nears.
export interface ApproachRules {
  sound: string;
  tiles: number;
  minClosingTilesPerSec: number;
  // Seconds between cues at the far edge and at one tile.
  everySec: [number, number];
}

export interface CrouchFoley {
  sound: string;
  strideUnits: number;
  gain: number;
}

export interface LevelAudio {
  music?: string;
  // Map-wide beds this level does without (a basement has no office air).
  ambienceOff?: string[];
  clock?: { loops?: ClockLoop[]; marks?: ClockMark[] };
  scatter?: ScatterDef[];
}

export interface SoundsData {
  buses: Record<string, number | string>;
  rules: {
    stingers: StingerRules;
    duck: DuckRule[];
    // light: buses only lowpassed (no gain cut) while hidden, e.g. voices stay readable but sound outside.
    hidden: { lowpassHz: number; buses: string[]; gainDb: number; glideSec: number; light?: Record<string, number> };
    spatial: SpatialConfig;
    voices?: { max: number; defaultMaxPerSound: number };
    barks?: BarkRules;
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
  // Named characters (content/story/characters ids) keep their own voice in every level.
  characterVoices?: Record<string, VoiceProfile>;
  barkTiers?: Record<string, BarkTier>;
  habits?: Record<string, HabitDef>;
  // The score in the last seconds before a headline clock step: tempo locked to the facility seconds, then a dead
  // stop of preSilenceSec before the step that holds afterSec past it.
  clockMusic?: { bpm: number; minTension: number; preSilenceSec: number; afterSec: number };
  crouch?: CrouchFoley;
  // Seconds of the barks' murmur per word of the bubble line, and the cap.
  murmurFit?: { secPerWord: number; maxSec: number };
  // Spot stinger dropped when the catch follows within this many seconds.
  spotCaughtMergeSec?: number;
  caughtMix?: { musicFadeSec: number; ambienceDb: number; drone?: string; droneDelaySec?: number };
  pause?: { lowpassHz: number; gainDb: number };
  listen?: ListenRules;
  approach?: ApproachRules;
  // Brick-wall limiter after the master makeup gain (buses.master dB).
  limiter?: { thresholdDb: number; kneeDb: number; ratio: number; attackSec: number; releaseSec: number };
  // Music rises over the room as tension climbs: from `from` to `full` (default 1) the music bus gains up to musicDb
  // and the ambience up to ambienceDb.
  tensionMix?: { from: number; full?: number; musicDb: number; ambienceDb: number };
  // A sound caption only for plays at or above this gain (distance and walls included).
  captions?: { minGain: number };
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
  // Story character id of a map NPC (g-kestle), for its voice profile.
  characterOf?(entity: number): string | undefined;
  assetOf?(entity: number): string | undefined;
  // A map entity by its name (door-vault), for sounds of events that carry no entity.
  entityNamed?(name: string): number | undefined;
  // Facility seconds since midnight on a level with a facility clock.
  facilityTime?(): number | undefined;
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
  // A rising cue when an unseen guard closes in; off by default (it may tell too much).
  approachCue?: boolean;
}
