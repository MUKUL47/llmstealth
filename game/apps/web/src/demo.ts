import { startDemo, DEMO_VERB_TICKS, REWIND_CHARGES_NORMAL, RunRewind, type Demo, type DemoData } from "@llmstealth/headless/demo";
import { mergeLevel, wireLevel, type LevelDef, type LevelSources } from "@llmstealth/headless/level";
import { chatterClock, mapExits, mountShell, storyCatalog, storyChatter, storyDocument, storyLevel, storyRadio, guardState, type Catalog, type CaughtCause, type Difficulty, type MapPin, type PauseInfo, type Settings, type StoryLevel } from "@llmstealth/shell";
import { leadBook, ledgerColumn, lanternCards, overheardCaption, rewindLabel, type Lead } from "@llmstealth/shell";
import { evaluateBadges, parShown, type BadgeDef } from "@llmstealth/missions";
import { clockStrip, clockStripHtml } from "@llmstealth/shell";
import { ClockLights, DepartedVehicles, clockCountdowns } from "./clock-fx.js";
import { PromptLatch, alarmFull, alarmStrip, assistDetection, coldOpen, isAssisted, peekMatchesCard, textBudget, tipAllowed, type AlarmStripView } from "@llmstealth/shell";
import { attachEventChecks } from "@llmstealth/plugins";
import { ACTIONS, BrowserInput, CLIENT_BINDINGS, DEFAULT_BINDINGS, controlRows, glyphId, moveIntent, steerIntent, type MovePayload } from "@llmstealth/input";
import { ActorAction, CANCEL_COMMAND, DEFAULT_ACTIONS_CONFIG, FORCE_ACTION, INTERACT_ACTION, PEEK_ACTION, Stance, centreOf, degToVec, doorUse, inReach, peekSide, peekTarget } from "@llmstealth/actions";
import { AMBUSH_VERB, REFLEX_VERB, Body, Carrying, combatOptions, mergeCombatConfig, takedownTicks, type CombatOption } from "@llmstealth/combat";
import { Health, Interactable, Inventory, Pickup, Role, Solid, Transform, lookupOf } from "@llmstealth/gameplay-base";
import { Alarm, Hidden, clockRunOf, clockStateOf, clockUpcoming, facilitySeconds } from "@llmstealth/world-rules";
import { Projectile } from "@llmstealth/distractions";
import { FixedStepper, LightFieldCache, PlayerView, applyPlayerView, degOf, detectView, entityView, isCharacter, peekViewOf, stickDeg, turnToward, viewInfoOf, type ViewInfo } from "@llmstealth/client";
import { CameraRig, Canvas2DRenderer, cameraTransform, interactClass, keepInSafe, withPalette, worldToScreen, zoomForViewport, type Canvas2DOverlay, type EntityView, type MissionView, type ThrowView } from "@llmstealth/render-canvas2d";
import type { EntityId, EventBus, GameEvent } from "@llmstealth/core";
import type { DetectionConfig } from "@llmstealth/senses";
import pluginsJson from "../../../config/plugins.json?raw";
import harbourJson from "../../../maps/harbour-4.json?raw";
import harbourBJson from "../../../maps/harbour-4b.json?raw";
import c1l1Map from "../../../maps/c1-l1.json?raw";
import c1l2Map from "../../../maps/c1-l2.json?raw";
import c1l1Design from "../../../tools/maps/c1-l1.design.json?raw";
import c1l2Design from "../../../tools/maps/c1-l2.design.json?raw";
import harbourBDesign from "../../../tools/maps/harbour-4b.design.json?raw";
import shapesMap from "../../../maps/shapes-demo.json?raw";
import storyManifestJson from "../../../../content/story/manifest.json?raw";
import heroScenesJson from "../../../../packs/art/feel/hero.json?raw";
import detectionJson from "../../../../content/design/detection.json?raw";
import distractionsJson from "../../../../content/design/distractions.json?raw";
import scoringJson from "../../../../content/design/scoring.json?raw";
import missionJson from "../../../../content/story/missions/harbour-4.json?raw";
import stringsJson from "../../../../content/story/strings/en.json?raw";
import docsJson from "../../../../content/story/documents.json?raw";
import storyConfigJson from "../../../../content/story/config.json?raw";
import { debriefRemark, memoryRemarkCache, rulesRemarkBackend, type RemarkCache, type RemarkRules } from "@llmstealth/director";
import verbsJson from "../../../../packs/ui/data/verbs.json?raw";
import lanternTipsJson from "../../../../packs/ui/data/lantern-tips.json?raw";
import { loadArtPack } from "./art.js";
// The HUD's CSS colours (--c-hud-*) come from the art pack.
import "../../../../packs/art/tokens.css";
import { createAudio, createMenuAudio, type AmbientSource, type GameAudio, type MenuAudio, type Settings as AudioSettings, type SoundCaption, type SoundsData } from "@llmstealth/audio";
import { soundCost } from "@llmstealth/senses";
import { occupancyOf, solidEdges } from "@llmstealth/gameplay-base";
import type { ComponentType } from "@llmstealth/core";
import soundsJson from "../../../../content/audio/sounds.json?raw";
import { runScript, zoneAt, type PlayStep } from "@llmstealth/headless/play";

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const q = new URLSearchParams(location.search);
const strings = JSON.parse(stringsJson) as Record<string, unknown>;

const baseArt = loadArtPack();
// Swapped for the detection palette the settings pick (withPalette); the renderer is remounted with it.
let art = baseArt;
const detection = JSON.parse(detectionJson) as DetectionConfig;
const baseData: Omit<DemoData, "mission"> = {
  pluginsJson,
  detection,
  distractions: JSON.parse(distractionsJson),
  scoring: JSON.parse(scoringJson),
};

// ---------- levels ----------
const storyLevels = import.meta.glob("../../../../content/story/levels/*.json", { eager: true, import: "default" }) as Record<string, unknown>;
const storyLevelFile = (id: string) => storyLevels[`../../../../content/story/levels/${id}.json`];
// Levels with a map; the catalog shows every other written level as not built yet.
const LEVEL_SOURCES: Record<string, () => LevelSources> = {
  // The prologue plays the harbour-4b map (critic round 2 Q1); the id stays harbour-4 so progress and story keys hold.
  // Its sidecar carries the level wiring (Kestle props the side door).
  "harbour-4": () => ({ id: "harbour-4", map: JSON.parse(harbourBJson), mission: JSON.parse(missionJson), design: JSON.parse(harbourBDesign) }),
  "c1-l1": () => ({ id: "c1-l1", map: JSON.parse(c1l1Map), story: storyLevelFile("c1-l1"), design: JSON.parse(c1l1Design) }),
  "c1-l2": () => ({ id: "c1-l2", map: JSON.parse(c1l2Map), story: storyLevelFile("c1-l2"), design: JSON.parse(c1l2Design) }),
  "shapes-demo": () => ({ id: "shapes-demo", map: JSON.parse(shapesMap), mission: SHAPES_MISSION }),
  // The pre-round-2 prologue map, kept as an extra with the same mission and story.
  "harbour-4-classic": () => ({ id: "harbour-4-classic", map: JSON.parse(harbourJson), mission: JSON.parse(missionJson) }),
  // Old ?level=harbour-4b links.
  "harbour-4b": () => ({ id: "harbour-4", map: JSON.parse(harbourBJson), mission: JSON.parse(missionJson), design: JSON.parse(harbourBDesign) }),
};

// c1-l3 Records Vault is still being built: its map and sidecar are globbed, so the page builds before they land.
const c1l3Raw = import.meta.glob(["../../../maps/c1-l3.json", "../../../tools/maps/c1-l3.design.json"], { eager: true, query: "?raw", import: "default" }) as Record<string, string>;
const c1l3Map = c1l3Raw["../../../maps/c1-l3.json"];
const c1l3Design = c1l3Raw["../../../tools/maps/c1-l3.design.json"];
if (c1l3Map && c1l3Design && storyLevelFile("c1-l3")) LEVEL_SOURCES["c1-l3"] = () => ({ id: "c1-l3", map: JSON.parse(c1l3Map), story: storyLevelFile("c1-l3"), design: JSON.parse(c1l3Design) });

// The level the demo may jump to straight after the prologue (it opens with Open Plan); the story path stays in order.
const DEMO_JUMP = "c1-l2";
// The angled-walls test room has no story; a walk to the rotunda and out gives it an end.
const SHAPES_MISSION = {
  schemaVersion: 1,
  id: "shapes-demo",
  title: "Shape test",
  location: "Test room: angled and round walls",
  objectives: [
    { id: "see-rotunda", type: "reach", text: "Walk into the round rotunda", params: { zone: "rotunda" } },
    { id: "leave", type: "escape", text: "Leave by the stairs", params: {}, requires: ["see-rotunda"] },
  ],
  stars: [{ star: 1, kind: "finish", text: "Walk the rotunda and leave" }],
};
function buildCatalog(): Catalog {
  const manifest = JSON.parse(storyManifestJson) as { levels: Array<{ id: string }> };
  const levels: Record<string, unknown> = {};
  for (const l of manifest.levels) if (storyLevelFile(l.id)) levels[l.id] = storyLevelFile(l.id);
  const cat = storyCatalog({ manifest, levels, missions: { "harbour-4": JSON.parse(missionJson) }, strings: JSON.parse(stringsJson), playable: (id) => id in LEVEL_SOURCES });
  // Campaign order (owner, critic round 3 Q3): prologue, Open Plan (the trace breather), Dead Hours (the test). The
  // prologue also opens Dead Hours, so the demo can still jump to it.
  for (const ch of cat.chapters) {
    const h4 = ch.levels.find((l) => l.id === "harbour-4");
    if (h4) h4.unlocksLevels = ["c1-l1", DEMO_JUMP, "shapes-demo"];
  }
  // "Next contract" follows this path, so the story never steps back to a lower ref (critic round 2 W1).
  cat.path = ["harbour-4", "c1-l1", DEMO_JUMP];
  const shapes ={ id: "shapes-demo", chapterId: "x", title: SHAPES_MISSION.title, location: SHAPES_MISSION.location, ref: "", goals: [], unlocksLevels: [], unlocksGadgets: [], playable: true };
  const h4 = storyOf("harbour-4");
  const h4c = { id: "harbour-4-classic", chapterId: "x", title: "Prologue (classic layout)", location: h4?.location ?? "", ref: h4?.ref ?? "", goals: [], unlocksLevels: [], unlocksGadgets: [], playable: true };
  type Row = Catalog["chapters"][number]["levels"][number];
  cat.chapters.push({ id: "x", title: "Extras", task: "Test rooms and proposals, not part of the story.", extra: true, levels: [h4c as unknown as Row, shapes as unknown as Row] });
  return cat;
}

// ---------- story (briefing, documents, debrief, caught card, named chatter) ----------
const docs = JSON.parse(docsJson) as unknown;
const characters = Object.values(import.meta.glob("../../../../content/story/characters/*.json", { eager: true, import: "default" }));
const pools = Object.values(import.meta.glob("../../../../content/story/chatter/*.json", { eager: true, import: "default" }));
const STORY: Record<string, StoryLevel> = {};
// Levels that play another level's story (same mission ids, briefing, documents and cast).
const STORY_OF: Record<string, string> = { "harbour-4-classic": "harbour-4", "harbour-4b": "harbour-4" };
const storyId = (id: string) => STORY_OF[id] ?? id;
function storyOf(levelId: string): StoryLevel | undefined {
  const id = storyId(levelId);
  if (STORY[id]) return STORY[id];
  try {
    const st = id === "harbour-4" ? storyLevel({ mission: JSON.parse(missionJson), strings }) : id === "shapes-demo" ? storyLevel({ mission: SHAPES_MISSION, strings }) : storyLevel({ level: storyLevelFile(id), strings });
    return (STORY[id] = st);
  } catch {
    return undefined;
  }
}
const chat = storyChatter({ levels: ["harbour-4", "c1-l1", "c1-l2"].map(storyOf).filter((x): x is StoryLevel => !!x), characters, pools, levelPools: { "c1-l2": ["ch1-night-guards"] } });
// Notes whose words live in the map design sidecar (tools/maps/<id>.design.json notes).
const designNotes: Record<string, Record<string, string> | undefined> = {
  "c1-l1": (JSON.parse(c1l1Design) as { notes?: Record<string, string> }).notes,
  "c1-l2": (JSON.parse(c1l2Design) as { notes?: Record<string, string> }).notes,
  ...(c1l3Design ? { "c1-l3": (JSON.parse(c1l3Design) as { notes?: Record<string, string> }).notes } : {}),
};

let level: LevelDef;
// The story shape: title and numbered star texts; the parsed MissionDef keeps only what scoring needs.
// Dot paths into strings/en.json; {company} and {agency} tokens stay as written until the story names them per run.
const text = (key: string): string => {
  const v = key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), strings);
  return typeof v === "string" ? v : key;
};
const verbRows = (JSON.parse(verbsJson) as { verbs: Array<{ id: string; label: string; hold: boolean }> }).verbs;
const VERB_LABEL: Record<string, string> = Object.fromEntries(verbRows.map((v) => [v.id, v.label]));
// One verb for picking up a body and moving it (critic round 2 U22); exits say what they do (U19).
Object.assign(VERB_LABEL, { ambush_subdue: "Strike from cover", ambush_kill: "Kill from cover", reflex_subdue: "Strike now (costs the ghost star)", reflex_kill: "Kill now (costs the ghost star)", force: "Force open", jam: "Jam", drop: "Put down", hide_body: "Hide body", pick_up: "Take", use: "Use", drag: "Carry", leave: "Leave" });
const label = (verb: string) => VERB_LABEL[verb] ?? verb.charAt(0).toUpperCase() + verb.slice(1).replace(/_/g, " ");
// Verbs whose key must stay down until they finish (release cancels): the take-downs.
const HOLD = new Set(["subdue", "kill", "force", "peek"]);
const combatCfg = mergeCombatConfig();
const dev = import.meta.env.DEV;

// ---------- session ----------
// Undefined until the player picks a level in the shell.
let demo: Demo | undefined;
// False while the shell shows a menu other than pause (title, level select): nothing steps or draws.
let active = false;
let infos = new Map<EntityId, ViewInfo>();
let spawned = new Set<EntityId>();
// Clock-driven light beats and vans that drove off (c1-l3), for the renderer.
const clockLights = new ClockLights();
const departed = new DepartedVehicles();
let seen = 0;
let checksSeen = 0;
let checks: ReturnType<typeof attachEventChecks> | undefined;
let caughtAt = -1;
let caughtTick = -1;
let caughtPos: { x: number; y: number } | undefined;
// The player's latest door peek, drawn until its ticks run out.
let lastPeek: { door: EntityId; side: "north" | "south" | "east" | "west"; ticks: number; tick: number } | undefined;
let ended: "caught" | "won" | undefined;
// Present on easy and normal only: hard has no rewind (owner, critic round 1 call 3).
let rewinder: RunRewind<Demo> | undefined;
let difficulty: Difficulty = "normal";
// The run holds still until then after a rewind, so the player can read where they are.
let rewindHoldUntil = 0;
const prevPos = new Map<EntityId, { x: number; y: number; rot: number }>();
let lightField = new LightFieldCache();

function boot(levelId: string): void {
  teardown();
  const src = LEVEL_SOURCES[levelId];
  if (!src) throw new Error(`level ${levelId} has no map`);
  const m = mergeLevel(src());
  if (!m.ok) return fail(m.errors);
  difficulty = shell.settings.game.difficulty;
  pv.showAll = showAllWanted();
  // A fresh seed per start, so guard routines vary run to run (critic round 1 F14); ?seed=<n> pins one for repro.
  const seed = q.has("seed") ? Number(q.get("seed")) : 1 + Math.floor(Math.random() * 0x7fffffff);
  runSeed = seed;
  // Detection speed assist (UI-16) is fixed per start; at 100 % it is the unchanged config, so unassisted runs replay
  // exactly as before.
  const assist = shell.settings.assist;
  const det = assistDetection(detection, difficulty, assist.detection);
  assistUsed = isAssisted(assist);
  // Each call is a fresh, identical start: the rewinder replays its command log onto these.
  const start = (): Demo => {
    const r = startDemo({ ...baseData, detection: det, mission: m.level.mission, parTimeSeconds: m.level.parTimeSeconds, difficulty }, m.level.map, seed);
    if (!r.ok) return fail(r.errors);
    const wired = wireLevel(r.demo.session, m.level);
    if (wired.length > 0) return fail(wired);
    return r.demo;
  };
  // Easy rewinds without limit, normal has 3 charges per run (GI-14), hard none.
  rewinder = difficulty === "hard" ? undefined : new RunRewind(start, { charges: difficulty === "easy" ? Infinity : REWIND_CHARGES_NORMAL });
  level = m.level;
  leads = leadBook(docs, storyId(level.id));
  renderLeads();
  demo = rewinder ? rewinder.current : start();
  // With the map, a guard in the player's own room is always shown (same-room rule).
  pv.map = demo!.session.map;
  active = true;
  document.body.classList.add("in-level");
  const s = demo!.session;
  infos = new Map();
  spawned = new Set();
  for (const e of s.world.query(Transform)) {
    const asset = s.assetOf(e);
    if (asset === undefined) continue;
    spawned.add(e);
    infos.set(e, viewInfoOf(s.registry.get(asset), (id) => art.icons.has(id)));
  }
  seen = 0;
  clockLights.reset();
  departed.reset();
  crouchOn = false;
  sneakOn = false;
  displayNames.clear();
  lockedHit = false;
  lastZone = undefined;
  stackDx = stackOffsets(s);
  exitIds = undefined;
  keysUntil = performance.now() + KEYS_OPEN_MS;
  keysPinned = false;
  attachRun();
  // Its key is lights and doors only, so a new map needs a new cache.
  lightField = new LightFieldCache();
  // The sim holds while the shell is open, so the briefing keeps the level paused until "begin".
  story = storyOf(levelId);
  radio = story ? storyRadio(story) : undefined;
  stillSince = 0;
  if (failLevel !== levelId) (fails = []), (failLevel = levelId);
  if (story) shell.brief({ levelId, story, map: m.level.map, marks: briefMarks(), ...(exitNoteNow() ? { exitNote: exitNoteNow()! } : {}) });
}

// Story data of the level now loaded; undefined for a test room the story reader cannot read.
let story: StoryLevel | undefined;

// Per-run page state for the run now in `demo`: on boot, and again when a rewind swaps in the replayed run.
function attachRun(): void {
  const s = demo!.session;
  checksSeen = 0;
  caughtAt = -1;
  caughtTick = -1;
  caughtPos = undefined;
  lastPeek = undefined;
  ended = undefined;
  prevPos.clear();
  lastMove = undefined;
  runOn = false;
  holding = undefined;
  doorHold = undefined;
  faceDeg = undefined;
  nearMiss = { peak: 0, spotted: false };
  latch.reset();
  lkp = undefined;
  suspects.clear();
  lastSpotTick.clear();
  alarmTrack = undefined;
  replay = [];
  replayFrom = 0;
  movedAt = 0;
  pv.reset();
  caughtWhy = { sightAt: new Map(), spotBy: new Set(), heardBy: new Set(), camera: -1, alarm: -1, body: -1 };
  witness = null;
  npcState.clear();
  npcStage.clear();
  if (!rewinding) everSeen.clear();
  chatClock.reset();
  talk = undefined;
  clearBubbles();
  // Dev only: wrong payloads, unknown events and undeclared emitters go to the console; production skips the checks.
  checks?.detach();
  checks = dev ? attachEventChecks(s.sched.bus, demo!.plugins, "dev") : undefined;
  // One sound engine for the page: a restart or rewind moves it onto the new run's bus (the old bus is dropped, so
  // no cue plays twice) and resets it, instead of a new AudioContext and a second of silence.
  pendingLines.clear();
  menuAudio?.bed(false);
  if (!sound) sound = startSound(s.sched.bus);
  else {
    sound.rebind(s.sched.bus);
    sound.reset(rewinding ? { keepMusic: true, tension: replayTension() } : { newMap: true });
  }
  renderObjectives();
}

function rewind(): void {
  if (!rewinder?.canRewind || ended !== "caught" || caughtTick < 0) return;
  const to = rewinder.targetFor(caughtTick);
  ($("rewind").firstElementChild as HTMLElement).textContent = to <= 0 ? "\u25C0\u25C0 Back to the start" : `\u25C0\u25C0 Back ${Math.max(1, Math.round((caughtTick - to) / 20))} s`;
  demo = rewinder.rewindFromCaught(caughtTick);
  // The replay's events were already shown once; only new ones from here on drive the HUD.
  seen = demo.session.events.length;
  rewinding = true;
  attachRun();
  rewinding = false;
  sound?.ui("ui.rewind");
  crouchOn = crouchToggle && !!world().get(player(), Stance)?.crouched;
  for (const id of ["caught", "caption", "toast", "prompt"]) $(id).style.display = "none";
  captionUntil = 0;
  rewindHoldUntil = performance.now() + 1000;
  document.body.classList.toggle("motion", !reducedMotion);
  document.body.classList.add("rewinding");
  $("rewind").style.display = "flex";
}

// Set once any assist was on during the run, for the receipt's stamp.
let assistUsed = false;

// Everything a run owns goes, so a restart is the same as a fresh load: the world, scheduler, bus and plugins are
// only reachable through `demo`, and the sound engine holds the AudioContext, loops, timer and page listeners.
function teardown(): void {
  rewinder = undefined;
  endRewindBeat();
  clearBubbles();
  // The sound engine stays for the next run (attachRun resets it); only leaving the level drops it.
  checks?.detach();
  checks = undefined;
  demo = undefined;
  ended = undefined;
  caughtAt = -1;
  prevPos.clear();
  infos = new Map();
  spawned = new Set();
  captionUntil = 0;
  for (const id of ["caught", "won", "caption", "toast", "prompt", "alarm", "pin-arrow", "tip", "room", "carry", "spot-ring", "replay-tag", "clock-strip"]) $(id).style.display = "none";
  clockShown = "";
  carryShown = false;
  tipUntil = 0;
  spottedAt = 0;
  pinsNow = [];
  alarmShown = "";
}

function fail(errors: string[]): never {
  $("fatal").textContent = errors.join("\n");
  throw new Error(errors.join("\n"));
}

// Back to a menu: the run is dropped, the HUD hidden.
function leaveLevel(): void {
  active = false;
  shell.clearRunCards();
  document.body.classList.remove("tab-view");
  teardown();
  sound?.dispose();
  sound = undefined;
  document.body.classList.remove("in-level");
}

// ---------- sound ----------
let sound: GameAudio | undefined;
let audioSettings: Partial<AudioSettings> = {};
const UNITS = 256;
const unitsOf = (e: EntityId | undefined) => {
  const t = e === undefined ? undefined : world().get(e, Transform);
  return t ? { x: t.x * UNITS, y: t.y * UNITS } : undefined;
};
const floorOf = () => world().get(player(), Transform)?.floor ?? 0;
const zoneRowAt = (p: { x: number; y: number }) => {
  const id = zoneAt(demo!.session.map, floorOf(), p.x / UNITS, p.y / UNITS);
  return demo!.session.map.floors.find((f) => f.id === floorOf())?.zones?.find((z) => z.id === id);
};
const soundsData = JSON.parse(soundsJson) as SoundsData;
// Open doors are inactive edge solids, which the occupancy grid drops; the sim's hearing still damps them a little.
let openDoorCache: { tick: number; set: Set<string> } | undefined;
function openDoorEdges(): Set<string> {
  const w = world();
  if (openDoorCache?.tick === w.tick) return openDoorCache.set;
  const set = new Set<string>();
  for (const e of w.query(Solid, Transform)) {
    const sd = w.get(e, Solid)!;
    if (sd.active || sd.shape !== "edge") continue;
    const t = w.get(e, Transform)!;
    for (const [axis, x, y] of solidEdges(t, sd)) set.add(`${t.floor}:${axis}:${x}:${y}`);
  }
  openDoorCache = { tick: w.tick, set };
  return set;
}
const traitsOf = new Map<string, string[]>();
for (const c of characters as { id?: unknown; traits?: unknown }[]) if (typeof c.id === "string" && Array.isArray(c.traits)) traitsOf.set(c.id, c.traits.filter((t): t is string => typeof t === "string"));
// Lamps that buzz or die and NPCs with a sound trait (headphones): the ambience is placed from these, per map.
function ambientSources(): AmbientSource[] {
  if (!demo) return [];
  const w = world();
  const s = demo.session;
  const out: AmbientSource[] = [];
  const lightT = w.componentType("light") as ComponentType<{ on: boolean; flicker: string }> | undefined;
  if (lightT) {
    for (const e of w.query(lightT, Transform)) {
      const l = w.get(e, lightT)!;
      const t = w.get(e, Transform)!;
      if (t.floor !== floorOf() || !l.flicker || l.flicker === "steady") continue;
      out.push({ name: s.nameOf(e) ?? `e${e}`, kind: "light", x: t.x * UNITS, y: t.y * UNITS, on: l.on, flicker: l.flicker });
    }
  }
  for (const e of w.query(Role)) {
    if (e === player()) continue;
    const n = s.nameOf(e);
    const id = n ? chat.characterOf(storyId(level.id), n) : null;
    const tags = id ? traitsOf.get(id) : undefined;
    const t = w.get(e, Transform);
    if (!tags?.length || !t) continue;
    const up = w.get(e, Health)?.state === "alive" && !w.get(e, Body);
    out.push({ name: n!, kind: "npc", x: t.x * UNITS, y: t.y * UNITS, on: up && t.floor === floorOf(), tags });
  }
  return out;
}
// The bark line chosen for the sound engine (so the murmur lasts as long as it), shown by captionFor right after.
const pendingLines = new Map<EntityId, string>();
let rewinding = false;
// Music mood of a rewound run: the last state each guard was replayed into.
function replayTension(): number {
  const last = new Map<unknown, string>();
  for (const e of demo!.session.events) if (e.type === "state") last.set((e.payload as { npc?: unknown }).npc, String((e.payload as { to?: unknown }).to));
  const MOOD: Record<string, number> = { chase: 0.9, detain: 0.9, search: 0.42, investigate: 0.42, curious: 0.2 };
  return Math.max(0, ...[...last.values()].map((st) => MOOD[st] ?? 0));
}
// The engine's timer can fire between a teardown and the next boot, so every callback tolerates no run.
function startSound(bus: EventBus): GameAudio {
  const H = detection.hearing!;
  return createAudio(
    bus,
    soundsData,
    {
      player: () => (demo ? unitsOf(player()) : undefined),
      playerId: () => (demo ? player() : undefined),
      positionOf: (e) => (demo ? unitsOf(e) : undefined),
      zoneKindAt: (p) => (demo ? zoneRowAt(p)?.kind : undefined),
      zoneIdAt: (p) => (demo ? zoneRowAt(p)?.id : undefined),
      assetOf: (e) => demo?.session.assetOf(e),
      entityNamed: (n) => demo?.session.byName(n),
      npcs: () => (demo ? world().query(Role).filter((e) => e !== player()) : []),
      // Walls muffle by the sim's own hearing rule, so what sounds behind a wall is what a guard would hear through it.
      soundCost: (a, b) => (demo ? soundCost(H, occupancyOf(world()), openDoorEdges(), floorOf(), Math.round(a.x), Math.round(a.y), Math.round(b.x), Math.round(b.y), 4096) : 0),
      hearRadius: (src) => H.sources[src]?.radius,
      ambientSources,
      zones: () => (demo ? ((demo.session.map.floors.find((f) => f.id === floorOf())?.zones ?? []) as unknown as { id: string; kind: string; rects: { x: number; y: number; w: number; h: number }[] }[]) : []),
      npcRole: (e) => (demo && world().get(e, Health)?.state === "alive" && !world().get(e, Body) ? world().get(e, Role)?.kind : undefined),
      lineFor: (npc, e) => {
        if (!demo || e.type !== "state") return undefined;
        const to = String((e.payload as { to?: unknown }).to);
        const line = chatLine(npc as EntityId, to);
        if (line) pendingLines.set(npc as EntityId, line);
        return line;
      },
      playerGait: () => (demo && world().get(player(), Stance)?.crouched ? "crouch" : undefined),
      levelId: () => (demo ? level.id : undefined),
      characterOf: (e) => {
        const n = demo?.session.nameOf(e as EntityId);
        return (n && chat.characterOf(storyId(level.id), n)) || undefined;
      },
    },
    {
      settings: audioSettings,
      onCue: (c) => void (c.hearTiles > 0 && renderer.pushSoundRing({ ...c, reachTiles: c.hearTiles })),
      onCaption: soundCaption,
      // Reaction barks (startle, lost track, radio) have no story line: the bubble names the murmur heard.
      onBark: (b) => {
        if (!demo) return;
        const line = `${speakerOf(b.entity as EntityId)}: ${b.text}`;
        bubble(b.entity as EntityId, line, "say");
        caption(line, posOfEntity(b.entity));
      },
    },
  );
}
// Title, level select and settings: UI cues and the night bed, before any level has an engine.
let menuAudio: MenuAudio | undefined;
try {
  menuAudio = createMenuAudio(soundsData, { settings: audioSettings });
} catch {
  menuAudio = undefined;
}
let muted = false;

// ---------- input ----------
const input = new BrowserInput(window as never, navigator as never, () => DEFAULT_BINDINGS, $("stage") as never);
let prevDown = new Set<string>();
let lastMove: MovePayload | undefined;
let holding: { key: string; action: string; target?: EntityId } | undefined;
// The harness freeze; the player's pause is the shell's pause screen.
let paused = false;
// Set when the shell closes: keys still down from the menu (Esc, Enter) must not count as fresh presses in game.
let swallowHeld = false;
// Last heading sent with a face command; the sim turns only through those, so replays turn the same way.
let faceDeg: number | undefined;
// Degrees per 20 Hz tick: about a half turn in 0.4 s, quick enough to aim, slow enough to read as turning.
const TURN_STEP = 24;
const mouse = { x: NaN, y: NaN };
// F11: a cursor left alone for a second stops steering the facing, so walking turns the player again.
const MOUSE_STILL_TICKS = 20;
let mouseStill = 0;
$("stage").addEventListener("mousemove", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouseStill = 0;
});
// Tab holds the where-to-go overview (the browser would move focus); F1 shows or hides the full controls list.
// The start shows only the four basics this long; every other verb is taught by its tip (owner, critic round 3 Q1).
const KEYS_OPEN_MS = 20_000;
let keysUntil = 0;
let keysPinned = false;
window.addEventListener("keydown", (e) => {
  if (!active || shell.isOpen) return;
  if (e.code === "Tab") {
    e.preventDefault();
    tabKey = true;
  } else if (e.code === "F1") {
    e.preventDefault();
    keysPinned = !keysPinned;
  }
});
window.addEventListener("keydown", (e) => {
  if (e.code === PHOTO_KEY && active && !shell.isOpen && !ended) {
    e.preventDefault();
    togglePhoto();
  } else if (photo && PHOTO_PAN[e.code]) {
    e.preventDefault();
    photoKeys.add(e.code);
  }
});
window.addEventListener("keyup", (e) => photoKeys.delete(e.code));
window.addEventListener(
  "wheel",
  (e) => {
    if (!photo) return;
    e.preventDefault();
    photo.zoom = Math.max(0.4, Math.min(2.5, photo.zoom * Math.exp(-e.deltaY * 0.0015)));
  },
  { passive: false },
);
window.addEventListener("keyup", (e) => e.code === "Tab" && (tabKey = false));
window.addEventListener("blur", () => (tabKey = false));
// Holding the use key this long on a closed door peeks instead of opening (critic round 1 call 7).
const PEEK_HOLD_TICKS = 8;
let doorHold: { key: string; choice: Choice; ticks: number; target: EntityId } | undefined;
// The right button steers, so it must not open the browser menu over the game.
$("stage").addEventListener("contextmenu", (e) => e.preventDefault());
// Steer mode: hold Space or the right mouse button to walk toward the cursor (never Ctrl or Tab: Ctrl+W closes the
// tab and Tab moves focus). Within STEER_STOP tiles of the cursor it stops, so it never jitters on the spot.
const STEER_KEYS = ["Space"];
const STEER_MOUSE = 2;
const STEER_STOP = 0.5;
// A touchpad pinch arrives as ctrl+wheel and zooms the page, which crops the canvas and every HUD panel.
window.addEventListener("wheel", (e) => e.ctrlKey && e.preventDefault(), { passive: false });

// Keyboard codes and pad buttons (as "Pad<index>", W3C standard mapping) per demo control; the first of each is shown.
// Built from the input package's bindings, the same ones the Settings table and the keys strip read (critic round 2 U4).
const padIds = (ids: readonly number[] | undefined) => (ids ?? []).map((i) => `Pad${i}`);
const fromAction = (a: keyof typeof DEFAULT_BINDINGS.keys, extra: string[] = []) => [...(DEFAULT_BINDINGS.keys[a] ?? []), ...extra, ...padIds(DEFAULT_BINDINGS.pad[a])];
const fromClient = (c: keyof typeof CLIENT_BINDINGS) => [...CLIENT_BINDINGS[c].keys, ...padIds(CLIENT_BINDINGS[c].pad)];
const CONTROLS = {
  primary: fromAction("interact"),
  secondary: fromAction("takedown"),
  cancel: fromClient("cancel"),
  throw: fromAction("gadget", ["KeyG"]),
  pause: fromAction("pause"),
  mute: fromClient("mute"),
  restart: fromClient("restart"),
  rewind: fromClient("rewind"),
  overview: fromClient("overview"),
};
type Control = keyof typeof CONTROLS;
const CONTROL_ROWS = controlRows();
const RIGHT_STICK = { x: 2, y: 3, deadzone: 0.35 };
// Crouch and run are hold or toggle per the shell's settings. Toggle mode reads those inputs as presses, so the move
// intent is taken from bindings without them.
const padKeys = (ids: readonly number[] | undefined) => (ids ?? []).map((i) => `Pad${i}`);
const CROUCH_KEYS = [...(DEFAULT_BINDINGS.keys.crouch ?? []), ...padKeys(DEFAULT_BINDINGS.pad.crouch)];
const RUN_KEYS = [...(DEFAULT_BINDINGS.keys.run ?? []), ...padKeys(DEFAULT_BINDINGS.pad.run)];
const SNEAK_KEYS = [...(DEFAULT_BINDINGS.keys.sneak ?? []), ...padKeys(DEFAULT_BINDINGS.pad.sneak)];
let crouchToggle = false;
let runToggle = false;
let sneakToggle = false;
let crouchOn = false;
let runOn = false;
let sneakOn = false;
function moveBindings() {
  const keys = { ...DEFAULT_BINDINGS.keys };
  const pad = { ...DEFAULT_BINDINGS.pad };
  if (crouchToggle) (keys.crouch = []), (pad.crouch = []);
  if (runToggle) (keys.run = []), (pad.run = []);
  if (sneakToggle) (keys.sneak = []), (pad.sneak = []);
  return { ...DEFAULT_BINDINGS, keys, pad };
}
let bindingsNow = moveBindings();

const KEY_WORD: Record<string, string> = {
  Escape: "Esc", Enter: "Enter", Backspace: "Backspace", Space: "Space", Tab: "Tab", ShiftLeft: "Shift", ShiftRight: "R Shift", AltLeft: "Alt",
  "mouse.right": "Right mouse", "mouse.left": "Left click", "mouse.move": "Mouse",
};
const keyWord = (code: string) => KEY_WORD[code] ?? code.replace(/^Key|^Digit/, "");
// Shapes and positions only, never a console brand's letters (bindings.ts glyph ids).
const PAD_FACE: Record<string, [number, number]> = { "pad.face.top": [11, 4], "pad.face.right": [18, 11], "pad.face.bottom": [11, 18], "pad.face.left": [4, 11] };
const PAD_WORD: Record<string, string> = {
  "pad.stick.left.half": "L stick half tilt",
  "pad.stick.right.half": "R stick half tilt",
  "pad.trigger.left": "L trigger",
  "pad.bumper.left": "L bumper",
  "pad.bumper.right": "R bumper",
  "pad.trigger.right": "R trigger",
  "pad.menu.left": "View",
  "pad.menu.right": "Menu",
  "pad.stick.left": "L stick",
  "pad.stick.right": "R stick",
  "pad.stick.left.press": "L stick click",
};
function padGlyph(id: string): string {
  if (PAD_FACE[id]) {
    let svg = '<svg viewBox="0 0 22 22" style="width:1.2em;height:1.2em" aria-hidden="true">';
    for (const [k, [x, y]] of Object.entries(PAD_FACE)) {
      svg += k === id ? `<circle cx="${x}" cy="${y}" r="4.4" fill="currentColor"/>` : `<circle cx="${x}" cy="${y}" r="2.6" fill="none" stroke="currentColor" stroke-width="1.4"/>`;
    }
    return `<span class="k pad">${svg}</span>`;
  }
  return `<span class="k">${esc(PAD_WORD[id] ?? id)}</span>`;
}
const usingPad = () => input.lastDevice === "pad" && input.padStatus().state === "connected";
function glyph(c: Control): string {
  if (usingPad()) {
    const b = CONTROLS[c].find((k) => k.startsWith("Pad"));
    if (b) return padGlyph(glyphId("pad", Number(b.slice(3))));
  }
  const k = CONTROLS[c].find((x) => !x.startsWith("Pad"))!;
  return `<span class="k">${esc(keyWord(k))}</span>`;
}
let hintMode = "";
const BASICS = new Set(["move", "crouch", "interact", "overview"]);
function renderHints(): void {
  const mode = usingPad() ? "pad" : "keys";
  const killUp = !!demo && active && latch.shown?.secondary?.verb === "kill";
  const basics = !keysPinned && performance.now() < keysUntil && keysAllowed;
  const open = keysPinned;
  const key = `${mode}|${crouchToggle}|${runToggle}|${sneakToggle}|${killUp}|${open}|${basics}`;
  if (key === hintMode) return;
  hintMode = key;
  const b = (s: string) => `<b>${s}</b>`;
  const toggled: Record<string, boolean> = { crouch: crouchToggle, run: runToggle, sneak: sneakToggle };
  // The strip shows the same rows and words as the Settings table (input controlRows); a row with no glyph on this device is left out.
  const cell = (r: (typeof CONTROL_ROWS)[number]) => {
    if (mode === "pad") return r.pad.length ? r.pad.map(padGlyph).join("/") : "";
    if (r.id === "move") return b("WASD");
    return r.keys.length ? b(r.keys.map(keyWord).join(" / ")) : "";
  };
  const rows = CONTROL_ROWS.filter((r) => open || BASICS.has(r.id))
    .filter((r) => r.id !== "kill" || killUp)
    .filter((r) => !(mode === "pad" && r.id === "help"))
    .map((r) => [cell(r), `${r.label.toLowerCase()}${toggled[r.id] ? " (toggle)" : ""}`] as const)
    .filter(([g]) => g !== "")
    .map(([g, l]) => `${g} ${l}`);
  // No permanent strip: four basics at the start, the full list on F1, nothing otherwise (UI-11).
  $("keys").classList.toggle("short", !open);
  $("keys").style.display = open || basics ? "block" : "none";
  $("keys").innerHTML = rows.join(" &middot; ");
  const go = mode === "pad" ? glyph("restart") : "<b>Enter</b>";
  for (const id of ["again-caught", "again-won"]) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = go;
  }
  $("rewind-key").innerHTML = mode === "pad" ? glyph("rewind") : "<b>Backspace</b>";
}

// What led to the catch, for the caught card: who saw the player and when, and what drew the guards.
let caughtWhy = { sightAt: new Map<EntityId, number>(), spotBy: new Set<EntityId>(), heardBy: new Set<EntityId>(), camera: -1, alarm: -1, body: -1 };
let caughtBy: EntityId | undefined;
let lastBand: "lit" | "dim" | "dark" | undefined;

function caughtCause(by: EntityId | undefined, tick: number): CaughtCause {
  const recent = (t: number) => t >= 0 && tick - t < 600;
  if (recent(caughtWhy.camera)) return "camera";
  if (recent(caughtWhy.body)) return "body";
  if (recent(caughtWhy.alarm)) return "alarm";
  if (by !== undefined && caughtWhy.spotBy.has(by)) return "seen";
  if (by !== undefined && caughtWhy.heardBy.has(by)) return "heard";
  return "touch";
}

function showCaught(): void {
  const by = caughtBy;
  const name = by !== undefined ? demo!.session.nameOf(by) : undefined;
  const sight = by !== undefined ? caughtWhy.sightAt.get(by) : undefined;
  const room = caughtPos ? zoneRowAt({ x: caughtPos.x * UNITS, y: caughtPos.y * UNITS }) : undefined;
  shell.caught({
    levelId: level.id,
    catcher: name ? chat.nameOf(storyId(level.id), name) : null,
    cause: caughtCause(by, caughtTick),
    room: room?.name ?? room?.id ?? null,
    light: lastBand ?? null,
    seconds: sight !== undefined ? (caughtTick - sight) / 20 : null,
    canRewind: !!rewinder?.canRewind,
    ...(rewinder?.canRewind ? { rewindLabel: rewindLabel(caughtTick, rewinder.targetFor(caughtTick), rewinder.left - 1) } : {}),
    chaseSeconds: by !== undefined && lastSpotTick.has(by) ? (caughtTick - lastSpotTick.get(by)!) / 20 : null,
    quote: by !== undefined ? (chatLine(by, "alert") ?? null) : null,
  });
  noteFail();
}

interface Choice {
  verb: string;
  // Command type and payload that run it.
  type: string;
  payload?: unknown;
  enabled: boolean;
  why?: string;
  // Verb shown when it differs from the one sent (an exit's "use" reads "Leave").
  shown?: string;
}
interface Prompt {
  target: EntityId;
  name: string;
  primary?: Choice;
  secondary?: Choice;
}

const world = () => demo!.session.world;
const player = () => demo!.session.player;

function nameOf(e: EntityId): string {
  const s = demo!.session;
  const a = s.assetOf(e);
  return (a && s.registry.get(a)?.label) || s.nameOf(e) || "";
}

// Prompt names (critic round 2 U20): a character's story name, an item's document label, an exit's own name.
const displayNames = new Map<EntityId, string>();
function displayName(e: EntityId): string {
  const hit = displayNames.get(e);
  if (hit !== undefined) return hit;
  const s = demo!.session;
  const w = world();
  const id = s.nameOf(e);
  let out = "";
  if (isExit(e)) out = exitName(e);
  else if (w.has(e, Role) && id) out = chat.nameOf(storyId(level.id), id) ?? "";
  else {
    const item = w.get(e, Pickup)?.item;
    const doc = story ? [item, id].filter((x): x is string => !!x).map((x) => storyDocument({ docs, story: story!, ...(storyId(level.id) === "harbour-4" ? { mission: JSON.parse(missionJson) } : {}), strings, id: x })).find((d) => !!d) : undefined;
    // Document labels read "Item · stub book"; the prompt wants the thing, capitalised.
    const l = doc?.label.split(" · ").pop() ?? "";
    out = l && doc?.label !== "Found on site" ? l.charAt(0).toUpperCase() + l.slice(1) : "";
  }
  out ||= nameOf(e);
  displayNames.set(e, out);
  return out;
}

const isExit = (e: EntityId) => !!lookupOf(world())?.tagsOf(e).includes("exit");
// One name per exit everywhere (prompt, pins, Tab map): its stairwell's name, else the room it opens from (U19).
function exitName(e: EntityId): string {
  const named = story?.exitNames[demo!.session.nameOf(e) ?? ""];
  if (named) return named;
  const t = world().get(e, Transform);
  const room = t ? zoneRowAt({ x: (t.x + 0.5) * UNITS, y: (t.y + 0.5) * UNITS }) : undefined;
  const lift = (demo!.session.assetOf(e) ?? "").startsWith("lift.");
  if (lift) return room?.name ? `${room.name} lift` : "Lift";
  if (room?.kind === "stairwell" && room.name) return room.name;
  return room?.name ? `${room.name} stairs` : "Stairs";
}

// A door offers open or close by its state, a hiding spot "step out" while inside; otherwise the target's verbs.
function interactChoices(target: EntityId): Choice[] {
  const w = world();
  const it = w.get(target, Interactable);
  if (!it) return [];
  // What E does at a door comes from the actions package, so tap, hold and peek never disagree (critic round 2 G7).
  const du = doorUse(w, player(), target, DEFAULT_ACTIONS_CONFIG);
  if (du) {
    const use = (verb: string, send: string): Choice => ({ verb, type: INTERACT_ACTION, payload: { verb: send, target }, enabled: true });
    const first: Choice =
      du.primary === "close" ? use("close", "close")
      : du.primary === "open" ? use("open", "open")
      // "open" on a locked door unlocks it first when the key is in the bag (world rules), so one key does both.
      : du.primary === "unlock" ? use("unlock", "open")
      : du.primary === "force" ? { verb: "force", type: FORCE_ACTION, payload: { target }, enabled: true }
      : { ...use("open", "open"), enabled: false, why: "Needs a card" };
    return du.peek === "secondary" ? [first, { verb: "peek", type: PEEK_ACTION, enabled: true }] : [first];
  }
  if (w.has(player(), Hidden)) return [{ verb: "exit_hide", type: INTERACT_ACTION, payload: { verb: it.actions[0], target }, enabled: true }];
  const skip = new Set(["peek", "lock", "unlock", "search", "hack"]);
  return it.actions.filter((v) => !skip.has(v)).map((v) => ({ verb: v, type: INTERACT_ACTION, payload: { verb: v, target }, enabled: true }));
}

function combatChoice(o: CombatOption): Choice {
  if (o.verb === "hide" || o.verb === "drop") return { verb: o.verb === "hide" ? "hide_body" : "drop", type: "drop", payload: {}, enabled: true };
  return { verb: o.verb, type: o.verb, payload: { target: o.target }, enabled: true, ...(o.reflex ? { shown: `reflex_${o.verb}` } : o.ambush ? { shown: `ambush_${o.verb}` } : {}) };
}

// F31: walking past a guard and a note flipped the use key between them every frame. A valid take-down locks the
// prompt to the guard; otherwise the prompt keeps its target this long after another candidate wins, unless that
// target leaves reach. The latch picks once per frame and both the card and the use key read `latch.shown`, so E
// always acts on the card on screen (critic round 3 U3-10).
const PROMPT_HOLD_MS = 250;
const latch = new PromptLatch<Prompt>(PROMPT_HOLD_MS);

function currentPrompt(): Prompt | undefined {
  const fresh = freshPrompt();
  const w = world();
  return latch.pick(fresh, fresh?.primary?.verb === "subdue", performance.now(), (t) => (w.has(t, Role) ? heldTakedown(t) : interactPrompt(t)));
}

// A guard that just stopped being a valid take-down (turned, or the player drifted out of the back arc) but is still
// within reach: the prompt stays on them, greyed with the reason, instead of jumping to a note behind them.
function heldTakedown(guard: EntityId): Prompt | undefined {
  const w = world();
  const g = w.isAlive(guard) ? w.get(guard, Transform) : undefined;
  const pt = w.get(player(), Transform);
  if (!g || !pt || g.floor !== pt.floor || w.get(guard, Health)?.state !== "alive" || w.has(player(), Carrying)) return undefined;
  if (Math.hypot(g.x - pt.x, g.y - pt.y) * UNITS > combatCfg.takedown.reach) return undefined;
  return { target: guard, name: displayName(guard), primary: { verb: "subdue", type: "subdue", payload: { target: guard }, enabled: false, why: "Get behind them" } };
}

function interactPrompt(t: EntityId): Prompt | undefined {
  const w = world();
  const it = w.isAlive(t) ? w.get(t, Interactable) : undefined;
  if (!it || !it.enabled || !inReach(w, player(), t, it)) return undefined;
  const exit = isExit(t);
  const choices = interactChoices(t).map((c) => (exit && c.verb === "use" ? { ...c, shown: "leave" } : c));
  if (choices.length === 0) return undefined;
  return { target: t, name: doorName(t) ?? (displayName(t) || "Item"), primary: choices[0], ...(choices[1] ? { secondary: choices[1] } : {}) };
}

// "DOOR · to Hall" (U3-19): the room on the far side from the player.
function doorName(t: EntityId): string | undefined {
  const w = world();
  if (!doorUse(w, player(), t, DEFAULT_ACTIONS_CONFIG)) return undefined;
  const c = centreOf(w, t);
  if (!c) return undefined;
  const side = peekSide(w, player(), t);
  const d = 0.75 * UNITS;
  const far = side === "north" ? { x: c.x, y: c.y + d } : side === "south" ? { x: c.x, y: c.y - d } : side === "west" ? { x: c.x + d, y: c.y } : { x: c.x - d, y: c.y };
  const room = zoneRowAt(far);
  const base = displayName(t) || "Door";
  return room?.name ? `${base} · to ${room.name}` : base;
}

function freshPrompt(): Prompt | undefined {
  const w = world();
  const p = player();
  if (!w.isAlive(p)) return undefined;
  const opts = combatOptions(w, p, combatCfg);
  if (opts.length > 0) {
    const first = opts[0]!;
    const sub = opts.find((o) => o.verb === "kill" && o.target === first.target);
    // The carried body keeps its name ("BRANNOCK · Put down"), so the card does not change who it is mid-action (U3-19).
    const carried = w.get(p, Carrying)?.body;
    return { target: first.target, name: carried !== undefined && first.verb !== "hide" ? displayName(carried) : displayName(first.target), primary: combatChoice(first), ...(sub && first.verb === "subdue" ? { secondary: combatChoice(sub) } : {}) };
  }
  const t = w.get(p, ActorAction)?.promptTarget ?? 0;
  return t === 0 ? undefined : interactPrompt(t);
}

// Guards the player cannot see still carry their torch: the renderer shows it only as light under a closed door.
function hiddenTorches(w: ReturnType<typeof world>, floor: number): { x: number; y: number; rot: number; floor: number }[] {
  const out: { x: number; y: number; rot: number; floor: number }[] = [];
  for (const e of w.query(Role, Transform)) {
    if (visibleNow.has(e) || e === player()) continue;
    const k = w.get(e, Role)!.kind;
    if ((k !== "guard" && k !== "captain") || w.get(e, Health)?.state !== "alive" || w.get(e, Body)) continue;
    const t = w.get(e, Transform)!;
    if ((t.floor ?? floor) === floor) out.push({ x: t.x, y: t.y, rot: t.rot, floor });
  }
  return out;
}

// The takedown beat (art critic round 3 A3-6): grab, struggle growing with the hold, then the drop.
function takedownHold(w: ReturnType<typeof world>): { hold?: { target: EntityId; u: number } } {
  const a = w.get(player(), ActorAction);
  if (!a || (a.current !== "subdue" && a.current !== "kill") || !a.target) return {};
  return { hold: { target: a.target, u: Math.min(1, (a.elapsed + 1) / Math.max(1, ticksOf(a.current, a.verb))) } };
}

function ticksOf(action: string, verb: string): number {
  if (action === INTERACT_ACTION) return DEMO_VERB_TICKS[verb] ?? DEFAULT_ACTIONS_CONFIG.interact.ticks[verb] ?? DEFAULT_ACTIONS_CONFIG.interact.defaultTicks;
  if (action === "subdue" || action === "kill") return takedownTicks(action, verb === AMBUSH_VERB || verb === REFLEX_VERB, combatCfg);
  if (action === FORCE_ACTION) return DEFAULT_ACTIONS_CONFIG.force.ticks;
  if (action === "drag") return combatCfg.drag.pickupTicks;
  if (action === "drop") return verb === "hide" ? combatCfg.drag.hideTicks : combatCfg.drag.dropTicks;
  if (action === "throw") return 6;
  return 1;
}

function screenToWorld(sx: number, sy: number): { x: number; y: number } | undefined {
  const cam = rig.camera;
  if (!cam) return undefined;
  const vp = renderer.viewport();
  const t = cameraTransform(cam, vp);
  return { x: (sx * vp.dpr - t.ox) / t.scale, y: (sy * vp.dpr - t.oy) / t.scale };
}

const THROWABLES = new Set(["coin", "can"]);
function throwCoin(): void {
  const w = world();
  const pt = w.get(player(), Transform);
  if (!pt) return;
  // Aimed at the mouse on keyboard; on a pad, or before the mouse moved, three tiles ahead of the player's facing.
  let aim = !usingPad() && Number.isFinite(mouse.x) ? screenToWorld(mouse.x, mouse.y) : undefined;
  if (!aim) {
    const slot = w.get(player(), ActorAction);
    const fx = slot?.fx ?? 1;
    const fy = slot?.fy ?? 0;
    const n = Math.hypot(fx, fy) || 1;
    aim = { x: pt.x + (3 * fx) / n, y: pt.y + (3 * fy) / n };
  }
  const inv = w.get(player(), Inventory);
  if (!inv?.items.some((i) => THROWABLES.has(i))) return toast("Nothing to throw. A coin or can you threw can be picked up again where it landed.");
  demo!.session.command("throw", { x: Math.round(aim.x * 256), y: Math.round(aim.y * 256) });
}

// A closed door whose peek is a hold of the use key; when the use key unlocks or forces, the peek is on the second key.
function canPeek(p: Prompt): boolean {
  return doorUse(world(), player(), p.target, DEFAULT_ACTIONS_CONFIG)?.peek === "hold";
}

function run(c: Choice | undefined, key: string): void {
  if (!c) return;
  if (!c.enabled) {
    if (c.why === "Needs a card" && !lockedHit) {
      lockedHit = true;
      renderObjectives();
    }
    return toast(c.why === "Needs a card" ? "Locked. It needs a keycard." : (c.why ?? "Not now"));
  }
  demo!.session.command(c.type, c.payload);
  if (HOLD.has(c.verb)) holding = { key, action: c.type };
}

// Where the player wants to face this tick, before the turn rate: the right stick on a pad, the cursor on keyboard
// and mouse, else the walking direction; undefined keeps the current heading (standing still).
function wantedFacing(f: ReturnType<typeof input.frame>, mv: MovePayload): number | undefined {
  padStick = undefined;
  if (usingPad() && f.pad) {
    const ax = f.pad.axes[RIGHT_STICK.x] ?? 0;
    const ay = f.pad.axes[RIGHT_STICK.y] ?? 0;
    if (Math.hypot(ax, ay) > RIGHT_STICK.deadzone) padStick = { x: ax, y: ay };
    const r = stickDeg(f.pad.axes, RIGHT_STICK.x, RIGHT_STICK.y, RIGHT_STICK.deadzone);
    if (r !== undefined) return r;
  } else if (Number.isFinite(mouse.x) && mouseStill < MOUSE_STILL_TICKS) {
    const pt = world().get(player(), Transform);
    const m = screenToWorld(mouse.x, mouse.y);
    if (pt && m) {
      // The cursor right on the player gives a jittery angle; keep the heading instead.
      return Math.hypot(m.x - pt.x, m.y - pt.y) > 0.3 ? degOf(m.x - pt.x, m.y - pt.y) : undefined;
    }
  }
  return degOf(mv.ix, mv.iy);
}

// WASD wins when both are used. The direction goes through the face table (whole degrees), the same integer path the
// facing takes, and gives the intent a full stick tilt that way would.
function steer(f: ReturnType<typeof input.frame>, mv: MovePayload): MovePayload {
  if (!STEER_KEYS.some((k) => f.keys.includes(k)) && !f.mouse.includes(STEER_MOUSE)) return mv;
  if (!Number.isFinite(mouse.x)) return mv;
  const pt = world().get(player(), Transform);
  const m = screenToWorld(mouse.x, mouse.y);
  if (!pt || !m || Math.hypot(m.x - pt.x, m.y - pt.y) < STEER_STOP) return mv;
  const deg = degOf(m.x - pt.x, m.y - pt.y);
  if (deg === undefined) return mv;
  const v = degToVec(deg);
  return steerIntent(v.fx, v.fy, mv.gait);
}

function updateFacing(f: ReturnType<typeof input.frame>, mv: MovePayload): void {
  const want = wantedFacing(f, mv);
  if (want === undefined) return;
  const cur = faceDeg ?? world().get(player(), Transform)?.rot ?? 0;
  const next = turnToward(((Math.round(cur) % 360) + 360) % 360, want, TURN_STEP);
  if (next !== faceDeg) {
    demo!.session.command("face", { deg: next });
    faceDeg = next;
  }
}

function readInput(): void {
  const f = input.frame();
  const down = new Set(f.keys);
  f.pad?.pressed.forEach((d, i) => d && down.add(`Pad${i}`));
  const before = prevDown;
  prevDown = down;
  const pressedKey = (c: Control) => CONTROLS[c].find((k) => down.has(k) && !before.has(k));
  const pressed = (c: Control) => pressedKey(c) !== undefined;
  // View on a pad holds the where-to-go map like Tab does.
  padOverview = CONTROLS.overview.some((k) => k.startsWith("Pad") && down.has(k));
  tabHeld = tabKey || padOverview;
  // No game input while a menu is open; the shell takes the keys.
  if (shell.isOpen || !active) return;
  if (swallowHeld) {
    swallowHeld = false;
    return;
  }
  if (pressed("pause") && !ended) {
    stopMoving();
    shell.pause(level.id, pauseInfo());
    return;
  }
  if (pressed("mute")) {
    muted = !muted;
    audioSettings = { ...audioSettings, muted };
    sound?.settings({ muted });
    toast(muted ? "Sound off" : "Sound on");
  }
  if (ended) {
    if (ended === "caught" && pressed("rewind")) rewind();
    else if (pressed("restart")) boot(level.id);
    else if (down.has("KeyL") && !before.has("KeyL")) toLevels();
    return;
  }
  if (paused || performance.now() < rewindHoldUntil) return;
  let mv = moveIntent(f, bindingsNow);
  if (mv.ix === 0 && mv.iy === 0) mv = steer(f, mv);
  const fresh = (keys: string[]) => keys.some((k) => down.has(k) && !before.has(k));
  if (runToggle && fresh(RUN_KEYS)) {
    runOn = !runOn;
    if (runOn) crouchOn = false;
  }
  if (crouchToggle && fresh(CROUCH_KEYS)) {
    crouchOn = !crouchOn;
    if (crouchOn) (runOn = false), (sneakOn = false);
  }
  if (sneakToggle && fresh(SNEAK_KEYS)) {
    sneakOn = !sneakOn;
    if (sneakOn) (runOn = false), (crouchOn = false);
  }
  if (sneakOn && mv.gait === "walk") mv = { ...mv, gait: "sneak" };
  // Starting to run stands up, as crouched you cannot run.
  if (mv.gait === "run") crouchOn = false;
  if (runOn && mv.gait === "walk") mv = { ...mv, gait: "run" };
  if (crouchOn) mv = { ...mv, gait: "crouch" };
  // A toggled run ends when the player stops.
  if (runOn && mv.ix === 0 && mv.iy === 0) runOn = false;
  if (!lastMove || mv.ix !== lastMove.ix || mv.iy !== lastMove.iy || mv.gait !== lastMove.gait) {
    demo!.session.command("move", mv);
    lastMove = mv;
  }
  mouseStill++;
  updateFacing(f, mv);
  if (moving0(mv)) movedAt = performance.now();
  const p = latch.shown;
  const moving = mv.ix !== 0 || mv.iy !== 0;
  const k1 = pressedKey("primary");
  if (k1 && p?.primary && canPeek(p)) doorHold = { key: k1, choice: p.primary, ticks: 0, target: p.target };
  else if (k1) run(p?.primary, k1);
  if (doorHold) {
    // A tap opens on release; a hold peeks and the release ends the peek; walking off drops it.
    if (moving) doorHold = undefined;
    else if (!down.has(doorHold.key)) {
      run(doorHold.choice, doorHold.key);
      doorHold = undefined;
    } else if (++doorHold.ticks >= PEEK_HOLD_TICKS) {
      // The peek command peeks the door the sim picks; a hold on a card for another door does nothing (U3-10).
      if (peekMatchesCard(doorHold.target, peekTarget(world(), player(), DEFAULT_ACTIONS_CONFIG))) {
        demo!.session.command(PEEK_ACTION);
        holding = { key: doorHold.key, action: PEEK_ACTION, target: doorHold.target };
      }
      doorHold = undefined;
    }
  }
  if (moving && world().get(player(), ActorAction)?.current === PEEK_ACTION) demo!.session.command(CANCEL_COMMAND);
  const k2 = pressedKey("secondary");
  if (k2) run(p?.secondary, k2);
  if (pressed("throw")) throwCoin();
  if (pressed("cancel")) {
    const cur = world().get(player(), ActorAction)?.current ?? "";
    if (cur !== "" && cur !== "move") demo!.session.command(CANCEL_COMMAND);
  }
  if (holding && !down.has(holding.key)) {
    if (world().get(player(), ActorAction)?.current === holding.action) demo!.session.command(CANCEL_COMMAND);
    holding = undefined;
  } else if (holding?.action === PEEK_ACTION && !moving && world().get(player(), ActorAction)?.current !== PEEK_ACTION) {
    // A peek lasts its ticks; with E still held it goes on, so "hold" means as long as you hold (U3-9). A door that
    // opened meanwhile is no longer a peek target, which ends it.
    if (peekMatchesCard(holding.target, peekTarget(world(), player(), DEFAULT_ACTIONS_CONFIG))) demo!.session.command(PEEK_ACTION);
    else holding = undefined;
  }
}
const moving0 = (mv: MovePayload) => mv.ix !== 0 || mv.iy !== 0;

// ---------- events ----------
function onEvent(e: GameEvent): void {
  const s = demo!.session;
  captionFor(e);
  clockLights.onEvent(s.world, e, (performance.now() - t0) / 1000);
  const pl = e.payload as Record<string, unknown>;
  switch (e.type) {
    case "sight":
      if (pl.target === s.player && typeof pl.observer === "number" && !caughtWhy.sightAt.has(pl.observer as EntityId)) caughtWhy.sightAt.set(pl.observer as EntityId, e.tick);
      break;
    case "lost_sight":
    case "lost_track":
      if (pl.target === s.player && typeof pl.observer === "number") caughtWhy.sightAt.delete(pl.observer as EntityId);
      break;
    case "heard":
      if (typeof pl.observer === "number") caughtWhy.heardBy.add(pl.observer as EntityId);
      break;
    case "camera_call":
      caughtWhy.camera = e.tick;
      break;
    case "alarm_raised":
      caughtWhy.alarm = e.tick;
      break;
    case "body_found":
      caughtWhy.body = e.tick;
      break;
    case "interact":
      if (pl.actor === s.player && typeof pl.target === "number") openDocument(pl.target as EntityId, String(pl.verb));
      break;
    case "caught":
      if (pl.target === s.player && caughtAt < 0) {
        caughtBy = typeof pl.npc === "number" ? (pl.npc as EntityId) : undefined;
        caughtAt = performance.now();
        caughtTick = e.tick;
        const t = world().get(s.player, Transform);
        caughtPos = t ? { x: t.x, y: t.y } : undefined;
      }
      break;
    // Where a guard believes the player is (senses, gameplay round 3): the last-seen mark sits there (UI-8).
    case "suspect":
      if (pl.target === s.player && typeof pl.observer === "number") {
        const at = fromUnits(pl);
        if (at) suspects.set(pl.observer as EntityId, at);
        lkp = at ?? lkp;
      }
      break;
    // Arrives without a suspect too (gameplay round 3); only a guard that had one can drop the mark.
    case "suspect_clear":
      if (pl.target === s.player && typeof pl.observer === "number" && suspects.delete(pl.observer as EntityId)) {
        lkp = [...suspects.values()].pop();
      }
      break;
    case "objective_blocked": {
      const missing = Array.isArray(pl.missing) ? pl.missing.map(String) : [];
      if (missing.length) toast(`Not yet: ${objectiveText(missing[0]!)}`);
      break;
    }
    case "peek":
      if (pl.actor === s.player) lastPeek = pl as unknown as typeof lastPeek;
      break;
    case "spot":
      if (pl.target === s.player) nearMiss.spotted = true;
      if (pl.target === s.player) spottedAt = performance.now();
      if (pl.target === s.player) hideTip();
      if (pl.target === s.player && typeof pl.observer === "number") caughtWhy.spotBy.add(pl.observer as EntityId);
      if (pl.target === s.player && typeof pl.observer === "number") lastSpotTick.set(pl.observer as EntityId, e.tick);
      break;
    case "objective_done":
      toast(`Done: ${objectiveText(String(pl.id))}`);
      renderObjectives();
      break;
    case "item_picked":
      if (pl.actor === s.player) {
        // Keys are minor pickups: a side card, no pause (owner, critic round 2 Q4). Story documents still open to read.
        if (isKeyItem(String(pl.item))) showSideCard(String(pl.item));
        else {
          const item = String(pl.item);
          // A counted pickup (the chips) reads its own fragment, in the order found.
          const counted = demo!.mission.result().objectives.find((o) => o.got !== undefined && demo!.mission.run.mission.objectives.some((d) => d.id === o.id && d.params.item === item));
          const n = counted?.got;
          const total = demo!.mission.run.mission.objectives.find((d) => d.id === counted?.id)?.params.count;
          toast(`Took: ${story?.itemNames[item] ?? item}${n && total ? ` (${n} of ${total})` : ""}`, "ok");
          showDocument([...(n ? [`${item}-${n}`] : []), item]);
        }
      }
      break;
    case "door_locked":
      if (pl.actor === s.player) {
        toast("Locked. It needs a keycard.");
        if (!lockedHit) {
          lockedHit = true;
          renderObjectives();
        }
      }
      break;
    case "knocked_out":
      if (pl.actor === s.player && typeof pl.target === "number") {
        pendingTip = "ko";
        const wake = world().get(pl.target as EntityId, Health)?.wakeIn ?? 0;
        toast(wake > 0 ? `Out cold. Wakes in about ${Math.max(5, Math.round(wake / 20 / 5) * 5)} s` : "Out cold.", "ok");
      }
      break;
    case "item_pocketed":
      toast("A guard pocketed your coin.");
      break;
    case "action_refused":
      if (pl.actor === s.player && pl.reason === "not_behind") toast("Get behind them");
      break;
    case "mission_won":
      ended = "won";
      showDebrief();
      break;
  }
}

function pumpEvents(): void {
  const ev = demo!.session.events;
  for (; seen < ev.length; seen++) {
    const e = ev[seen]!;
    onEvent(e);
    pv.onEvent(e.type, e.payload, world(), player());
  }
  if (checks && checks.issues.length > checksSeen) {
    // The page and the sound engine listen to the bus too, so "no consumer" is expected here and not reported.
    for (const i of checks.issues.slice(checksSeen)) if ((i as { code?: string }).code !== "no_consumer") console.warn("[event check]", i);
    checksSeen = checks.issues.length;
  }
}

// ---------- captions ----------
// One line, newest wins, with an arrow toward where it came from (screen up = north).
let captionUntil = 0;
const ARROWS = ["\u2192", "\u2198", "\u2193", "\u2199", "\u2190", "\u2196", "\u2191", "\u2197"];
let subtitles = true;
let soundCaptions = true;
// Speech (barks, radio, chatter) follows "Bark subtitles"; non-speech cues follow "Sound captions", on by default (U13).
// "overheard": a guard heard but not seen; on whatever the Bark subtitles toggle says (story round 3 W3-2, owner Q2).
function caption(text: string, at?: { x: number; y: number }, kind: "speech" | "sound" | "overheard" = "speech"): void {
  if (!(kind === "speech" ? subtitles : kind === "sound" ? soundCaptions : true)) return;
  const pt = world().get(player(), Transform);
  let dir = "";
  if (at && pt) {
    const dx = at.x - pt.x;
    const dy = at.y - pt.y;
    if (dx * dx + dy * dy > 1) dir = ARROWS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8]!;
  }
  const el = $("caption");
  el.innerHTML = `<span class="dir">${dir}</span> ${kind === "overheard" ? `<i>${esc(text)}</i>` : esc(text)}`;
  el.style.display = "block";
  captionUntil = performance.now() + 2600;
}
const posOfEntity = (e: unknown) => {
  const t = typeof e === "number" ? world().get(e as EntityId, Transform) : undefined;
  return t ? { x: t.x, y: t.y } : undefined;
};
const fromUnits = (p: Record<string, unknown>) => (typeof p.x === "number" && typeof p.y === "number" ? { x: p.x / UNITS, y: p.y / UNITS } : undefined);
// Barks are wordless murmurs (audio round 1); the text is the sound's own caption, picked by the same event rules
// the audio director plays from, so the bubble always names the sound you hear.
const matchesWhen = (when: Record<string, unknown> | undefined, pl: Record<string, unknown>) =>
  !when || Object.entries(when).every(([k, v]) => (Array.isArray(v) ? v.includes(pl[k]) : v === pl[k]));
function barkFor(type: string, pl: Record<string, unknown>): { text: string; sound: string } | undefined {
  const rule = soundsData.events[type]?.find((r) => r.play && matchesWhen(r.when, pl));
  const text = rule?.play ? soundsData.sounds[rule.play]?.caption : undefined;
  return rule?.play && text ? { text, sound: rule.play } : undefined;
}
// Inner reactions read as thoughts; shouts, searches and the radio are said aloud.
// The sound marks them (sounds.json `thought`): a thought hums with a closed mouth, speech murmurs syllables.
const isThought = (sound: string) => soundsData.sounds[sound]?.thought === true;
function captionFor(e: GameEvent): void {
  const pl = e.payload as Record<string, unknown>;
  switch (e.type) {
    case "stage":
      if (typeof pl.observer === "number") npcStage.set(pl.observer as EntityId, String(pl.to));
      break;
    case "state": {
      if (typeof pl.npc !== "number") break;
      const npc = pl.npc as EntityId;
      npcState.set(npc, String(pl.to));
      if (witness === null && guardState(String(pl.to)) === "alert" && world().get(npc, Role)?.kind === "civilian") witness = speakerOf(npc);
      const b = barkFor(e.type, pl);
      if (!b) break;
      // The character's own line when the story has one for this state, else the sound's caption under his name.
      // The sound engine already picked the line to fit the murmur to it; the bubble shows that same line.
      const said = pendingLines.get(npc) ?? chatLine(npc, String(pl.to));
      pendingLines.delete(npc);
      const line = said ?? `${speakerOf(npc)}: ${b.text}`;
      bubble(npc, line, isThought(b.sound) ? "think" : "say");
      caption(line, posOfEntity(npc));
      break;
    }
    case "radio_call": {
      const t = soundsData.sounds["radio.call"]?.caption ?? "[radio crackle]";
      if (typeof pl.npc === "number") bubble(pl.npc as EntityId, `\u{1F4FB} ${t}`, "say");
      caption(`${typeof pl.npc === "number" ? speakerOf(pl.npc as EntityId) : "Guard"} radio: ${t}`, fromUnits(pl));
      break;
    }
    case "alarm_raised":
      caption("ALARM", fromUnits(pl) ?? posOfEntity(pl.npc), "sound");
      break;
    case "alarm_level":
      if (pl.level !== pl.prev) caption(`Alarm level: ${String(pl.level)}`, undefined, "sound");
      break;
  }
  // Doors, landings, idle coughs and guard steps are captioned by the sound engine as they play (soundCaption).
}
// The sound engine's caption for a non-speech cue someone else made; the radio and alarm keep their named lines above.
function soundCaption(c: SoundCaption): void {
  if (!demo || c.sound === "radio.call" || c.sound.startsWith("alarm.")) return;
  caption(c.text, c.x !== undefined && c.y !== undefined ? { x: c.x / UNITS, y: c.y / UNITS } : undefined, "sound");
}

// ---------- named chatter ----------
// Last behaviour state per NPC from the state events; absent means still on the route.
const npcState = new Map<EntityId, string>();
// Detection stage per observer from senses' stage events: a guard past curious on you is not making small talk.
const npcStage = new Map<EntityId, string>();
const PAST_CURIOUS = new Set(["suspicious", "alerting", "spotted"]);
// First line 8-12 s after a calm NPC is in earshot, then every 15-25 s (critic round 2 W12).
const chatClock = chatterClock({ tickRate: 20, seed: 7 });
// Heard through walls up to earshot; past clear range it is captioned as muffled.
const HEAR_TILES = 9;
const CLEAR_TILES = 5;
// Partners further apart than this are not talking to each other.
const PAIR_TILES = 8;
// An overheard exchange in progress: one line every 2.8 s while both stay calm.
let talk: { lines: { npc: EntityId; text: string }[]; at: number } | undefined;
let pairTurn = false;
const speakerOf = (npc: EntityId) => {
  const n = demo!.session.nameOf(npc);
  return (n && chat.nameOf(storyId(level.id), n)) || (world().get(npc, Role)?.kind === "civilian" ? "Civilian" : "Guard");
};
function chatLine(npc: EntityId, state: string): string | undefined {
  const n = demo!.session.nameOf(npc);
  const t = world().get(npc, Transform);
  if (!n || !t) return undefined;
  const room = zoneRowAt({ x: t.x * UNITS, y: t.y * UNITS });
  // Calm chatter never repeats within 5 min, across retries too (audio S3-21); reaction barks may.
  const at = guardState(state) === "calm" ? { at: performance.now() / 1000 } : {};
  const l = chat.line({ levelId: storyId(level.id), npc: n, state, ...at, ...(room ? { location: room.name ?? room.id, room: room.name ?? room.id } : {}) });
  return l ? `${l.speaker}: ${l.text}` : undefined;
}
// Characters the player has had in view this level: an unseen voice is named only once its owner was seen.
const everSeen = new Set<EntityId>();
// Calm NPCs in earshot talk now and then, alone or to each other, so the floor sounds lived in.
const isCalm = (e: EntityId) =>
  world().get(e, Health)?.state === "alive" && ["patrol", "return", "work"].includes(npcState.get(e) ?? "patrol") && !PAST_CURIOUS.has(npcStage.get(e) ?? "unaware");
function sayChatter(npc: EntityId, line: string): void {
  const pt = world().get(player(), Transform);
  const t = world().get(npc, Transform);
  const muffled = !!pt && !!t && Math.hypot(t.x - pt.x, t.y - pt.y) > CLEAR_TILES;
  bubble(npc, line, "say");
  if (!visibleNow.has(npc) && pt && t) {
    const cut = line.indexOf(": ");
    const said = overheardCaption({ speaker: cut > 0 ? line.slice(0, cut) : speakerOf(npc), text: cut > 0 ? line.slice(cut + 2) : line, seen: everSeen.has(npc), dx: t.x - pt.x, dy: t.y - pt.y });
    caption(muffled ? `(muffled) ${said}` : said, posOfEntity(npc), "overheard");
  } else caption(muffled ? `(muffled) ${line}` : line, posOfEntity(npc));
  sound?.handle({ type: "chatter", payload: { npc, line } });
}
function idleChatter(): void {
  const w = world();
  if (talk) {
    if (w.tick < talk.at) return;
    const l = talk.lines.shift();
    if (!l || !isCalm(l.npc)) talk = undefined;
    else {
      sayChatter(l.npc, l.text);
      talk = talk.lines.length ? { lines: talk.lines, at: w.tick + 56 } : undefined;
    }
    return;
  }
  const pt = w.get(player(), Transform);
  if (!pt) return;
  let best: EntityId | undefined;
  let bestD = HEAR_TILES;
  for (const e of w.query(Role)) {
    if (e === player() || !isCalm(e)) continue;
    const t = w.get(e, Transform)!;
    const d = Math.hypot(t.x - pt.x, t.y - pt.y);
    if (d < bestD) (best = e), (bestD = d);
  }
  if (!chatClock.step(w.tick, best !== undefined) || best === undefined) return;
  const lid = storyId(level.id);
  const name = demo!.session.nameOf(best);
  const partners = name ? chat.partners(lid, name) : [];
  const bt = w.get(best, Transform)!;
  const mate = partners.length
    ? [...w.query(Role)].find((e) => {
        const n2 = e !== best && isCalm(e) ? demo!.session.nameOf(e) : undefined;
        const t2 = w.get(e, Transform);
        return !!n2 && !!t2 && partners.includes(chat.characterOf(lid, n2) ?? "") && Math.hypot(t2.x - bt.x, t2.y - bt.y) <= PAIR_TILES;
      })
    : undefined;
  // Every other turn with a partner close by, the line becomes an overheard exchange (W12, W25).
  pairTurn = !pairTurn;
  if (mate !== undefined && pairTurn && name) {
    const x = chat.exchange(lid, name, demo!.session.nameOf(mate)!);
    const me = chat.characterOf(lid, name);
    if (x) {
      talk = { lines: x.lines.map((l) => ({ npc: l.characterId === me ? best! : mate, text: `${l.speaker}: ${l.text}` })), at: w.tick };
      return;
    }
  }
  const line = chatLine(best, "calm");
  if (line) sayChatter(best, line);
}

// ---------- Lantern on the radio ----------
// Authored lines on triggers, each once per level load, never while anyone is chasing (critic round 2 W16).
let radio: ReturnType<typeof storyRadio> | undefined;
let stillSince = 0;
// Catch spots for this level, kept across rewinds and restarts so "two fails in one spot" can be told.
let fails: { x: number; y: number }[] = [];
let failLevel = "";
let failTwice = false;
const RADIO_NEAR = 2;
const IDLE_TICKS = 30 * 20;
// A line that lands during a menu or the end beat is only logged (Pause, Intel), never drawn over the next screen (U3-3).
function sayRadio(text: string | null): void {
  if (text) shell.radio(text, active && !ended && caughtAt < 0 && !shell.isOpen);
}
function noteFail(): void {
  if (!caughtPos) return;
  const at = caughtPos;
  if (fails.some((p) => Math.hypot(p.x - at.x, p.y - at.y) < 3)) failTwice = true;
  fails.push(at);
}
function radioTick(): void {
  if (!radio) return;
  const w = world();
  if ([...npcState.values()].some((st) => guardState(st) === "alert")) return;
  const pt = w.get(player(), Transform);
  if (!pt) return;
  const near = (name: string | undefined) => {
    const e = name ? demo!.session.byName(name) : undefined;
    const t = e !== undefined ? w.get(e, Transform) : undefined;
    return !!t && Math.hypot(t.x - pt.x, t.y - pt.y) <= RADIO_NEAR;
  };
  if (failTwice) {
    failTwice = false;
    return sayRadio(radio.line("failTwice"));
  }
  for (const target of radio.targets()) if (near(target)) return sayRadio(radio.line("near", target));
  const m = demo!.mission.run.mission;
  const done = new Set(demo!.mission.result().objectives.filter((o) => o.done).map((o) => o.id));
  const exit = m.objectives.find((o) => o.type === "escape" && !o.optional);
  const mainDone = m.objectives.every((o) => o.optional || o === exit || done.has(o.id));
  // An escape with no named target ends at any stair.
  const atExit = exit?.params.target ? near(exit.params.target) : mapExits(level.map).some((x) => Math.hypot(x.x + 0.5 - pt.x, x.y + 0.5 - pt.y) <= RADIO_NEAR);
  if (mainDone && exit && atExit && m.objectives.some((o) => o.optional && !done.has(o.id))) return sayRadio(radio.line("exitNoOptional"));
  if (lastMove && (lastMove.ix !== 0 || lastMove.iy !== 0)) stillSince = w.tick;
  else if (w.tick - stillSince > IDLE_TICKS) {
    stillSince = w.tick;
    sayRadio(radio.line("idle"));
  }
}

// ---------- HUD and screens ----------
function toast(msg: string, kind: "ok" | "warn" | "info" = "info", title?: string): void {
  shell.toast(msg, kind, title);
}

function objectiveText(id: string): string {
  const o = demo!.mission.run.mission.objectives.find((x) => x.id === id);
  return o?.text ? text(o.text) : id;
}

function renderObjectives(): void {
  const m = demo!.mission.run.mission;
  const r = demo!.mission.result();
  const done = new Set(r.objectives.filter((o) => o.done).map((o) => o.id));
  const next = m.objectives.find((o) => !o.optional && !done.has(o.id) && o.requires.every((x) => done.has(x)));
  // The way out is listed from the start (critic round 1 F5), greyed as the step after the current one.
  const exit = m.objectives.find((o) => o.type === "escape" && !o.optional);
  const rows = m.objectives
    .filter((o) => o === next || o.optional || done.has(o.id))
    .map((o) => `<div class="o ${o.optional ? "opt" : ""} ${done.has(o.id) ? "done" : ""}">${o.optional ? "Optional: " : ""}${esc(o.text ? text(o.text) : o.id)}</div>`);
  if (exit && exit !== next && !done.has(exit.id)) rows.splice(next ? 1 : 0, 0, `<div class="o then"><b>then:</b> ${esc(exit.text ? text(exit.text) : exit.id)}</div>`);
  // After the first locked door the way on is a key or another route; the pin alone led newcomers to that door (U10).
  if (lockedHit && next && !hasAnyKey()) rows.splice(1, 0, `<div class="o sub">&rsaquo; Locked. Find its card, or another way round</div>`);
  $("objective").innerHTML = `<div class="t">${esc(text(level.title))}</div>${rows.join("")}`;
}

// ---------- objective marker (critic round 1 F5) ----------
type ObjectiveDef = Demo["mission"]["run"]["mission"]["objectives"][number];
interface Site {
  x: number;
  y: number;
  name: string;
  id?: EntityId;
}
const PIN = (art.tokens.hud as unknown as { objective?: { diamondPx: number; bobPx: number; nearTiles: number; color: string } }).objective ?? { diamondPx: 8, bobPx: 3, nearTiles: 4, color: "interactive.objective" };
// Visual only: small items on one tile are spread apart so a keycard is never drawn under the note beside it.
let stackDx = new Map<EntityId, number>();
let tabKey = false;
let padOverview = false;
// Tab on keys, View on a pad.
let tabHeld = false;

function nextObjective(): ObjectiveDef | undefined {
  const m = demo!.mission.run.mission;
  const done = new Set(demo!.mission.result().objectives.filter((o) => o.done).map((o) => o.id));
  return m.objectives.find((o) => !o.optional && !done.has(o.id) && o.requires.every((x) => done.has(x)));
}

const siteOf = (e: EntityId, fallback: string): Site | undefined => {
  const c = centreOf(world(), e);
  return c && { x: c.x / UNITS, y: c.y / UNITS, name: displayName(e) || fallback, id: e };
};

function zoneSite(id: string | undefined): Site | undefined {
  const z = id ? demo!.session.map.floors.flatMap((f) => f.zones ?? []).find((x) => x.id === id) : undefined;
  const r = z?.rects?.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
  return z && r ? { x: r.x + r.w / 2, y: r.y + r.h / 2, name: z.name ?? z.id } : undefined;
}

// Exits never move or vanish, so they are looked up once per run.
let exitIds: EntityId[] | undefined;
function exitSites(): Site[] {
  const w = world();
  if (!exitIds) {
    const lk = lookupOf(w);
    exitIds = w.query(Transform).filter((e) => !!lk?.tagsOf(e).includes("exit"));
  }
  return exitIds.map((e) => siteOf(e, "Exit")).filter((x): x is Site => !!x);
}

// Where an objective is done, from the mission data and what is on the map now (a taken item drops out).
function sitesOf(o: ObjectiveDef): Site[] {
  const w = world();
  const s = demo!.session;
  const named = (n: string | undefined) => {
    const e = n ? s.byName(n) : undefined;
    return e !== undefined && w.isAlive(e) ? siteOf(e, n!) : undefined;
  };
  const zone = () => [zoneSite(o.params.zone)].filter((x): x is Site => !!x);
  switch (o.type) {
    case "steal": {
      const out: Site[] = [];
      for (const e of w.query(Pickup)) if (w.get(e, Pickup)!.item === o.params.item && w.has(e, Transform)) out.push(siteOf(e, o.params.item ?? "")!);
      return out.length > 0 ? out : zone();
    }
    case "interact": {
      const t = named(o.params.target);
      return t ? [t] : zone();
    }
    case "reach":
      return zone();
    case "escape": {
      const t = named(o.params.target);
      if (t) return [t];
      return o.params.zone ? zone() : exitSites();
    }
  }
  return [];
}

const distTo = (p: Site) => {
  const t = world().get(player(), Transform);
  return t ? Math.hypot(p.x - t.x, p.y - t.y) : 0;
};
const nearest = (sites: Site[]) => sites.reduce<Site | undefined>((a, b) => (!a || distTo(b) < distTo(a) ? b : a), undefined);

// Opportunity notes read this run (documents.json `lead`): a line on the Tab view, a pin on the device they name.
let leads = leadBook(null, "");
function leadSites(): Site[] {
  return leads.list().flatMap((l) => {
    const e = l.pin ? demo!.session.byName(l.pin.entity) : undefined;
    const site = e !== undefined && world().isAlive(e) ? siteOf(e, l.pin!.label) : undefined;
    return site ? [{ ...site, name: l.pin!.label }] : [];
  });
}
function renderLeads(): void {
  const list: Lead[] = leads.list();
  const el = $("leads");
  el.classList.toggle("has", list.length > 0);
  el.replaceChildren(
    Object.assign(document.createElement("div"), { className: "t", textContent: "Leads" }),
    ...list.map((l) => Object.assign(document.createElement("div"), { className: "o", textContent: l.text })),
  );
}

// Pins drawn this frame: the current objective's sites, or with Tab held every open objective and every exit.
let pinsNow: Array<Site & { main: boolean }> = [];
// The same targets for the renderer's interactive classes (only the current step glows) and the prompt card.
let missionView: MissionView = {};
function updatePins(): void {
  const cur = nextObjective();
  const main = cur ? sitesOf(cur) : [];
  pinsNow = main.map((p) => ({ ...p, main: true }));
  const done = new Set(demo!.mission.result().objectives.filter((o) => o.done).map((o) => o.id));
  const ids = (xs: Site[]) => xs.flatMap((p) => (p.id === undefined ? [] : [p.id]));
  missionView = {
    current: ids(main),
    optional: ids(demo!.mission.run.mission.objectives.filter((o) => o.optional && !done.has(o.id)).flatMap(sitesOf)),
    exits: ids(exitSites()),
  };
  if (!tabHeld) return;
  if (lockedHit && !hasAnyKey()) for (const k of keycardSites()) pinsNow.push({ ...k, main: false });
  for (const o of demo!.mission.run.mission.objectives) if (o !== cur && !done.has(o.id)) for (const p of sitesOf(o)) pinsNow.push({ ...p, main: false });
  for (const p of exitSites()) if (!pinsNow.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.5)) pinsNow.push({ ...p, main: false });
  for (const p of leadSites()) pinsNow.push({ ...p, main: false });
}

const pinOverlay: Canvas2DOverlay = {
  id: "demo.pins",
  layer: "labels",
  draw({ ctx, art: pack, px }, view) {
    const col = pack.tokens.colors[PIN.color] ?? "#fbf8f0";
    const ink = pack.tokens.colors["bg"] ?? "#000";
    const bob = reducedMotion ? 0 : Math.sin(performance.now() / 300) * PIN.bobPx * px;
    ctx.save();
    ctx.textAlign = "center";
    // The distance sits above the diamond: below it, it ran into the item's class badge (critic A20).
    ctx.textBaseline = "bottom";
    ctx.font = `600 ${13 * px * textScale}px system-ui, sans-serif`;
    // Tab: names drawn in the world, kept inside the screen and off each other (U3-6, UI-21).
    const m = ctx.getTransform();
    const inv = m.inverse();
    const tl = inv.transformPoint({ x: 0, y: 0 });
    const br = inv.transformPoint({ x: ctx.canvas.width, y: ctx.canvas.height });
    const pad = 8 * px;
    // An EXIT sign's stencil is taken space: a pin label never lands on it (art critic A3-13).
    const sign = (pack.tokens.emissive as unknown as { exitSign?: { color: string; size: number } }).exitSign;
    const placed: { l: number; t: number; r: number; b: number }[] = sign
      ? view.entities.filter((e) => e.light?.on && e.light.color === sign.color).map((e) => ({ l: e.x - sign.size * 1.4, t: e.y - sign.size * 0.7, r: e.x + sign.size * 1.4, b: e.y + sign.size * 0.7 }))
      : [];
    const lineH = 15 * px * textScale;
    const place = (x: number, y: number, label: string) => {
      const half = ctx.measureText(label).width / 2;
      let lx = Math.min(Math.max(x, tl.x + half + pad), br.x - half - pad);
      let ly = Math.min(Math.max(y, tl.y + lineH + pad), br.y - pad);
      for (let n = 0; n < 8; n++) {
        const hit = placed.find((q) => lx - half < q.r && lx + half > q.l && ly - lineH < q.b && ly > q.t);
        if (!hit) break;
        ly = hit.t - 2 * px;
        if (ly - lineH < tl.y + pad) ly = hit.b + lineH + 2 * px;
      }
      placed.push({ l: lx - half, t: ly - lineH, r: lx + half, b: ly });
      return { lx, ly };
    };
    for (const p of pinsNow) {
      const r = (p.main ? PIN.diamondPx : PIN.diamondPx * 0.7) * px;
      const y = p.y - 0.75 + bob;
      ctx.globalAlpha = p.main ? 1 : 0.75;
      ctx.beginPath();
      ctx.moveTo(p.x, y - r);
      ctx.lineTo(p.x + r, y);
      ctx.lineTo(p.x, y + r);
      ctx.lineTo(p.x - r, y);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2 * px;
      ctx.fill();
      ctx.stroke();
      const d = distTo(p);
      if (d > PIN.nearTiles || !p.main || tabHeld) {
        const lock = tabHeld && p.id !== undefined && isExit(p.id) ? exitLock(p.id) : undefined;
        const label = `${p.main && !tabHeld ? "" : `${p.name} `}${lock === "later" ? "(locks after) " : lock === "locked" ? "(locked) " : ""}${Math.round(d)} m`;
        const { lx, ly } = place(p.x, y - r - 2 * px, label);
        ctx.lineWidth = 3 * px;
        ctx.strokeText(label, lx, ly);
        ctx.fillText(label, lx, ly);
      }
    }
    ctx.restore();
  },
};

// The screen area no HUD band covers, in CSS px: below the top-left panels, above the bottom strips.
function safeRect(): { l: number; t: number; r: number; b: number } {
  const vp = renderer.viewport();
  // Fixed panels have no offsetParent, so "shown" is read from the box itself.
  const box = (id: string) => {
    const r = $(id).getBoundingClientRect();
    return r.width > 0 && r.height > 0 && document.body.classList.contains("in-level") ? r : undefined;
  };
  const bottomOf = (id: string) => box(id)?.bottom ?? 0;
  const topOf = (id: string) => box(id)?.top ?? vp.h;
  const meterTop = vp.h - lightMeterHeight(vp.h);
  return { l: 24, r: vp.w - 24, t: bottomOf("objective") + 12, b: Math.min(topOf("keys"), meterTop, topOf("alarm"), topOf("carry")) - 12 };
}

// Every HUD box on screen now, the canvas light meter included; the overlap check in the harness reads the same list.
function hudRects(): Array<{ id: string; left: number; top: number; right: number; bottom: number }> {
  const out: Array<{ id: string; left: number; top: number; right: number; bottom: number }> = [];
  for (const id of ["objective", "keys", "caption", "alarm", "room", "prompt", "pin-arrow", "carry", "tip"]) {
    const r = $(id).getBoundingClientRect();
    if (r.width > 0 && r.height > 0) out.push({ id, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  }
  document.querySelectorAll(".gl-float .toast").forEach((t, i) => {
    const r = t.getBoundingClientRect();
    if (r.width > 0) out.push({ id: `toast${i}`, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  });
  const vp = renderer.viewport();
  const H = (art.tokens.hud as unknown as { lightMeter?: { margin: number; textSize: number } }).lightMeter;
  if (H) {
    const k = Math.max(1, (18 / H.textSize) * (vp.h / 1080)) * textScale;
    // drawHud's panel: x from margin + 6 - 10, about 230 pack px wide.
    out.push({ id: "light-meter", left: (Math.max(H.margin, 10) - 4) * k, top: vp.h - lightMeterHeight(vp.h), right: (Math.max(H.margin, 10) + 226) * k, bottom: vp.h - H.margin * k });
  }
  return out;
}

// Mirrors drawHud's light meter panel (render-canvas2d detect-draw.ts): two rows of max(segH, textSize) + 12 at a
// scale that keeps its text 18 px at 1080 p, plus the token margin below.
function lightMeterHeight(vh: number): number {
  const H = (art.tokens.hud as unknown as { lightMeter?: { segH: number; textSize: number; margin: number } }).lightMeter;
  if (!H) return 0;
  const k = Math.max(1, (18 / H.textSize) * (vh / 1080)) * textScale;
  return (2 * (Math.max(H.segH, H.textSize) + 12) + H.margin) * k;
}

// U9: the arrow sits on the true screen edge, pointing at the pin, and slides along that edge clear of HUD boxes. A pin
// on screen but under a panel fades that panel instead, so the arrow never lands on the map.
// Not the Tab map: it shows the pins itself.
const FADE_PANELS = ["objective", "keys", "caption", "alarm", "carry", "tip"];
// The canvas light meter is HUD too: no shell screen shows it through (critic round 2 U8).
function withoutHud<T extends { hud?: unknown }>(d: T): T {
  const { hud: _hud, ...rest } = d;
  return rest as T;
}

function renderPinArrow(): void {
  const el = $("pin-arrow");
  const cam = rig.camera;
  const cur = nextObjective();
  // With the Tab map up, the map is the guide; an arrow on top of it would only cover it.
  const p = cur && cam && !ended && !tabHeld ? nearest(sitesOf(cur)) : undefined;
  const fade = (under: Set<string>) => {
    for (const id of FADE_PANELS) document.getElementById(id)?.classList.toggle("under-pin", under.has(id));
  };
  if (!p || !cam) {
    fade(new Set());
    return void (el.style.display = "none");
  }
  const vp = renderer.viewport();
  const at = worldToScreen(cam, vp, { x: p.x, y: p.y - 0.75 });
  const rects = hudRects().filter((r) => r.id !== "pin-arrow" && r.id !== "prompt");
  const edge = 26;
  const onScreen = at.x >= edge && at.x <= vp.w - edge && at.y >= edge && at.y <= vp.h - edge;
  fade(new Set(onScreen ? rects.filter((r) => at.x >= r.left && at.x <= r.right && at.y >= r.top && at.y <= r.bottom).map((r) => r.id) : []));
  if (onScreen) return void (el.style.display = "none");
  const cx = vp.w / 2;
  const cy = vp.h / 2;
  const dx = at.x - cx;
  const dy = at.y - cy;
  const k = Math.min(dx !== 0 ? (dx > 0 ? vp.w - edge - cx : edge - cx) / dx : Infinity, dy !== 0 ? (dy > 0 ? vp.h - edge - cy : edge - cy) / dy : Infinity);
  let x = cx + dx * k;
  let y = cy + dy * k;
  const side = Math.abs(x - edge) < 1 || Math.abs(x - (vp.w - edge)) < 1;
  const half = 22;
  for (let n = 0; n < 6; n++) {
    const r = rects.find((q) => x + half > q.left && x - half < q.right && y + half + 16 > q.top && y - half < q.bottom);
    if (!r) break;
    if (side) {
      const up = r.top - half - 18;
      const down = r.bottom + half;
      y = up >= edge && (Math.abs(up - y) <= Math.abs(down - y) || down > vp.h - edge - 16) ? up : Math.min(down, vp.h - edge - 16);
    } else {
      const left = r.left - half;
      const right = r.right + half;
      x = left >= edge && (Math.abs(left - x) <= Math.abs(right - x) || right > vp.w - edge) ? left : Math.min(right, vp.w - edge);
    }
  }
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  (el.firstElementChild as HTMLElement).style.transform = `rotate(${Math.round(deg)}deg)`;
  (el.lastElementChild as HTMLElement).textContent = `${Math.round(distTo(p))} m`;
  // The distance sits on the screen side of the arrow, never after its point (art critic A3-10: "7 20 m").
  const dl = Math.hypot(dx, dy) || 1;
  (el.lastElementChild as HTMLElement).style.transform = `translate(${Math.round((-dx / dl) * 34)}px, ${Math.round((-dy / dl) * 34 - 26)}px)`;
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
  el.style.display = "block";
}

// The map, not a list (owner, critic round 2 Q5): the briefing still with you-are-here, pins and named exits.
function mapMarksNow(): { you?: { x: number; y: number; rot: number }; pins: MapPin[] } {
  const t = world().get(player(), Transform);
  const cur = nextObjective();
  const done = new Set(demo!.mission.result().objectives.filter((o) => o.done).map((o) => o.id));
  const pins: MapPin[] = [];
  if (cur && cur.type !== "escape") for (const p of sitesOf(cur)) pins.push({ x: p.x, y: p.y, kind: "main", label: p.name });
  for (const o of demo!.mission.run.mission.objectives) if (o !== cur && o.optional && !done.has(o.id)) for (const p of sitesOf(o)) pins.push({ x: p.x, y: p.y, kind: "opt", label: p.name });
  for (const p of exitSites()) {
    const lock = exitLock(p.id);
    pins.push({ x: p.x, y: p.y, kind: cur?.type === "escape" && lock !== "locked" ? "main" : "exit", label: p.name, ...(lock ? { lock } : {}) });
  }
  if (lockedHit && !hasAnyKey()) for (const k of keycardSites()) pins.push({ x: k.x, y: k.y, kind: "key", label: "Keycard" });
  for (const p of leadSites()) pins.push({ x: p.x, y: p.y, kind: "lead", label: p.name });
  return { ...(t ? { you: { x: t.x, y: t.y, rot: t.rot } } : {}), pins };
}

// An exit the level locks when an objective is done (onObjective "disable"), or one already shut (U3-4): one truth
// on the briefing, Tab and pause maps.
function exitLock(e: EntityId | undefined): "locked" | "later" | undefined {
  if (e === undefined) return undefined;
  const name = demo!.session.nameOf(e);
  const hook = level.onObjective.find((h) => h.do === "disable" && h.target === name);
  const it = world().get(e, Interactable);
  if (it && !it.enabled) return "locked";
  if (!hook) return undefined;
  return demo!.mission.result().objectives.some((o) => o.id === hook.objective && o.done) ? "locked" : "later";
}

// The briefing's map marks: where you start, the first objective, every exit with its lock.
function briefMarks(): { you?: { x: number; y: number; rot: number }; youLabel: string; pins: MapPin[] } {
  return { ...mapMarksNow(), youLabel: "START" };
}
function exitNoteNow(): string | undefined {
  const notes = exitSites().flatMap((p) => {
    const name = demo!.session.nameOf(p.id ?? -1);
    const hook = level.onObjective.find((h) => h.do === "disable" && h.target === name);
    const o = hook && demo!.mission.run.mission.objectives.find((x) => x.id === hook.objective);
    return o ? [`The ${p.name.toLowerCase()} lock once you ${(o.text ? text(o.text) : o.id).replace(/^./, (c) => c.toLowerCase())}.`] : [];
  });
  return notes.length ? notes.join(" ") : undefined;
}

// Tab is the zoomed-out world only, labels drawn in it (owner, critic round 3 Q5); the map panel lives on the pause
// card's Map tab.
// What the pause card shows: the map with the player and pins, the objectives with ticks, the dossier.
function pauseInfo(): PauseInfo {
  const m = demo!.mission.run.mission;
  const done = new Set(demo!.mission.result().objectives.filter((o) => o.done).map((o) => o.id));
  const cur = nextObjective();
  return {
    ...(story ? { story } : {}),
    map: level.map,
    objectives: m.objectives.map((o) => ({ text: o.text ? text(o.text) : o.id, done: done.has(o.id), optional: !!o.optional, current: o === cur })),
    marks: mapMarksNow(),
    tips: tipsPage(),
  };
}

const hasAnyKey = () => (world().get(player(), Inventory)?.keys.length ?? 0) > 0;
const isKeyItem = (item: string) => item.startsWith("key");
function keycardSites(): Site[] {
  const w = world();
  const out: Site[] = [];
  for (const e of w.query(Pickup)) if (isKeyItem(w.get(e, Pickup)!.item) && w.has(e, Transform)) out.push(siteOf(e, "Keycard")!);
  const n = nearest(out);
  return n ? [n] : [];
}

// A minor pickup: the shell's side card, closing itself; the run keeps going.
function showSideCard(item: string): void {
  const d = story ? storyDocument({ docs, story, ...(storyId(level.id) === "harbour-4" ? { mission: JSON.parse(missionJson) } : {}), strings, id: item }) : null;
  if (d) shell.sideCard(d);
  else toast(`Took: ${story?.itemNames[item] ?? item}`, "ok");
}

function stackOffsets(s: Demo["session"]): Map<EntityId, number> {
  const w = s.world;
  const groups = new Map<string, EntityId[]>();
  for (const e of w.query(Transform)) {
    if (w.has(e, Role) || w.has(e, Solid)) continue;
    if (!w.has(e, Pickup) && !w.has(e, Interactable)) continue;
    const t = w.get(e, Transform)!;
    const k = `${t.floor}|${Math.floor(t.x)}|${Math.floor(t.y)}`;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const out = new Map<EntityId, number>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    // Pickups last, so the thing you take is the one on top.
    g.sort((a, b) => Number(w.has(a, Pickup)) - Number(w.has(b, Pickup)) || a - b);
    g.forEach((e, i) => out.set(e, (i - (g.length - 1) / 2) * 0.36));
  }
  return out;
}

// Easy keeps every star after a rewind; normal loses the ghost star once any rewind was used (integrator call, 2026-12-17).
// The "rewinds keep stars" assist keeps it too (UI-16).
const ghostLost = (kind: string) => kind === "ghost" && difficulty === "normal" && !shell.settings.assist.keepStars && (rewinder?.rewinds ?? 0) > 0;

// Reading a note, a terminal or a sign; the item id first, then the map name, then the optional objective it serves.
const READ_VERBS = new Set(["read", "use", "hack", "search"]);
function openDocument(target: EntityId, verb: string): void {
  if (!READ_VERBS.has(verb)) return;
  const name = demo!.session.nameOf(target);
  if (!name) return;
  const obj = demo!.mission.run.mission.objectives.find((o) => o.type === "interact" && o.params.target === name);
  showDocument([name, ...(obj ? [obj.id] : [])]);
}

function showDocument(ids: string[]): void {
  if (!story) return;
  for (const id of ids) {
    const d = storyDocument({ docs, story, ...(storyId(level.id) === "harbour-4" ? { mission: JSON.parse(missionJson) } : {}), strings, id, ...(designNotes[storyId(level.id)]?.[id] ? { text: designNotes[storyId(level.id)]![id] } : {}) });
    if (!d) continue;
    if (leads.read(id)) renderLeads();
    stopMoving();
    // Only papers that carry the story set off Lantern's line; a sign or a whiteboard does not (W3-17).
    void shell.readDocument(d).then(() => d.story && sayRadio(radio?.line("firstRead") ?? null));
    return;
  }
}

// Story levels in play order, prologue first, extras out: the receipt's pencilled column of earlier remittances (WI-3).
function storyOrder(): string[] {
  const cat = buildCatalog();
  const path = cat.path ?? [];
  const rest = cat.chapters.filter((c) => !c.extra).flatMap((c) => c.levels.map((l) => l.id)).filter((id) => !path.includes(id));
  return [...path, ...rest];
}

function showDebrief(): void {
  const r = demo!.mission.result();
  const voided = r.stars.some((x) => x.met && ghostLost(x.kind)) ? ["ghost"] : [];
  const rewinds = difficulty === "hard" ? null : (rewinder?.rewinds ?? 0);
  if (story) {
    // Read before debrief() records this run: par stays hidden until a run after the first clear (LI-14).
    const par = level.parTimeSeconds !== null && parShown(baseData.scoring, shell.save.progress[level.id]?.cleared === true) ? level.parTimeSeconds : null;
    const badges = evaluateBadges(baseData.scoring, story.badges as unknown as BadgeDef[], r.stats, r.used);
    shell.debrief({ levelId: level.id, story, result: r, voided, badges, rewinds, parSeconds: par, witness: witness !== null, remark: remarkFor(story, r, rewinds), column: ledgerColumn(storyOrder(), storyOf, storyId(level.id)), assisted: assistUsed || isAssisted(shell.settings.assist) });
    return;
  }
  // A test room without story data still records the finish.
  shell.recordRun({ levelId: level.id, stars: [true, false, false], timeS: r.stats.ticks / 20 });
  toLevels();
}

// ---------- Lantern's debrief remark (director) ----------
// The director composes one line from the run's facts; the authored line covers a miss. Rules backend only: the page
// makes no network call. The remote backend stays possible through debriefRemarkAsync.
let runSeed = 0;
let witness: string | null = null;
const remarkRules: RemarkRules = {
  maxChars: (JSON.parse(storyConfigJson) as { limits: { debriefLineChars: number } }).limits.debriefLineChars,
  knownNames: (characters as Array<{ name?: string }>).flatMap((c) => (c.name ? [c.name, ...c.name.split(" ")] : [])).filter((n) => n.length > 2),
  blocked: [],
};
// Replays of a seed read the same line: kept for the page's life, and in localStorage when it is there.
const remarkCache: RemarkCache = (() => {
  const mem = memoryRemarkCache();
  return {
    get: (k) => mem.get(k) ?? (() => { try { return localStorage.getItem(`ghostledger.${k}`) ?? undefined; } catch { return undefined; } })(),
    set: (k, v) => {
      mem.set(k, v);
      try { localStorage.setItem(`ghostledger.${k}`, v); } catch { /* private mode: memory only */ }
    },
  };
})();
function remarkFor(st: StoryLevel, r: ReturnType<NonNullable<typeof demo>["mission"]["result"]>, rewinds: number | null): string | null {
  const w = world();
  const cast = [...w.query(Role)].map((e) => speakerOf(e)).filter((n) => n !== "Guard" && n !== "Civilian");
  const style = r.receipt?.variant ?? (r.stats.kills > 0 ? "lethal" : r.stats.spots === 0 ? "ghost" : "nonLethal");
  return debriefRemark({
    facts: {
      levelId: st.id,
      seed: runSeed,
      style,
      spottedBy: [...caughtWhy.spotBy].map((e) => speakerOf(e)).filter((n) => n !== "Guard" && n !== "Civilian"),
      kills: r.stats.kills,
      witness,
      rewinds,
      timeS: r.stats.ticks / 20,
      optionalDone: r.stats.optionalDone,
      optionalTotal: r.stats.optionalTotal,
      cast,
    },
    fallback: st.remark,
    table: st.remarks,
    backend: rulesRemarkBackend,
    cache: remarkCache,
    rules: remarkRules,
  }).text;
}

function toLevels(): void {
  leaveLevel();
  shell.show("levels");
}

for (const id of ["won", "caught"]) {
  $(id).addEventListener("click", (e) => {
    const act = (e.target as HTMLElement).closest("[data-act]")?.getAttribute("data-act");
    if (act === "rewind") rewind();
    else if (act === "again") boot(level.id);
    else if (act === "levels") toLevels();
  });
}

function renderPrompt(p: Prompt | undefined, playerAt?: { x: number; y: number }): void {
  const el = $("prompt");
  const cam = rig.camera;
  const w = world();
  if (!p || !cam || ended || paused) {
    el.style.display = "none";
    return;
  }
  const t = w.get(p.target, Transform);
  if (!t) return void (el.style.display = "none");
  const v = entityView(w, p.target, infos.get(p.target) ?? {});
  const at = worldToScreen(cam, renderer.viewport(), { x: (v?.x ?? t.x) + (stackDx.get(p.target) ?? 0), y: (v?.y ?? t.y) - 0.6 });
  const slot = w.get(player(), ActorAction);
  const busy = slot && slot.current !== "" && slot.current !== "move" ? slot : undefined;
  const row = (key: string, c?: Choice, on = false) => (c ? `<div class="row ${c.enabled ? "" : "off"}${on ? " on" : ""}">${key}${esc(label(c.shown ?? c.verb))}${HOLD.has(c.verb) ? " (hold)" : ""}${c.why ? ` &middot; ${esc(c.why)}` : ""}</div>` : "");
  // A closed door teaches its second verb on the card itself (critic round 2 U3): tap opens, hold peeks.
  const peekRow = canPeek(p) ? `<div class="row${busy?.current === PEEK_ACTION ? " on" : ""}">${glyph("primary")}${esc(label("peek"))} (hold)</div>` : "";
  const busyLabel = busy ? (busy.current === PEEK_ACTION ? "Peeking" : label(busy.current === INTERACT_ACTION ? busy.verb : busy.current)) : "";
  const bar = busy ? `<div class="bar-l">${esc(busyLabel)}</div><div class="bar"><i style="${busy.current === "kill" ? "background:var(--bad);" : ""}width:${busy.current === PEEK_ACTION ? 100 : Math.min(100, Math.round(((busy.elapsed + 1) / Math.max(1, ticksOf(busy.current, busy.verb))) * 100))}%"></i></div>` : "";
  const sprite = infos.get(p.target)?.sprite;
  const cls = interactClass(art, sprite ? art.entries.get(sprite) : undefined, p.target, missionView);
  const nameCol = cls ? art.tokens.colors[cls.color] : undefined;
  el.innerHTML = `<div class="name"${nameCol ? ` style="color:${nameCol}"` : ""}>${esc(p.name)}</div>${row(glyph("primary"), p.primary, !!busy && busy.current !== PEEK_ACTION)}${peekRow}${row(glyph("secondary"), p.secondary)}${bar}`;
  // The card sits on the far side of the target from the player, so it covers neither (art critic round 3 A3-8):
  // above unless the player stands above the target, then as far below it as it sat above.
  const tile = rig.camera?.zoom ?? 64;
  const centreY = at.y + 0.6 * tile;
  const under = !!playerAt && Math.abs(playerAt.x - at.x) < el.offsetWidth / 2 + 24 && playerAt.y < centreY;
  el.classList.toggle("below", under);
  el.style.left = `${at.x}px`;
  el.style.top = `${under ? centreY + 0.6 * tile : at.y}px`;
  el.style.display = "block";
}

// ---------- bubbles ----------
// One per speaker, newest wins; DOM so text stays crisp and scales with the text-size setting.
interface Bubble {
  npc: EntityId;
  el: HTMLDivElement;
  until: number;
  // What was set, kept because innerHTML comes back re-serialised.
  html?: string;
}
const BUBBLE_MS = 2600;
const BUBBLE_FADE_MS = 400;
let bubbles: Bubble[] = [];
function bubble(npc: EntityId, text: string, kind: "think" | "say"): void {
  // The bubble sits over the speaker, so his name is said once, in the caption line, not again here (U30).
  // With bark subtitles on the words are in the caption line, so the bubble is only a speech mark (U3-13).
  const html = `<span class="arrow"></span>${subtitles ? (kind === "think" ? "?" : "\u2026") : esc(text.replace(/^[^:\n]{1,32}: /, ""))}`;
  // Two guards on one spot saying the same thing get one bubble, not two stacked copies (A3-16).
  const now = performance.now();
  const at = world().get(npc, Transform);
  const twin = at && bubbles.find((x) => x.npc !== npc && x.until > now && x.el.className === `bubble ${kind}` && x.html === html && withinTiles(x.npc, at, 1));
  if (twin) {
    twin.until = now + BUBBLE_MS;
    return;
  }
  let b = bubbles.find((x) => x.npc === npc);
  if (!b) {
    const el = document.createElement("div");
    $("bubbles").append(el);
    b = { npc, el, until: 0 };
    bubbles.push(b);
  }
  b.el.className = `bubble ${kind}`;
  b.el.innerHTML = b.html = html;
  b.until = now + BUBBLE_MS;
}
function withinTiles(e: EntityId, at: { x: number; y: number }, tiles: number): boolean {
  const t = world().get(e, Transform);
  return !!t && Math.hypot(t.x - at.x, t.y - at.y) <= tiles;
}
function clearBubbles(): void {
  for (const b of bubbles) b.el.remove();
  bubbles = [];
}
// Each frame: anchored over the speaker's head, stacked upward so two never overlap, clamped inside the screen with
// an arrow toward a speaker who is off it.
function placeBubbles(now: number, posOf: (e: EntityId) => { x: number; y: number } | undefined): void {
  const cam = rig.camera;
  if (!cam) return;
  const vp = renderer.viewport();
  const margin = 8;
  // The caption and room tag are fixed; bubbles step around them instead of under them (U3-13).
  const fixed = ["caption", "room", "objective", "alarm"].map((id) => $(id).getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ l: r.left - 4, t: r.top - 4, r: r.right + 4, b: r.bottom + 4, hud: true }));
  const placed: Array<{ l: number; t: number; r: number; b: number; hud?: boolean }> = [...fixed];
  bubbles = bubbles.filter((b) => {
    const p = posOf(b.npc);
    if (now > b.until || !p) {
      b.el.remove();
      return false;
    }
    return true;
  });
  // A guard facing up would have his bubble over his own cone, so it goes below him instead (U30).
  const facingUp = (e: EntityId) => Math.sin(((world().get(e, Transform)?.rot ?? 90) * Math.PI) / 180) < -0.5;
  const rows = bubbles
    .map((b) => {
      const below = facingUp(b.npc);
      return { b, below, at: worldToScreen(cam, vp, { x: posOf(b.npc)!.x, y: posOf(b.npc)!.y + (below ? 0.7 : -0.95) }) };
    })
    .sort((u, v) => v.at.y - u.at.y);
  for (const { b, at, below } of rows) {
    const w = b.el.offsetWidth;
    const h = b.el.offsetHeight;
    const off = at.x < 0 || at.x > vp.w || at.y < 0 || at.y > vp.h + h;
    b.el.classList.toggle("below", below && !off);
    let l = Math.min(Math.max(at.x - w / 2, margin), vp.w - w - margin);
    let t = Math.min(Math.max(below ? at.y + 10 : at.y - h - 10, margin), vp.h - h - margin);
    for (let guard = 0; guard < 8; guard++) {
      const hit = placed.find((q) => l < q.r && l + w > q.l && t < q.b && t + h > q.t);
      if (!hit) break;
      t = hit.hud ? hit.b + 4 : hit.t - h - 4;
      if (t < margin) {
        t = margin;
        l = hit.r + 4;
      }
    }
    placed.push({ l, t, r: l + w, b: t + h });
    b.el.style.transform = `translate(${Math.round(l)}px, ${Math.round(t)}px)`;
    b.el.classList.toggle("off", off);
    b.el.classList.toggle("fade", now > b.until - BUBBLE_FADE_MS);
    const arrow = off ? ARROWS[((Math.round(Math.atan2(at.y - vp.h / 2, at.x - vp.w / 2) / (Math.PI / 4)) % 8) + 8) % 8]! : "";
    const a = b.el.firstElementChild as HTMLElement;
    if (a.textContent !== arrow) a.textContent = arrow;
  }
}

// ---------- near miss ----------
// A meter that climbed past 80% and drained back without a spot is a near miss: the relief sting plays.
const NEAR_MISS_PEAK = 0.8;
const NEAR_MISS_CLEAR = 0.15;
let nearMiss = { peak: 0, spotted: false };
function trackNearMiss(meter: number): void {
  if (meter > nearMiss.peak) nearMiss.peak = meter;
  if (meter > NEAR_MISS_CLEAR) return;
  if (nearMiss.peak > NEAR_MISS_PEAK && !nearMiss.spotted && !ended) sound?.handle({ type: "near_miss", payload: {} });
  nearMiss = { peak: 0, spotted: false };
}

// ---------- teaching and feedback (critic round 2 U2, U18, U22, U24) ----------
// Set after the first "locked" refusal: adds the keycard sub-step and pins.
let lockedHit = false;
let lastZone: string | undefined;
let roomTagUntil = 0;
let spottedAt = 0;
let tipUntil = 0;
let tipGapUntil = 0;
let litSince = 0;

// One line per verb, shown at first contact and once per save (owner, critic round 2 Q1), only in a calm moment
// (critic round 3 U3-5). In the prologue Lantern says it on the radio (owner Q6); the key line stays under it.
type TipId = "peek" | "takedown" | "ambush" | "hide" | "switch" | "light" | "sneak" | "coin" | "ko";
const TIP_IDS: readonly TipId[] = ["peek", "light", "sneak", "takedown", "ambush", "ko", "hide", "switch", "coin"];
// Words from the story strings (lantern.cards); the packs/ui placeholders only fill a verb the story has not written.
const LANTERN_TIPS: Partial<Record<TipId | "handoff", string>> = { ...(JSON.parse(lanternTipsJson) as { lines: Partial<Record<TipId, string>> }).lines, ...lanternCards(strings) };
// One radio card at most every 20 s (story round 3 rules).
const CARD_GAP_MS = 20_000;
let cardGapUntil = 0;
let pendingTip: TipId | undefined;
let movedAt = 0;
function tipText(id: TipId): string {
  const pad = usingPad();
  const k = (code: string) => `<span class="k">${esc(keyWord(code))}</span>`;
  const sneakKeys = pad ? "Half-tilt the stick" : `${k("AltLeft")} or ${k("KeyV")}`;
  switch (id) {
    case "peek":
      return `Listen first. Hold ${glyph("primary")} to look under the door; tap to open.`;
    case "takedown":
      return `Back turned. Hold ${glyph("primary")} to put him down, quietly.`;
    case "ambush":
      return `He is passing you. Hold ${glyph("primary")} to strike from cover; it is quick but loud.`;
    case "hide":
      return `${glyph("primary")} to step inside. Guards walk past what they don't see.`;
    case "switch":
      return `${glyph("primary")} for the lights. Dark is cover; a dead switch gets checked.`;
    case "light":
      return `Lit floor shows you. ${pad ? padGlyph(glyphId("pad", DEFAULT_BINDINGS.pad.crouch![0]!)) : k("KeyC")} to crouch, or find the dark.`;
    case "sneak":
      return `${sneakKeys} to sneak: quick, quiet, close.`;
    case "coin":
      return `${glyph("throw")} throws a coin. He looks there. You go elsewhere.`;
    case "ko":
      return `He will be missed at the next radio check-in. Hold ${glyph("primary")} to carry him somewhere nobody walks.`;
  }
}
const inPrologue = () => !!demo && storyId(level.id) === "harbour-4";
function tipHtml(id: TipId, radio: boolean): string {
  const say = LANTERN_TIPS[id];
  if (!radio || !say) return tipText(id);
  return `<small class="who">Lantern &middot; radio</small><div class="say">${esc(say)} <span class="sig">L.</span></div><div class="how">${tipText(id)}</div>`;
}
// The Tips page in Pause > Controls: every tip, seen ones first.
function tipsPage(): NonNullable<PauseInfo["tips"]> {
  const rows = TIP_IDS.map((id) => ({ id, html: tipText(id), seen: shell.tipSeen(id) }));
  return [...rows.filter((r) => r.seen), ...rows.filter((r) => !r.seen)];
}

function showTip(id: TipId): boolean {
  if (shell.tipSeen(id) || performance.now() < tipGapUntil || !tipOk) return false;
  const radio = inPrologue() && !!LANTERN_TIPS[id];
  if (radio && performance.now() < cardGapUntil) return false;
  if (radio) cardGapUntil = performance.now() + CARD_GAP_MS;
  shell.markTip(id);
  const el = $("tip");
  el.classList.toggle("radio", radio);
  el.innerHTML = tipHtml(id, radio);
  el.style.display = "block";
  if (radio) sound?.ui("ui.confirm");
  tipUntil = performance.now() + (radio ? 8000 : 7000);
  // One lesson at a time: the next waits until this one had its moment.
  tipGapUntil = performance.now() + 9000;
  return true;
}
// Open Plan's first second: Lantern steps off the line, once per save (story round 3).
function showHandoff(): void {
  const say = LANTERN_TIPS.handoff;
  if (!demo || storyId(level.id) !== "c1-l1" || !say || shell.tipSeen("handoff")) return;
  shell.markTip("handoff");
  const el = $("tip");
  el.classList.add("radio");
  el.innerHTML = `<small class="who">Lantern &middot; radio</small><div class="say">${esc(say)} <span class="sig">L.</span></div>`;
  el.style.display = "block";
  tipUntil = performance.now() + 6000;
  cardGapUntil = performance.now() + CARD_GAP_MS;
}
function hideTip(): void {
  if (!tipUntil) return;
  $("tip").style.display = "none";
  tipUntil = 0;
}
// Whether a new tip may show this frame; set by the HUD budget in frame().
let tipOk = false;

function updateTips(now: number, p: Prompt | undefined, band: string | undefined): void {
  if (tipUntil && now > tipUntil) hideTip();
  // A tip on screen when things turn tense goes, so it never talks over a spot (U3-5).
  if (tipUntil && !tipOk && !calmNow) hideTip();
  if (tipUntil) {
    // Sits just above the keys strip while that shows.
    const k = $("keys").getBoundingClientRect();
    $("tip").style.bottom = k.height > 0 ? `${Math.round(innerHeight - k.top + 8)}px` : "";
  }
  if (ended || caughtAt >= 0) return;
  const w = world();
  if (pendingTip && showTip(pendingTip)) return void (pendingTip = undefined);
  if (p?.primary) {
    const v = p.primary.verb;
    if (canPeek(p) && p.primary.enabled && showTip("peek")) return;
    if (v === "subdue" && p.primary.enabled && p.primary.shown && showTip("ambush")) return;
    if (v === "subdue" && p.primary.enabled && !p.primary.shown && showTip("takedown")) return;
    if (v === "hide" && !w.has(p.target, Role) && showTip("hide")) return;
    if (lookupOf(w)?.tagsOf(p.target).includes("switch") && showTip("switch")) return;
  }
  litSince = band === "lit" ? litSince || now : 0;
  if (litSince && now - litSince > 600 && showTip("light")) return;
  const pt = w.get(player(), Transform);
  if (!pt) return;
  let guardNear = Infinity;
  for (const e of visibleNow) {
    if (e === player() || w.get(e, Role)?.kind === "civilian" || w.get(e, Health)?.state !== "alive") continue;
    const t = w.get(e, Transform);
    if (t) guardNear = Math.min(guardNear, Math.hypot(t.x - pt.x, t.y - pt.y));
  }
  if (guardNear < 7 && showTip("sneak")) return;
  if (guardNear < 9 && w.get(player(), Inventory)?.items.some((i) => THROWABLES.has(i))) showTip("coin");
}
// Calm this frame: no observer past curious, calm alarm, nobody hunting.
let calmNow = true;

// ---------- alarm strip and last known position (U3-2, UI-7, UI-8; owner Q2) ----------
let alarmTrack: { level: string; full: number } | undefined;
let alarmShown = "";
let alarmNow: AlarmStripView = alarmStrip(undefined, 0);
// Where the hunters last had the player in sight; drawn while they hunt and the player is out of their view.
let lkp: { x: number; y: number } | undefined;
// Each guard's own guess from `suspect`, so one guard's suspect_clear keeps another's mark.
const suspects = new Map<EntityId, { x: number; y: number }>();
// Per guard, the tick of his latest spot on the player: the caught card's chase length (G3-13).
const lastSpotTick = new Map<EntityId, number>();
const HUNT = new Set(["chase", "search", "investigate"]);
function updateAlarm(): void {
  const w = world();
  const e = w.query(Alarm)[0];
  const a = e !== undefined ? w.get(e, Alarm) : undefined;
  const st = a ? { level: a.level, ticks: a.ticks } : undefined;
  if (st) alarmTrack = alarmFull(alarmTrack, st);
  const alive = (n: EntityId) => w.isAlive(n) && w.get(n, Health)?.state === "alive";
  const chasing = [...npcState].filter(([n, s]) => s === "chase" && alive(n)).map(([n]) => n);
  const searching = [...npcState].filter(([n, s]) => (s === "search" || s === "investigate") && alive(n)).length;
  const chaser = chasing.find((n) => visibleNow.has(n)) ?? chasing[0];
  alarmNow = alarmStrip(st, alarmTrack?.full ?? 0, { chaser: chaser !== undefined ? speakerOf(chaser) : null, searching });
  const pt = w.get(player(), Transform);
  const seenNow = caughtWhy.sightAt.size > 0;
  const hunted = chasing.length + searching > 0;
  if (pt && seenNow && (hunted || nearMiss.spotted)) lkp = { x: pt.x, y: pt.y };
  if (!hunted && alarmNow.tier === "calm") lkp = undefined;
  showLkp = !!lkp && hunted && !seenNow;
  let top = 0;
  for (const s of npcStage.values()) top = Math.max(top, ["unaware", "curious", "suspicious", "alerting", "spotted"].indexOf(s));
  calmNow = top <= 1 && alarmNow.tier === "calm" && !hunted;
}
let showLkp = false;
// The facility clock strip (E1): only on levels whose sidecar has a clock block.
let clockShown = "";
function renderClockStrip(): void {
  const w = world();
  const run = clockRunOf(w);
  const st = run && clockStateOf(w);
  const el = $("clock-strip");
  if (!run || !st) {
    if (clockShown !== "") el.style.display = "none";
    clockShown = "";
    return;
  }
  const upcoming = clockUpcoming(run, st, w.tick, run.show).map((u) => ({ step: u.step, label: u.label, at: facilitySeconds(run, u.tick), warn: u.warn }));
  const html = clockStripHtml(clockStrip({ now: facilitySeconds(run, w.tick), upcoming }, text));
  if (html === clockShown) return;
  clockShown = html;
  el.innerHTML = html;
  el.classList.toggle("warn", upcoming.some((u) => u.warn));
  el.style.display = "flex";
}
function renderAlarm(): void {
  const v = alarmNow;
  const key = `${v.tier}|${v.clock}|${v.note}|${Math.round(v.frac * 50)}`;
  if (key === alarmShown) return;
  alarmShown = key;
  const el = $("alarm");
  el.className = `panel tier-${v.tier}`;
  el.innerHTML = `<span class="lv">${v.label}</span>${v.clock ? `<span class="clk">${v.clock}</span>` : ""}${v.tier !== "calm" ? `<span class="bar"><i style="width:${Math.round(v.frac * 100)}%"></i></span>` : ""}${v.note ? `<span class="note">${esc(v.note)}</span>` : ""}`;
  el.style.display = "block";
}
const lkpOverlay: Canvas2DOverlay = {
  id: "demo.lkp",
  layer: "labels",
  draw({ ctx, px }) {
    // Hard is dark (owner): no last-seen mark, like the ghosts and rings.
    if (!showLkp || !lkp || ended || difficulty === "hard") return;
    const r = 0.36;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.setLineDash([0.12, 0.09]);
    ctx.lineWidth = 2.5 * px;
    ctx.strokeStyle = "#ec5b6f";
    ctx.fillStyle = "rgba(236,91,111,0.14)";
    ctx.beginPath();
    ctx.arc(lkp.x, lkp.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `700 ${12 * px * textScale}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.lineWidth = 3 * px;
    ctx.strokeStyle = "#0b0e14";
    ctx.fillStyle = "#ffb3bd";
    ctx.strokeText("LAST SEEN", lkp.x, lkp.y + r + 4 * px);
    ctx.fillText("LAST SEEN", lkp.x, lkp.y + r + 4 * px);
    ctx.restore();
  },
};

// Room names on the floor are faint by design; entering a room says its name once, briefly (U18).
function renderRoomTag(now: number, allowed = true): void {
  const t = world().get(player(), Transform);
  const z = t ? zoneRowAt({ x: t.x * UNITS, y: t.y * UNITS }) : undefined;
  const id = z?.id;
  if (id !== lastZone) {
    const first = lastZone === undefined;
    lastZone = id;
    if (z && !first) {
      $("room").textContent = z.name ?? z.id;
      $("room").style.display = "block";
      roomTagUntil = now + 1500;
    }
  }
  if (roomTagUntil && now > roomTagUntil) {
    $("room").style.display = "none";
    roomTagUntil = 0;
  }
  // Over the text budget the tag is the first thing to give way.
  $("room").style.visibility = allowed ? "" : "hidden";
  // One top-centre lane: a two-line caption would run into the chip at 1280 px, so the chip queues under it (A3-15).
  if (roomTagUntil) {
    const cap = $("caption");
    $("room").style.top = cap.style.display === "block" ? `${Math.round(cap.getBoundingClientRect().bottom + 6)}px` : "";
  }
}

// One ring around the player and one edge pulse when spotted; nothing under reduced motion (QA P3).
function renderSpotRing(now: number, at: { x: number; y: number } | undefined): void {
  const el = $("spot-ring");
  const on = !reducedMotion && spottedAt > 0 && now - spottedAt < 700 && !!at;
  document.body.classList.toggle("spotted", on);
  if (!on) {
    if (el.style.display !== "none") el.style.display = "none";
    return;
  }
  if (el.style.display !== "block") {
    el.style.display = "block";
    // Restart the one-shot animation.
    el.classList.remove("go");
    void el.offsetWidth;
    el.classList.add("go");
  }
  el.style.transform = `translate(${Math.round(at!.x)}px, ${Math.round(at!.y)}px)`;
}

let carryShown = false;
function renderCarry(on: boolean): void {
  if (on === carryShown) return;
  carryShown = on;
  $("carry").style.display = on ? "block" : "none";
}

// ---------- rewind beat ----------
function endRewindBeat(): void {
  rewindHoldUntil = 0;
  document.body.classList.remove("rewinding");
  $("rewind").style.display = "none";
}

// ---------- drawing ----------
const renderer = new Canvas2DRenderer();
renderer.mount($("stage"), art);
const pv = new PlayerView({ hearing: soundsData.rules.spatial });
let visibleNow: ReadonlySet<EntityId> = new Set();
let showAllSetting = q.has("showall");
// Easy always shows every guard; elsewhere the "Show all guards" setting (shell access.showAllGuards).
const showAllWanted = () => difficulty === "easy" || showAllSetting;
function useArt(next: typeof art): void {
  if (next === art) return;
  art = next;
  renderer.dispose();
  renderer.mount($("stage"), art);
}
const rig = new CameraRig({ zoom: art.tokens.scale.tilePx, tokens: (art.tokens as unknown as { camera?: ConstructorParameters<typeof CameraRig>[0]["tokens"] }).camera });
// Owner Q3 (critic A18): play zoom from the screen height, so every resolution sees the same number of tiles.
const playZoom = (h: number) => zoomForViewport({ h }, rig.tokens.tilesTall ?? 12, rig.tokens.minTilePx ?? 40);
// Right stick reach for the camera lean on a pad: the stick at full tilt aims this many tiles from the player.
const PAD_AIM_TILES = 5.7;
let padStick: { x: number; y: number } | undefined;
const CAUGHT_FX = (art.tokens as unknown as { fx?: { caught?: { freezeS: number; closeS: number } } }).fx?.caught ?? { freezeS: 0.3, closeS: 0.7 };
const PG = (art.tokens.light as unknown as { mood: { playerGlow: { r: number; i: number; color: string } } }).mood.playerGlow;
const playerGlow = { radius: PG.r, color: PG.color, intensity: PG.i, flicker: "steady", on: true };
const systemReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
let reducedMotion = systemReducedMotion;
// Mirrors the shell's text-size setting for the text the renderer draws on canvas (light meter, pins).
let textScale = 1;
const PLAYER_VIEW = -1;

// Thrown and landed coins are runtime entities with no asset: drawn as the pack's coin, in flight on its arc (the
// renderer's throw view: shadow, lift, spin, landing puff).
function throwViews(w: ReturnType<typeof world>, floor: number): { throws: ThrowView[]; coins: EntityView[] } {
  const throws: ThrowView[] = [];
  const coins: EntityView[] = [];
  for (const e of w.query(Transform)) {
    if (spawned.has(e) || e === player()) continue;
    const pr = w.get(e, Projectile);
    const t = w.get(e, Transform)!;
    if (pr) {
      throws.push({ id: e, item: pr.item, floor: t.floor, x0: pr.x0 / UNITS, y0: pr.y0 / UNITS, x1: pr.x1 / UNITS, y1: pr.y1 / UNITS, u: Math.min(1, pr.t / Math.max(1, pr.n)) });
    } else if (THROWABLES.has(w.get(e, Pickup)?.item ?? "")) coins.push({ id: e, x: t.x, y: t.y, floor: t.floor ?? floor, rot: 0, sprite: "coin.basic" });
  }
  return { throws, coins };
}

// Game speed assist (UI-16): the wall-clock length of a tick grows; the sim and its ticks stay as they are.
let stepper = new FixedStepper(50);
let stepSpeed = 1;
function setGameSpeed(v: number): void {
  if (v === stepSpeed) return;
  stepSpeed = v;
  stepper = new FixedStepper(50 / v);
}

// ---------- photo mode (owner, art critic round 3 Q4) ----------
// F2 freezes the run, hides every HUD box and frees the camera: WASD or the arrows pan, the wheel zooms. F2 again
// returns to play exactly where it stopped.
const PHOTO_KEY = CLIENT_BINDINGS.photo.keys[0] ?? "F2";
const PHOTO_PAN: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const PHOTO_TILES_S = 8;
let photo: { x: number; y: number; zoom: number; wasPaused: boolean } | undefined;
const photoKeys = new Set<string>();
function togglePhoto(at?: { x: number; y: number; zoom?: number }): void {
  if (photo) {
    paused = photo.wasPaused;
    photo = undefined;
    photoKeys.clear();
    document.body.classList.remove("photo");
    return;
  }
  const c = rig.camera;
  if (!c && !at) return;
  photo = { x: at?.x ?? c!.x, y: at?.y ?? c!.y, zoom: at?.zoom ?? 1, wasPaused: paused };
  paused = true;
  document.body.classList.add("photo");
}
function photoCamera(dt: number, vp: { w: number; h: number }): { x: number; y: number; zoom: number } {
  const p = photo!;
  let dx = 0;
  let dy = 0;
  for (const k of photoKeys) {
    const d = PHOTO_PAN[k];
    if (d) (dx += d[0]), (dy += d[1]);
  }
  p.x += (dx * PHOTO_TILES_S * dt) / p.zoom;
  p.y += (dy * PHOTO_TILES_S * dt) / p.zoom;
  return { x: p.x, y: p.y, zoom: playZoom(vp.h) * p.zoom };
}

// One staged hero scene per chapter (packs/art/feel/hero.json): ?hero=<id> runs its steps once the briefing closes, then
// opens photo mode on its camera.
// until: run the sim to that tick (a clock level's moment, e.g. tick 4000 = 04:00 in Records Vault).
type HeroStep = { place: [number, number] } | { use: string } | { crouch: boolean } | { face: [number, number] } | { wait: number } | { until: number };
interface HeroScene {
  level: string;
  steps: HeroStep[];
  camera: { x: number; y: number; zoom: number };
}
function stageHero(id: string, scene?: HeroScene): boolean {
  const h = scene ?? (JSON.parse(heroScenesJson) as Record<string, HeroScene | string>)[id];
  if (!h || typeof h === "string" || !demo) return false;
  const w = world();
  let crouch = false;
  for (const st of h.steps) {
    const t = w.get(player(), Transform);
    if ("place" in st && t) Object.assign(t, { x: st.place[0], y: st.place[1] });
    else if ("use" in st) runScript(demo.session, [{ use: st.use }]);
    else if ("face" in st) runScript(demo.session, [{ face: st.face }]);
    else if ("wait" in st) runScript(demo.session, [{ wait: st.wait, ...(crouch ? { mode: "crouch" as const } : {}) }]);
    else if ("until" in st && st.until > w.tick) runScript(demo.session, [{ wait: st.until - w.tick, ...(crouch ? { mode: "crouch" as const } : {}) }]);
    else if ("crouch" in st) {
      crouch = st.crouch;
      const s = w.get(player(), Stance);
      if (s) s.crouched = st.crouch;
    }
  }
  pumpEvents();
  // The staged ticks ran without frames, so anyone in view now would start his fade-in on the frozen clock and stay
  // invisible: seen a second ago, he is fully shown.
  const now = w.tick / 20;
  pv.update(w, player(), [], now - 1);
  pv.update(w, player(), [], now);
  if (photo) togglePhoto();
  togglePhoto(h.camera);
  return true;
}

// ---------- catch replay (owner Q3, UI-12) ----------
// The last frames as drawn, kept as views: replaying them needs no second sim and cannot disturb the run or the
// rewinder's log, where re-simulating from the trailing run would need up to 15 s of catch-up per showing.
const REPLAY_MS = 1500;
interface ReplayFrame {
  at: number;
  entities: EntityView[];
  detect: ReturnType<typeof detectView>;
  visible: ReadonlySet<EntityId>;
  ghosts: ReturnType<PlayerView["ghostViews"]>;
  peek: NonNullable<ReturnType<typeof peekViewOf>>[];
  throws: ThrowView[];
  camera: NonNullable<typeof rig.camera>;
  tick: number;
}
let replay: ReplayFrame[] = [];
let replayFrom = 0;
function replayFrame(now: number): ReplayFrame | undefined {
  const last = replay[replay.length - 1];
  if (!last || !replayFrom) return undefined;
  if (reducedMotion) return last;
  const start = last.at - REPLAY_MS;
  // Half speed, then a short hold on the catch before it loops.
  const loop = REPLAY_MS * 2 + 900;
  const t = Math.min(REPLAY_MS, (((now - replayFrom) % loop) / 2));
  let f = replay[0]!;
  for (const r of replay) if (r.at <= start + t) f = r;
  return f;
}
function topStage(): string | undefined {
  const order = ["unaware", "curious", "suspicious", "alerting", "spotted"];
  let top = -1;
  for (const st of npcStage.values()) top = Math.max(top, order.indexOf(st));
  return top < 0 ? undefined : order[top];
}
// No DOM card may cover the player (art critic round 3): a card over his screen spot moves to the other end.
function dodgePlayer(id: string, at: { x: number; y: number } | undefined): void {
  const el = $(id);
  if (!at || el.style.display === "none" || el.style.display === "") return el.classList.remove("dodge");
  const r = el.getBoundingClientRect();
  const pad = 40;
  const over = at.x > r.left - pad && at.x < r.right + pad && at.y > r.top - pad && at.y < r.bottom + pad;
  if (over) el.classList.add("dodge");
  else if (el.classList.contains("dodge") && at.y > innerHeight * 0.6) el.classList.remove("dodge");
}
let keysAllowed = true;

const t0 = performance.now();
let last = t0;

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  const { steps, alpha } = stepper.advance(now - last);
  last = now;
  requestAnimationFrame(frame);
  input.poll();
  if (!demo || !active) {
    // Keeps the pressed-key edges current, so the key that closed a menu is not a fresh press in game.
    readInput();
    return;
  }
  const s = demo.session;
  renderHints();
  if (rewindHoldUntil && now >= rewindHoldUntil) endRewindBeat();
  for (let i = 0; i < steps; i++) {
    readInput();
    // A key may have restarted the run (new session) or left it (none); this frame belongs to the old one.
    if (demo?.session !== s) return;
    if (paused || ended || shell.isOpen || rewindHoldUntil || caughtAt >= 0) continue;
    for (const e of s.world.query(Transform)) {
      const t = s.world.get(e, Transform)!;
      prevPos.set(e, { x: t.x, y: t.y, rot: t.rot });
    }
    s.sched.step();
    pumpEvents();
  }
  rewinder?.pump();
  if (!ended && caughtAt < 0 && !shell.isOpen && !paused) {
    idleChatter();
    radioTick();
  }
  // The sim froze at the catch; the renderer closes the iris on the player, then the card comes up.
  if (caughtAt >= 0 && !ended && now - caughtAt > (CAUGHT_FX.freezeS + CAUGHT_FX.closeS) * 1000) {
    ended = "caught";
    replayFrom = now;
    showCaught();
  }
  if (captionUntil && now > captionUntil) {
    $("caption").style.display = "none";
    captionUntil = 0;
  }

  const w = s.world;
  const floor = s.map.floors[0]!.id;
  const lerp = (e: EntityId, x: number, y: number) => {
    const p = prevPos.get(e);
    return p && !paused && !ended ? { x: p.x + (x - p.x) * alpha, y: p.y + (y - p.y) * alpha } : { x, y };
  };
  // Headings change in whole steps per tick; drawing the in-between angle keeps turning smooth at any frame rate.
  const lerpRot = (e: EntityId, rot: number) => {
    const p = prevPos.get(e);
    if (!p || paused || ended) return rot;
    const d = ((((rot - p.rot) % 360) + 540) % 360) - 180;
    // A reversal in one tick snaps: easing it drew a figure facing sideways mid-run (critic A5).
    if (Math.abs(d) > 120) return alpha < 0.5 ? p.rot : rot;
    return p.rot + d * alpha;
  };
  const detect = detectView(w, detection, s.map, { floor, player: s.player, lightField });
  if (detect.hud) trackNearMiss(detect.hud.meter);
  if (detect.hud && caughtAt < 0) lastBand = detect.hud.band as typeof lastBand;
  const full = new Set(detect.observers.filter((o) => o.meter >= 1).map((o) => o.id));
  const half = new Set(detect.observers.filter((o) => o.meter >= 0.34 && o.meter < 1).map((o) => o.id));
  const entities: EntityView[] = [];
  const countdowns = clockCountdowns(w);
  for (const e of spawned) {
    if (!w.isAlive(e)) continue;
    if (w.has(e, Hidden) || w.get(e, Body)?.hidden) continue;
    const v = entityView(w, e, infos.get(e));
    if (!v) continue;
    if (v.active === false && !v.edge && !w.has(e, Role)) v.alpha = 0.45;
    const cd = countdowns.get(e);
    if (cd !== undefined) v.countdown = cd;
    const dx = stackDx.get(e);
    if (dx) v.x += dx;
    if (w.has(e, Role)) {
      const p = lerp(e, v.x, v.y);
      v.x = p.x;
      v.y = p.y;
      v.rot = lerpRot(e, v.rot);
      const h = w.get(e, Health)?.state;
      if (h === "knockedOut") {
        v.state = "ko";
        const hp = w.get(e, Health);
        if (hp && hp.koTicks > 0 && hp.wakeIn > 0) v.wake = Math.min(1, hp.wakeIn / hp.koTicks);
      }
      else if (h === "dead") v.state = "dead";
      else if (full.has(e)) v.state = "alert";
      else if (half.has(e)) v.state = "suspicious";
    }
    entities.push(v);
  }
  // A dragged body trails its carrier on a rope (critic A7); the sim keeps it on the carrier's spot.
  const carried = w.get(s.player, Carrying)?.body;
  const ptc = w.get(s.player, Transform);
  if (carried !== undefined && ptc) {
    const v = entities.find((x) => x.id === carried);
    const p = lerp(s.player, ptc.x, ptc.y);
    if (v) v.carrier = { x: p.x, y: p.y, rot: lerpRot(s.player, ptc.rot) };
  }
  entities.push(...departed.update(entities, (v) => !!v.sprite && !!art.entries.get(v.sprite)?.tags.includes("vehicle") && art.entries.get(v.sprite)?.category === "prop", (now - t0) / 1000));
  const flying = throwViews(w, floor);
  entities.push(...flying.coins);
  const pt = w.get(s.player, Transform);
  let focus = { x: s.map.size.w / 2, y: s.map.size.h / 2 };
  if (pt) {
    const p = lerp(s.player, pt.x, pt.y);
    focus = p;
    const crouched = !!w.get(s.player, Stance)?.crouched;
    const hidden = w.has(s.player, Hidden);
    const dark = detect.hud?.band === "dark";
    if (!hidden) {
      entities.push({
        id: PLAYER_VIEW,
        x: p.x,
        y: p.y,
        floor,
        rot: lerpRot(s.player, pt.rot),
        sprite: "player.basic",
        light: playerGlow,
        // Critic A3: hidden reads as a dark, desaturated figure; crouched in the dark as an outline only.
        ...(crouched ? { state: dark ? "hiddenCrouch" : "crouch" } : dark ? { state: "hidden" } : {}),
        ...takedownHold(w),
      });
    }
  }
  const cursor = !usingPad() && Number.isFinite(mouse.x) ? screenToWorld(mouse.x, mouse.y) : undefined;
  const aim = padStick && pt ? { x: focus.x + padStick.x * PAD_AIM_TILES, y: focus.y + padStick.y * PAD_AIM_TILES } : cursor;
  // Safe area (critic round 1 F8): the clamp uses a viewport shrunk by the HUD bands, so at a map edge the camera
  // pulls the edge in past the panels instead of parking rooms, labels or the player under them.
  const vpReal = renderer.viewport();
  const safe = safeRect();
  const band = Math.max(0, safe.t, vpReal.h - safe.b);
  rig.zoom = playZoom(vpReal.h);
  // Critic A19: the clamp uses the real screen, so panels sit over the dark outside the map; the camera is pushed only
  // when the player would end up under a panel.
  // Holding Tab eases the camera out to the whole level (gameplay critic); the UX map overlay draws on top.
  const camOpts = { ...(aim && !tabHeld ? { aim } : {}), reducedMotion, overview: tabHeld && !ended };
  const camera = photo ? photoCamera(dt, vpReal) : band > 0 && !camOpts.overview ? keepInSafe(rig.update(focus, dt, s.map.size, vpReal, camOpts), vpReal, focus, { l: safe.l, t: safe.t + 24, r: safe.r, b: safe.b - 24 }) : rig.update(focus, dt, s.map.size, vpReal, camOpts);
  updatePins();
  document.body.classList.toggle("tab-view", tabHeld && !ended);
  const peekView = lastPeek ? peekViewOf(lastPeek, w.tick, 20, alpha) : undefined;
  const peeks = peekView ? [peekView] : [];
  // What the player can see (owner decision B): characters behind closed doors and walls are dropped with their cones
  // and arcs and leave a fading ghost; the HUD meter above was computed from every observer first.
  // Tick plus the frame's fraction: a game clock that stops on pause, smooth enough for the fades.
  visibleNow = pv.update(w, s.player, peeks, (w.tick + alpha) / 20);
  for (const e of visibleNow) everSeen.add(e);
  const isChar = (id: EntityId) => id >= 0 && isCharacter(w, id, s.player);
  const seen = applyPlayerView(entities, detect, visibleNow, isChar);
  // Hard is dark (owner): no heard steps and no last-seen ghosts. Footprints stay up 1.6 s (art critic round 3 AI-12).
  const darkMode = difficulty === "hard";
  const ghosts = darkMode ? [] : pv.ghostViews(w.tick, (id) => infos.get(id)?.sprite);
  const heard = darkMode ? [] : pv.heardViews(1.6);
  const torches = hiddenTorches(w, floor);
  if (caughtAt < 0 && !ended && !shell.isOpen) {
    replay.push({ at: now, entities, detect, visible: new Set(visibleNow), ghosts, peek: peeks, throws: flying.throws, camera: { ...camera }, tick: w.tick });
    while (replay.length > 2 && now - replay[0]!.at > REPLAY_MS + 200) replay.shift();
  }
  const rp = ended === "caught" ? replayFrame(now) : undefined;
  if (rp) {
    // The caught card replays the catch at half speed with the catcher always drawn, cone and all (owner Q3, UI-12).
    const vis = new Set(rp.visible);
    if (caughtBy !== undefined) vis.add(caughtBy);
    const r = applyPlayerView(rp.entities, rp.detect, vis, isChar);
    const vp = renderer.viewport();
    renderer.draw({
      view: { tick: rp.tick, map: s.map, floor, entities: r.entities, detect: r.detect && withoutHud(r.detect), ghosts: rp.ghosts, heard: [], peek: rp.peek, mission: missionView, throws: rp.throws },
      // Lifted to the top part of the screen, clear of the card (as the iris is).
      camera: { ...rp.camera, y: rp.camera.y + vp.h / 6 / rp.camera.zoom },
      alpha: 1,
      time: (now - t0) / 1000,
      overlays: [],
      reducedMotion,
      textScale,
    });
  } else {
    renderer.draw({
      view: { tick: w.tick, map: s.map, floor, entities: seen.entities, detect: (shell.isOpen || tabHeld) && seen.detect ? withoutHud(seen.detect) : seen.detect, ghosts, heard, peek: peeks, mission: missionView, throws: flying.throws, torches, clockLights: clockLights.views((now - t0) / 1000) },
      camera,
      alpha,
      time: (now - t0) / 1000,
      overlays: photo ? [] : [pinOverlay, lkpOverlay],
      reducedMotion,
      textScale,
      ...(photo ? { photo: true } : {}),
      ...(caughtAt >= 0 && caughtPos ? { caught: { ...caughtPos, age: (now - caughtAt) / 1000 } } : {}),
    });
  }
  $("replay-tag").style.display = rp ? "block" : "none";
  // The replay tag takes the top centre; the clock strip comes back with the run.
  $("clock-strip").style.visibility = rp ? "hidden" : "";
  // Guards checking a noise raise no meter, so the count comes from their behaviour state (critic round 2 U11); it
  // lives in the alarm strip now, with the tier, its clock and who is after you.
  updateAlarm();
  renderAlarm();
  renderClockStrip();
  renderPinArrow();
  const promptNow = shell.isOpen ? undefined : currentPrompt();
  const playerAt = pt ? worldToScreen(camera, vpReal, lerp(s.player, pt.x, pt.y)) : undefined;
  renderPrompt(promptNow, playerAt);
  // At most four text groups at once (UI-25): objective, prompt, the alarm when not calm, caption, then a toast or
  // card, a tip, the room tag, the keys strip. What misses the cut waits.
  const shown = (id: string) => $(id).style.display !== "none" && $(id).style.display !== "";
  const floatUp = !!document.querySelector(".gl-float .toast, .gl-float .side-card");
  const wanted: [string, boolean][] = [
    ["objective", true],
    ["prompt", !!promptNow],
    ["alarm", alarmNow.tier !== "calm" || !!alarmNow.note],
    // The facility clock is the lesson on a clock level, so it outranks captions and tips.
    ["clock", clockShown !== ""],
    ["caption", shown("caption")],
    ["float", floatUp],
    ["tip", !!tipUntil],
    ["room", !!roomTagUntil],
    ["keys", true],
  ];
  const budget = textBudget(wanted);
  keysAllowed = budget.has("keys") || keysPinned;
  const groupsNoTip = wanted.filter(([id, on]) => on && id !== "tip" && id !== "room" && id !== "keys").length;
  tipOk = tipAllowed({ stage: topStage(), alarm: alarmNow.tier, overlay: shell.isOpen, tabHeld, movedAgoMs: movedAt ? now - movedAt : Infinity, textGroups: groupsNoTip, hunted: !calmNow });
  if (!shell.isOpen) updateTips(now, promptNow, detect.hud?.band);
  dodgePlayer("tip", playerAt);
  renderRoomTag(now, budget.has("room") || !roomTagUntil);
  renderSpotRing(now, playerAt);
  renderCarry(w.has(s.player, Carrying));
  placeBubbles(now, (e) => {
    // A bubble over a guard the player cannot see would give him away; the caption line still names the sound.
    const t = w.isAlive(e) && visibleNow.has(e) ? w.get(e, Transform) : undefined;
    return t && lerp(e, t.x, t.y);
  });
}

// ---------- shell (title, level select, settings, pause) ----------
const shell = mountShell(document.body, {
  catalog: buildCatalog(),
  bindings: DEFAULT_BINDINGS,
  actions: ACTIONS.map((a) => ({ id: a.id, label: a.label })),
  controls: CONTROL_ROWS,
  version: "0.14",
  // Save stamps; the shell package itself stays free of wall-clock reads.
  now: () => new Date().toISOString(),
  backdropMap: JSON.parse(harbourBJson),
});

function applySettings(st: Settings): void {
  audioSettings = { master: st.audio.master, music: st.audio.music, sfx: st.audio.sfx, muted: st.audio.muted, headphones: st.audio.headphones, approachCue: st.audio.approachCue };
  sound?.settings(audioSettings);
  menuAudio?.settings(audioSettings);
  muted = st.audio.muted;
  if (crouchToggle !== (st.access.crouchMode === "toggle") || runToggle !== (st.access.runMode === "toggle") || sneakToggle !== (st.access.sneakMode === "toggle")) {
    crouchToggle = st.access.crouchMode === "toggle";
    runToggle = st.access.runMode === "toggle";
    sneakToggle = st.access.sneakMode === "toggle";
    crouchOn = false;
    runOn = false;
    sneakOn = false;
    bindingsNow = moveBindings();
  }
  subtitles = st.access.subtitles;
  soundCaptions = st.access.soundCaptions;
  if (!subtitles && !soundCaptions) $("caption").style.display = "none";
  reducedMotion = systemReducedMotion || st.access.reducedMotion;
  textScale = st.access.textScale || 1;
  useArt(withPalette(baseArt, st.access.detectPalette));
  showAllSetting = q.has("showall") || st.access.showAllGuards;
  setGameSpeed(st.assist.gameSpeed);
  if (active && isAssisted(st.assist)) assistUsed = true;
  pv.showAll = showAllWanted();
  document.documentElement.style.setProperty("--text-scale", String(st.access.textScale));
}

function stopMoving(): void {
  lastMove = undefined;
}

try {
  applySettings(shell.settings);
  shell.on("settings", applySettings);
  shell.on("play", (e) => boot(e.levelId));
  shell.on("continue", (e) => boot(e.levelId));
  shell.on("restart", (e) => boot(e.levelId ?? level.id));
  shell.on("quit", () => leaveLevel());
  shell.on("rewind", () => rewind());
  // Clocks that count play time start when the briefing closes, not while it is read.
  shell.on("begin", () => {
    keysUntil = performance.now() + KEYS_OPEN_MS;
    swallowHeld = true;
    showHandoff();
    const hero = q.get("hero");
    if (hero) setTimeout(() => stageHero(hero), 300);
  });
  // ?level=<id> skips the menus and starts that level (any level with a map, locked or not).
  const direct = q.get("level");
  if (direct && direct in LEVEL_SOURCES) {
    shell.hide();
    boot(direct);
  } else if (coldOpen(shell.save) && !q.has("harness")) {
    // First launch: straight into the prologue's dossier; the title waits until after it (owner, critic round 3 Q7).
    shell.markIntroSeen();
    boot("harbour-4");
  }
  shell.on("close", () => (swallowHeld = true));
  // Sound under the menus: a run's mix goes muffled and its clock stops while a card is up; outside a level the
  // night bed plays. The shell's sound event carries every menu cue (move, confirm, back, stamp, tally).
  shell.on("open", () => {
    if (active) sound?.pause(true);
    else menuAudio?.bed(true);
  });
  shell.on("sound", (e) => (active ? sound : menuAudio)?.ui(e.id));
  shell.on("close", () => {
    sound?.pause(false);
    if (active) menuAudio?.bed(false);
  });
  if (!active && shell.isOpen) menuAudio?.bed(true);
  requestAnimationFrame(frame);
} catch (e) {
  $("fatal").textContent = e instanceof Error ? e.message : String(e);
  throw e;
}

// Hook for the screenshot harness (dev server, or ?harness on a build): read state and stage a scene.
if (dev || q.has("harness")) {
  (window as unknown as { __demo: unknown }).__demo = {
    get session() {
      return demo!.session;
    },
    get mission() {
      return demo!.mission;
    },
    restart: () => boot(level.id),
    play: (id: string) => {
      shell.hide();
      boot(id);
    },
    shell,
    get sound() {
      return sound;
    },
    place(x: number, y: number) {
      const t = world().get(player(), Transform);
      if (t) Object.assign(t, { x, y });
    },
    pos(name?: string) {
      const e = name ? demo!.session.byName(name) : player();
      const t = e === undefined ? undefined : world().get(e, Transform);
      return t ? { x: t.x, y: t.y, rot: t.rot } : undefined;
    },
    screen(x: number, y: number) {
      const cam = rig.camera;
      return cam ? worldToScreen(cam, renderer.viewport(), { x, y }) : undefined;
    },
    ended: () => ended,
    // Runs a headless play script on the live run through the logged command path, then lets the page see its events.
    script(steps: PlayStep[]) {
      const r = runScript(demo!.session, steps);
      pumpEvents();
      rewinder?.pump(Infinity);
      return r;
    },
    rewinds: () => rewinder?.rewinds,
    difficulty: () => difficulty,
    hero: (id: string) => stageHero(id),
    // Hero tuning: the same staging from steps given here instead of hero.json.
    heroTry: (scene: unknown) => stageHero("try", scene as HeroScene),
    photo: (on: boolean) => on !== !!photo && togglePhoto(),
    // The live art pack, so a perf probe can drop layers from art.order and time what is left.
    art: () => art,
    // Stops the clock without the pause card, so a screenshot shows the moment it was taken at.
    freeze(on: boolean) {
      paused = on;
    },
    action: () => world().get(player(), ActorAction)?.current ?? "",
    visible: () => [...visibleNow],
    hud: () => hudRects(),
    ghosts: () => pv.ghostViews(world().tick, () => undefined).map((g) => g.id),
    heard: () => pv.heardViews().length,
    alphaOf: (id: EntityId) => (visibleNow as { alpha?: Map<EntityId, number> }).alpha?.get(id),
    prompt: () => {
      const p = currentPrompt();
      return p && { name: p.name, primary: p.primary?.verb, secondary: p.secondary?.verb };
    },
  };
}
