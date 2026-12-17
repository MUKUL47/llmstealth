import { startDemo, DEMO_VERB_TICKS, RunRewind, type Demo, type DemoData } from "@llmstealth/headless/demo";
import { mergeLevel, wireLevel, type LevelDef, type LevelSources } from "@llmstealth/headless/level";
import { mountShell, storyCatalog, storyChatter, storyDocument, storyLevel, type Catalog, type CaughtCause, type Difficulty, type Settings, type StoryLevel } from "@llmstealth/shell";
import { attachEventChecks } from "@llmstealth/plugins";
import { ACTIONS, BrowserInput, DEFAULT_BINDINGS, glyphId, moveIntent, steerIntent, type MovePayload } from "@llmstealth/input";
import { ActorAction, CANCEL_COMMAND, DEFAULT_ACTIONS_CONFIG, INTERACT_ACTION, PEEK_ACTION, Stance, centreOf, degToVec, inReach } from "@llmstealth/actions";
import { Body, Carrying, combatOptions, mergeCombatConfig, type CombatOption } from "@llmstealth/combat";
import { Health, Interactable, Inventory, Lockable, Pickup, Role, Solid, Transform, lookupOf } from "@llmstealth/gameplay-base";
import { Hidden } from "@llmstealth/world-rules";
import { Projectile } from "@llmstealth/distractions";
import { FixedStepper, LightFieldCache, PlayerView, applyPlayerView, degOf, detectView, entityView, isCharacter, peekViewOf, stickDeg, turnToward, viewInfoOf, type ViewInfo } from "@llmstealth/client";
import { CameraRig, Canvas2DRenderer, cameraTransform, interactClass, withPalette, worldToScreen, type Canvas2DOverlay, type EntityView, type MissionView } from "@llmstealth/render-canvas2d";
import type { EntityId, EventBus, GameEvent } from "@llmstealth/core";
import type { DetectionConfig } from "@llmstealth/senses";
import pluginsJson from "../../../config/plugins.json?raw";
import harbourJson from "../../../maps/harbour-4.json?raw";
import harbourBJson from "../../../maps/harbour-4b.json?raw";
import c1l1Map from "../../../maps/c1-l1.json?raw";
import c1l2Map from "../../../maps/c1-l2.json?raw";
import c1l1Design from "../../../tools/maps/c1-l1.design.json?raw";
import c1l2Design from "../../../tools/maps/c1-l2.design.json?raw";
import shapesMap from "../../../maps/shapes-demo.json?raw";
import storyManifestJson from "../../../../content/story/manifest.json?raw";
import detectionJson from "../../../../content/design/detection.json?raw";
import distractionsJson from "../../../../content/design/distractions.json?raw";
import scoringJson from "../../../../content/design/scoring.json?raw";
import missionJson from "../../../../content/story/missions/harbour-4.json?raw";
import stringsJson from "../../../../content/story/strings/en.json?raw";
import docsJson from "../../../../content/story/documents.json?raw";
import verbsJson from "../../../../packs/ui/data/verbs.json?raw";
import { loadArtPack } from "./art.js";
// The HUD's CSS colours (--c-hud-*) come from the art pack.
import "../../../../packs/art/tokens.css";
import { createAudio, type GameAudio, type Settings as AudioSettings, type SoundsData } from "@llmstealth/audio";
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
  "harbour-4": () => ({ id: "harbour-4", map: JSON.parse(harbourJson), mission: JSON.parse(missionJson) }),
  "c1-l1": () => ({ id: "c1-l1", map: JSON.parse(c1l1Map), story: storyLevelFile("c1-l1"), design: JSON.parse(c1l1Design) }),
  "c1-l2": () => ({ id: "c1-l2", map: JSON.parse(c1l2Map), story: storyLevelFile("c1-l2"), design: JSON.parse(c1l2Design) }),
  "shapes-demo": () => ({ id: "shapes-demo", map: JSON.parse(shapesMap), mission: SHAPES_MISSION }),
  // Lights-out proposal for the prologue: its own map, the harbour-4 mission and story.
  "harbour-4b": () => ({ id: "harbour-4b", map: JSON.parse(harbourBJson), mission: JSON.parse(missionJson) }),
};

const DEMO_NEXT = "c1-l2";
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
  // Demo path (owner): the prologue as the tutorial, then Dead Hours first in its chapter; Open Plan stays an extra.
  for (const ch of cat.chapters) {
    const next = ch.levels.find((l) => l.id === DEMO_NEXT);
    if (next) ch.levels = [next, ...ch.levels.filter((l) => l !== next)];
    const h4 = ch.levels.find((l) => l.id === "harbour-4");
    if (h4) h4.unlocksLevels = [DEMO_NEXT, "c1-l1", "shapes-demo"];
  }
  const shapes = { id: "shapes-demo", chapterId: "x", title: SHAPES_MISSION.title, location: SHAPES_MISSION.location, ref: "", goals: [], unlocksLevels: [], unlocksGadgets: [], playable: true };
  const h4 = storyOf("harbour-4");
  const h4b = { id: "harbour-4b", chapterId: "x", title: "Prologue B (lights-out proposal)", location: h4?.location ?? "", ref: h4?.ref ?? "", goals: [], unlocksLevels: [], unlocksGadgets: [], playable: true };
  type Row = Catalog["chapters"][number]["levels"][number];
  cat.chapters.push({ id: "x", title: "Extras", task: "Test rooms and proposals, not part of the story.", levels: [h4b as unknown as Row, shapes as unknown as Row] });
  return cat;
}

// ---------- story (briefing, documents, debrief, caught card, named chatter) ----------
const docs = JSON.parse(docsJson) as unknown;
const characters = Object.values(import.meta.glob("../../../../content/story/characters/*.json", { eager: true, import: "default" }));
const pools = Object.values(import.meta.glob("../../../../content/story/chatter/*.json", { eager: true, import: "default" }));
const STORY: Record<string, StoryLevel> = {};
// Levels that play another level's story (same mission ids, briefing, documents and cast).
const STORY_OF: Record<string, string> = { "harbour-4b": "harbour-4" };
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
Object.assign(VERB_LABEL, { jam: "Jam", drop: "Put down", hide_body: "Hide body", pick_up: "Take", use: "Use" });
const label = (verb: string) => VERB_LABEL[verb] ?? verb.charAt(0).toUpperCase() + verb.slice(1).replace(/_/g, " ");
// Verbs whose key must stay down until they finish (release cancels): the take-downs.
const HOLD = new Set(["subdue", "kill"]);
const combatCfg = mergeCombatConfig();
const dev = import.meta.env.DEV;

// ---------- session ----------
// Undefined until the player picks a level in the shell.
let demo: Demo | undefined;
// False while the shell shows a menu other than pause (title, level select): nothing steps or draws.
let active = false;
let infos = new Map<EntityId, ViewInfo>();
let spawned = new Set<EntityId>();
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
  // Each call is a fresh, identical start: the rewinder replays its command log onto these.
  const start = (): Demo => {
    const r = startDemo({ ...baseData, mission: m.level.mission, parTimeSeconds: m.level.parTimeSeconds, difficulty }, m.level.map, seed);
    if (!r.ok) return fail(r.errors);
    const wired = wireLevel(r.demo.session, m.level);
    if (wired.length > 0) return fail(wired);
    return r.demo;
  };
  rewinder = difficulty === "hard" ? undefined : new RunRewind(start);
  level = m.level;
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
  crouchOn = false;
  stackDx = stackOffsets(s);
  exitIds = undefined;
  keysUntil = performance.now() + KEYS_OPEN_MS;
  attachRun();
  // Its key is lights and doors only, so a new map needs a new cache.
  lightField = new LightFieldCache();
  // The sim holds while the shell is open, so the briefing keeps the level paused until "begin".
  story = storyOf(levelId);
  if (story) shell.brief({ levelId, story, map: m.level.map });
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
  heldPrompt = undefined;
  pv.reset();
  caughtWhy = { sightAt: new Map(), spotBy: new Set(), heardBy: new Set(), camera: -1, alarm: -1, body: -1 };
  npcState.clear();
  nextChatter = 0;
  clearBubbles();
  // Dev only: wrong payloads, unknown events and undeclared emitters go to the console; production skips the checks.
  checks?.detach();
  checks = dev ? attachEventChecks(s.sched.bus, demo!.plugins, "dev") : undefined;
  // One sound engine per run, on this run's bus only; a restart or rewind disposes it first, so no cue plays twice.
  sound?.dispose();
  sound = startSound(s.sched.bus);
  renderObjectives();
}

function rewind(): void {
  if (!rewinder || ended !== "caught" || caughtTick < 0) return;
  demo = rewinder.rewindFromCaught(caughtTick);
  // The replay's events were already shown once; only new ones from here on drive the HUD.
  seen = demo.session.events.length;
  attachRun();
  crouchOn = crouchToggle && !!world().get(player(), Stance)?.crouched;
  for (const id of ["caught", "caption", "toast", "prompt"]) $(id).style.display = "none";
  captionUntil = 0;
  rewindHoldUntil = performance.now() + 1000;
  document.body.classList.toggle("motion", !reducedMotion);
  document.body.classList.add("rewinding");
  $("rewind").style.display = "flex";
}

// Everything a run owns goes, so a restart is the same as a fresh load: the world, scheduler, bus and plugins are
// only reachable through `demo`, and the sound engine holds the AudioContext, loops, timer and page listeners.
function teardown(): void {
  rewinder = undefined;
  endRewindBeat();
  clearBubbles();
  sound?.dispose();
  sound = undefined;
  checks?.detach();
  checks = undefined;
  demo = undefined;
  ended = undefined;
  caughtAt = -1;
  prevPos.clear();
  infos = new Map();
  spawned = new Set();
  captionUntil = 0;
  for (const id of ["caught", "won", "caption", "toast", "prompt", "investigating", "pin-arrow", "overview"]) $(id).style.display = "none";
  overviewHtml = "";
  pinsNow = [];
  investigatingShown = -1;
}

function fail(errors: string[]): never {
  $("fatal").textContent = errors.join("\n");
  throw new Error(errors.join("\n"));
}

// Back to a menu: the run is dropped, the HUD hidden.
function leaveLevel(): void {
  active = false;
  teardown();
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
// The engine's timer can fire between a teardown and the next boot, so every callback tolerates no run.
function startSound(bus: EventBus): GameAudio {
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
      npcs: () => (demo ? world().query(Role).filter((e) => e !== player()) : []),
    },
    { settings: audioSettings, onCue: (c) => void (c.hearTiles > 0 && renderer.pushSoundRing({ ...c, reachTiles: c.hearTiles })) },
  );
}
let muted = false;

// ---------- input ----------
const input = new BrowserInput(window as never, navigator as never, () => DEFAULT_BINDINGS, $("stage") as never);
let prevDown = new Set<string>();
let lastMove: MovePayload | undefined;
let holding: { key: string; action: string } | undefined;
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
// Tab holds the where-to-go overview (the browser would move focus); F1 pins the controls strip open or shut.
const KEYS_OPEN_MS = 30_000;
let keysUntil = 0;
let keysPinned = false;
window.addEventListener("keydown", (e) => {
  if (!active || shell.isOpen) return;
  if (e.code === "Tab") {
    e.preventDefault();
    tabHeld = true;
  } else if (e.code === "F1") {
    e.preventDefault();
    keysPinned = !(keysPinned || performance.now() < keysUntil);
    keysUntil = 0;
  }
});
window.addEventListener("keyup", (e) => e.code === "Tab" && (tabHeld = false));
window.addEventListener("blur", () => (tabHeld = false));
// Holding the use key this long on a closed door peeks instead of opening (critic round 1 call 7).
const PEEK_HOLD_TICKS = 8;
let doorHold: { key: string; choice: Choice; ticks: number } | undefined;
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
const CONTROLS = {
  primary: ["KeyE", "Pad0"],
  secondary: ["KeyR", "Pad2"],
  cancel: ["KeyQ", "Pad1"],
  throw: ["KeyF", "KeyG", "Pad3"],
  pause: ["Escape", "KeyP", "Pad9"],
  mute: ["KeyM", "Pad8"],
  restart: ["Enter", "Pad0", "Pad9"],
  rewind: ["Backspace", "Pad4"],
} as const;
type Control = keyof typeof CONTROLS;
const RIGHT_STICK = { x: 2, y: 3, deadzone: 0.35 };
// Crouch and run are hold or toggle per the shell's settings. Toggle mode reads those inputs as presses, so the move
// intent is taken from bindings without them.
const padKeys = (ids: readonly number[] | undefined) => (ids ?? []).map((i) => `Pad${i}`);
const CROUCH_KEYS = [...(DEFAULT_BINDINGS.keys.crouch ?? []), ...padKeys(DEFAULT_BINDINGS.pad.crouch)];
const RUN_KEYS = [...(DEFAULT_BINDINGS.keys.run ?? []), ...padKeys(DEFAULT_BINDINGS.pad.run)];
let crouchToggle = false;
let runToggle = false;
let crouchOn = false;
let runOn = false;
function moveBindings() {
  const keys = { ...DEFAULT_BINDINGS.keys };
  const pad = { ...DEFAULT_BINDINGS.pad };
  if (crouchToggle) (keys.crouch = []), (pad.crouch = []);
  if (runToggle) (keys.run = []), (pad.run = []);
  return { ...DEFAULT_BINDINGS, keys, pad };
}
let bindingsNow = moveBindings();

const KEY_LABEL: Record<string, string> = { KeyE: "E", KeyR: "R", KeyQ: "Q", KeyF: "F", Escape: "Esc", KeyM: "M", Enter: "Enter", Backspace: "Backspace" };
// Shapes and positions only, never a console brand's letters (bindings.ts glyph ids).
const PAD_FACE: Record<string, [number, number]> = { "pad.face.top": [11, 4], "pad.face.right": [18, 11], "pad.face.bottom": [11, 18], "pad.face.left": [4, 11] };
const PAD_WORD: Record<string, string> = {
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
    let svg = '<svg viewBox="0 0 22 22" width="14" height="14" aria-hidden="true">';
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
  return `<span class="k">${esc(KEY_LABEL[k] ?? k)}</span>`;
}
let hintMode = "";
function renderHints(): void {
  const mode = usingPad() ? "pad" : "keys";
  const killUp = !!demo && active && currentPrompt()?.secondary?.verb === "kill";
  const open = keysPinned || performance.now() < keysUntil;
  const key = `${mode}|${crouchToggle}|${runToggle}|${killUp}|${open}`;
  if (key === hintMode) return;
  hintMode = key;
  const b = (s: string) => `<b>${s}</b>`;
  $("keys").classList.toggle("short", !open);
  $("keys").innerHTML = !open
    ? [`${b("F1")} controls`, `${b("Tab")} where to go`, ...(killUp ? [`${mode === "pad" ? glyph("secondary") : b("R")} kill (hold)`] : [])].join(" &middot; ")
    : mode === "pad"
      ? [
          `${b("L stick")} move`,
          `${b("R stick")} aim`,
          `${b("L bumper")} crouch${crouchToggle ? " (toggle)" : ""}`,
          `${b("R trigger")} run${runToggle ? " (toggle)" : ""}`,
          `${glyph("primary")} use / subdue (hold)`,
          ...(killUp ? [`${glyph("secondary")} kill (hold)`] : []),
          `${glyph("cancel")} cancel`,
          `${glyph("throw")} throw coin`,
          `${b("View")} mute`,
          `${b("Menu")} pause`,
        ].join(" &middot; ")
      : [
          `${b("WASD")} move`,
          `${b("Space / right mouse")} walk to cursor`,
          `${b("Mouse")} aim`,
          `${b("C")} crouch${crouchToggle ? " (toggle)" : ""}`,
          `${b("Shift")} run${runToggle ? " (toggle)" : ""}`,
          `${b("Alt")} sneak`,
          `${b("E")} use / subdue (hold) / peek at a door (hold)`,
          ...(killUp ? [`${b("R")} kill (hold)`] : []),
          `${b("Q")} cancel`,
          `${b("F")} throw coin`,
          `${b("M")} mute`,
          `${b("Tab")} where to go`,
          `${b("F1")} hide controls`,
          `${b("Esc")} pause`,
        ].join(" &middot; ");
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
    canRewind: !!rewinder,
  });
}

interface Choice {
  verb: string;
  // Command type and payload that run it.
  type: string;
  payload?: unknown;
  enabled: boolean;
  why?: string;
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

// A door offers open or close by its state, a hiding spot "step out" while inside; otherwise the target's verbs.
function interactChoices(target: EntityId): Choice[] {
  const w = world();
  const it = w.get(target, Interactable);
  if (!it) return [];
  const lock = w.get(target, Lockable);
  const sol = w.get(target, Solid);
  if (lock && sol?.shape === "edge") {
    const open = !sol.active;
    if (open) return [{ verb: "close", type: INTERACT_ACTION, payload: { verb: "close", target }, enabled: true }];
    // "open" on a locked door unlocks it first when the key is in the bag (world rules), so one key does both.
    const hasKey = (w.get(player(), Inventory)?.keys ?? []).includes(lock.key);
    if (!lock.locked) return [{ verb: "open", type: INTERACT_ACTION, payload: { verb: "open", target }, enabled: true }];
    return [{ verb: hasKey ? "unlock" : "open", type: INTERACT_ACTION, payload: { verb: "open", target }, enabled: hasKey, ...(hasKey ? {} : { why: "Locked" }) }];
  }
  if (w.has(player(), Hidden)) return [{ verb: "exit_hide", type: INTERACT_ACTION, payload: { verb: it.actions[0], target }, enabled: true }];
  const skip = new Set(["peek", "lock", "unlock", "search", "hack"]);
  return it.actions.filter((v) => !skip.has(v)).map((v) => ({ verb: v, type: INTERACT_ACTION, payload: { verb: v, target }, enabled: true }));
}

function combatChoice(o: CombatOption): Choice {
  if (o.verb === "hide" || o.verb === "drop") return { verb: o.verb === "hide" ? "hide_body" : "drop", type: "drop", payload: {}, enabled: true };
  return { verb: o.verb, type: o.verb, payload: { target: o.target }, enabled: true };
}

// F31: walking past a guard and a note flipped the use key between them every frame. A valid take-down locks the
// prompt to the guard; otherwise the prompt keeps its target this long after another candidate wins, unless that
// target leaves reach. Choices name their target, so E uses what the prompt shows.
const PROMPT_HOLD_MS = 250;
let heldPrompt: { target: EntityId; combat: boolean; at: number } | undefined;

function currentPrompt(): Prompt | undefined {
  const fresh = freshPrompt();
  const now = performance.now();
  const combat = !!fresh && !!world().get(fresh.target, Role) && fresh.primary?.type !== INTERACT_ACTION;
  if (fresh && (fresh.primary?.verb === "subdue" || fresh.target === heldPrompt?.target)) {
    heldPrompt = { target: fresh.target, combat, at: now };
    return fresh;
  }
  if (heldPrompt && now - heldPrompt.at < PROMPT_HOLD_MS) {
    const kept = heldPrompt.combat ? heldTakedown(heldPrompt.target) : interactPrompt(heldPrompt.target);
    if (kept) return kept;
  }
  heldPrompt = fresh ? { target: fresh.target, combat, at: now } : undefined;
  return fresh;
}

// A guard that just stopped being a valid take-down (turned, or the player drifted out of the back arc) but is still
// within reach: the prompt stays on them, greyed with the reason, instead of jumping to a note behind them.
function heldTakedown(guard: EntityId): Prompt | undefined {
  const w = world();
  const g = w.isAlive(guard) ? w.get(guard, Transform) : undefined;
  const pt = w.get(player(), Transform);
  if (!g || !pt || g.floor !== pt.floor || w.get(guard, Health)?.state !== "alive" || w.has(player(), Carrying)) return undefined;
  if (Math.hypot(g.x - pt.x, g.y - pt.y) * UNITS > combatCfg.takedown.reach) return undefined;
  return { target: guard, name: nameOf(guard), primary: { verb: "subdue", type: "subdue", payload: { target: guard }, enabled: false, why: "Get behind them" } };
}

function interactPrompt(t: EntityId): Prompt | undefined {
  const w = world();
  const it = w.isAlive(t) ? w.get(t, Interactable) : undefined;
  if (!it || !it.enabled || !inReach(w, player(), t, it)) return undefined;
  const choices = interactChoices(t);
  if (choices.length === 0) return undefined;
  return { target: t, name: nameOf(t) || "Item", primary: choices[0], ...(choices[1] ? { secondary: choices[1] } : {}) };
}

function freshPrompt(): Prompt | undefined {
  const w = world();
  const p = player();
  if (!w.isAlive(p)) return undefined;
  const opts = combatOptions(w, p, combatCfg);
  if (opts.length > 0) {
    const first = opts[0]!;
    const sub = opts.find((o) => o.verb === "kill" && o.target === first.target);
    const carrying = w.has(p, Carrying);
    return { target: first.target, name: carrying ? (first.verb === "hide" ? nameOf(first.target) : "Body") : nameOf(first.target), primary: combatChoice(first), ...(sub && first.verb === "subdue" ? { secondary: combatChoice(sub) } : {}) };
  }
  const t = w.get(p, ActorAction)?.promptTarget ?? 0;
  return t === 0 ? undefined : interactPrompt(t);
}

function ticksOf(action: string, verb: string): number {
  if (action === INTERACT_ACTION) return DEMO_VERB_TICKS[verb] ?? DEFAULT_ACTIONS_CONFIG.interact.ticks[verb] ?? DEFAULT_ACTIONS_CONFIG.interact.defaultTicks;
  if (action === "subdue" || action === "kill") return combatCfg.takedown[action].holdTicks;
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
  if (!inv?.items.includes("coin")) return toast("No coin left. Pick it up again where it landed.");
  demo!.session.command("throw", { x: Math.round(aim.x * 256), y: Math.round(aim.y * 256) });
}

// A closed door that lists the peek verb; open doors are doorways and need no peek.
function canPeek(p: Prompt): boolean {
  const w = world();
  const sol = w.get(p.target, Solid);
  return !!sol?.active && sol.shape === "edge" && !!w.get(p.target, Interactable)?.actions.includes(DEFAULT_ACTIONS_CONFIG.peek.verb);
}

function run(c: Choice | undefined, key: string): void {
  if (!c) return;
  if (!c.enabled) return toast(c.why ?? "Not now");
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
  // No game input while a menu is open; the shell takes the keys.
  if (shell.isOpen || !active) return;
  if (swallowHeld) {
    swallowHeld = false;
    return;
  }
  if (pressed("pause") && !ended) {
    stopMoving();
    shell.pause(level.id);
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
    if (crouchOn) runOn = false;
  }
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
  const p = currentPrompt();
  const moving = mv.ix !== 0 || mv.iy !== 0;
  const k1 = pressedKey("primary");
  if (k1 && p?.primary && canPeek(p)) doorHold = { key: k1, choice: p.primary, ticks: 0 };
  else if (k1) run(p?.primary, k1);
  if (doorHold) {
    // A tap opens on release; a hold peeks and the release ends the peek; walking off drops it.
    if (moving) doorHold = undefined;
    else if (!down.has(doorHold.key)) {
      run(doorHold.choice, doorHold.key);
      doorHold = undefined;
    } else if (++doorHold.ticks >= PEEK_HOLD_TICKS) {
      demo!.session.command(PEEK_ACTION);
      holding = { key: doorHold.key, action: PEEK_ACTION };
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
  }
}

// ---------- events ----------
function onEvent(e: GameEvent): void {
  const s = demo!.session;
  captionFor(e);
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
    case "peek":
      if (pl.actor === s.player) lastPeek = pl as unknown as typeof lastPeek;
      break;
    case "spot":
      if (pl.target === s.player) nearMiss.spotted = true;
      if (pl.target === s.player && typeof pl.observer === "number") caughtWhy.spotBy.add(pl.observer as EntityId);
      break;
    case "objective_done":
      toast(`Done: ${objectiveText(String(pl.id))}`);
      renderObjectives();
      break;
    case "item_picked":
      if (pl.actor === s.player) {
        toast(`Took: ${pl.item === "key.manager" ? "manager's keycard" : pl.item === "stub-book" ? "the stub book" : String(pl.item)}`, "ok");
        showDocument([String(pl.item)]);
      }
      break;
    case "door_locked":
      if (pl.actor === s.player) toast("Locked. It needs a keycard.");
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
function caption(text: string, at?: { x: number; y: number }): void {
  if (!subtitles) return;
  const pt = world().get(player(), Transform);
  let dir = "";
  if (at && pt) {
    const dx = at.x - pt.x;
    const dy = at.y - pt.y;
    if (dx * dx + dy * dy > 1) dir = ARROWS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8]!;
  }
  const el = $("caption");
  el.innerHTML = `<span class="dir">${dir}</span> ${esc(text)}`;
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
const THOUGHT_BARKS = new Set(["bark.curious", "bark.investigate", "bark.standdown"]);
function captionFor(e: GameEvent): void {
  const s = demo!.session;
  const pl = e.payload as Record<string, unknown>;
  switch (e.type) {
    case "state": {
      if (typeof pl.npc !== "number") break;
      const npc = pl.npc as EntityId;
      npcState.set(npc, String(pl.to));
      const b = barkFor(e.type, pl);
      if (!b) break;
      // The character's own line when the story has one for this state, else the sound's caption under his name.
      const said = chatLine(npc, String(pl.to));
      const line = said ?? `${speakerOf(npc)}: ${b.text}`;
      bubble(npc, line, THOUGHT_BARKS.has(b.sound) ? "think" : "say");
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
      caption("ALARM", fromUnits(pl) ?? posOfEntity(pl.npc));
      break;
    case "alarm_level":
      if (pl.level !== pl.prev) caption(`Alarm level: ${String(pl.level)}`);
      break;
    case "landed":
      caption("Coin clatters", fromUnits(pl));
      break;
    case "door_opened":
    case "door_closed":
      if (pl.actor !== s.player) caption(e.type === "door_opened" ? "A door opens" : "A door closes", posOfEntity(pl.door));
      break;
  }
}

// ---------- named chatter ----------
// Last behaviour state per NPC from the state events; absent means still on the route.
const npcState = new Map<EntityId, string>();
let nextChatter = 0;
const CHATTER_TILES = 6;
const speakerOf = (npc: EntityId) => {
  const n = demo!.session.nameOf(npc);
  return (n && chat.nameOf(storyId(level.id), n)) || (world().get(npc, Role)?.kind === "civilian" ? "Civilian" : "Guard");
};
function chatLine(npc: EntityId, state: string): string | undefined {
  const n = demo!.session.nameOf(npc);
  const t = world().get(npc, Transform);
  if (!n || !t) return undefined;
  const room = zoneRowAt({ x: t.x * UNITS, y: t.y * UNITS });
  const l = chat.line({ levelId: storyId(level.id), npc: n, state, ...(room ? { location: room.name ?? room.id } : {}) });
  return l ? `${l.speaker}: ${l.text}` : undefined;
}
// Calm NPCs near the player talk now and then (every 40 to 60 s), so the floor sounds lived in.
function idleChatter(): void {
  const w = world();
  if (nextChatter === 0 || w.tick < nextChatter) {
    if (nextChatter === 0) nextChatter = w.tick + 800 + Math.floor(Math.random() * 400);
    return;
  }
  nextChatter = w.tick + 800 + Math.floor(Math.random() * 400);
  const pt = w.get(player(), Transform);
  if (!pt) return;
  let best: EntityId | undefined;
  let bestD = CHATTER_TILES;
  for (const e of w.query(Role)) {
    if (e === player() || w.get(e, Health)?.state !== "alive") continue;
    const st = npcState.get(e) ?? "patrol";
    if (!["patrol", "return", "work"].includes(st)) continue;
    const t = w.get(e, Transform)!;
    const d = Math.hypot(t.x - pt.x, t.y - pt.y);
    if (d < bestD) (best = e), (bestD = d);
  }
  if (best === undefined) return;
  const line = chatLine(best, "calm");
  if (!line) return;
  bubble(best, line, "say");
  caption(line, posOfEntity(best));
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
  if (exit && exit !== next && !done.has(exit.id)) rows.splice(next ? 1 : 0, 0, `<div class="o then"><b>then leave:</b> ${esc(exit.text ? text(exit.text) : exit.id)}</div>`);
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
let tabHeld = false;

function nextObjective(): ObjectiveDef | undefined {
  const m = demo!.mission.run.mission;
  const done = new Set(demo!.mission.result().objectives.filter((o) => o.done).map((o) => o.id));
  return m.objectives.find((o) => !o.optional && !done.has(o.id) && o.requires.every((x) => done.has(x)));
}

const siteOf = (e: EntityId, fallback: string): Site | undefined => {
  const c = centreOf(world(), e);
  return c && { x: c.x / UNITS, y: c.y / UNITS, name: nameOf(e) || fallback, id: e };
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
  for (const o of demo!.mission.run.mission.objectives) if (o !== cur && !done.has(o.id)) for (const p of sitesOf(o)) pinsNow.push({ ...p, main: false });
  for (const p of exitSites()) if (!pinsNow.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.5)) pinsNow.push({ ...p, main: false });
}

const pinOverlay: Canvas2DOverlay = {
  id: "demo.pins",
  layer: "labels",
  draw({ ctx, art: pack, px }) {
    const col = pack.tokens.colors[PIN.color] ?? "#fbf8f0";
    const ink = pack.tokens.colors["bg"] ?? "#000";
    const bob = reducedMotion ? 0 : Math.sin(performance.now() / 300) * PIN.bobPx * px;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `600 ${13 * px}px system-ui, sans-serif`;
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
      if (d > PIN.nearTiles || !p.main) {
        const label = `${p.main ? "" : `${p.name} `}${Math.round(d)} m`;
        ctx.lineWidth = 3 * px;
        ctx.strokeText(label, p.x, y + r + 2 * px);
        ctx.fillText(label, p.x, y + r + 2 * px);
      }
    }
    ctx.restore();
  },
};

// The screen area no HUD band covers, in CSS px: below the top-left panels, above the bottom strips.
function safeRect(withOverview = true): { l: number; t: number; r: number; b: number } {
  const vp = renderer.viewport();
  // Fixed panels have no offsetParent, so "shown" is read from the box itself.
  const box = (id: string) => {
    const r = $(id).getBoundingClientRect();
    return r.width > 0 && r.height > 0 && document.body.classList.contains("in-level") ? r : undefined;
  };
  const bottomOf = (id: string) => box(id)?.bottom ?? 0;
  const topOf = (id: string) => box(id)?.top ?? vp.h;
  const meterTop = vp.h - lightMeterHeight(vp.h);
  return { l: 24, r: vp.w - 24, t: Math.max(bottomOf("objective"), withOverview ? bottomOf("overview") : 0) + 12, b: Math.min(topOf("keys"), meterTop, topOf("investigating")) - 12 };
}

// Every HUD box on screen now, the canvas light meter included; the overlap check in the harness reads the same list.
function hudRects(): Array<{ id: string; left: number; top: number; right: number; bottom: number }> {
  const out: Array<{ id: string; left: number; top: number; right: number; bottom: number }> = [];
  for (const id of ["objective", "keys", "caption", "investigating", "overview", "prompt", "pin-arrow"]) {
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
    const k = Math.max(1, (18 / H.textSize) * (vp.h / 1080));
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
  const k = Math.max(1, (18 / H.textSize) * (vh / 1080));
  return (2 * (Math.max(H.segH, H.textSize) + 12) + H.margin) * k;
}

function renderPinArrow(): void {
  const el = $("pin-arrow");
  const cam = rig.camera;
  const cur = nextObjective();
  const p = cur && cam && !ended ? nearest(sitesOf(cur)) : undefined;
  if (!p || !cam) return void (el.style.display = "none");
  const vp = renderer.viewport();
  const at = worldToScreen(cam, vp, { x: p.x, y: p.y - 0.75 });
  // Inset by the arrow's own half size, so the arrow and its distance line stay clear of the panels.
  const band = safeRect();
  const s = { l: band.l + 28, r: band.r - 28, t: band.t + 28, b: band.b - 36 };
  // The arrow shows only when the pin itself cannot be seen: off screen, or under a HUD panel.
  const under = hudRects().some((r) => at.x >= r.left && at.x <= r.right && at.y >= r.top && at.y <= r.bottom);
  if (at.x >= 24 && at.x <= vp.w - 24 && at.y >= 24 && at.y <= vp.h - 24 && !under) return void (el.style.display = "none");
  const cx = (s.l + s.r) / 2;
  const cy = (s.t + s.b) / 2;
  const dx = at.x - cx;
  const dy = at.y - cy;
  // Where the ray from the safe area's centre to the pin leaves the safe area.
  const k = Math.min(dx !== 0 ? (dx > 0 ? s.r - cx : s.l - cx) / dx : Infinity, dy !== 0 ? (dy > 0 ? s.b - cy : s.t - cy) / dy : Infinity);
  const x = cx + dx * Math.min(1, k);
  const y = cy + dy * Math.min(1, k);
  const dir = ARROWS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8]!;
  (el.firstElementChild as HTMLElement).textContent = dir;
  (el.lastElementChild as HTMLElement).textContent = `${Math.round(distTo(p))} m`;
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
  el.style.display = "block";
}

let overviewHtml = "";
function renderOverview(): void {
  const el = $("overview");
  if (!tabHeld || ended) {
    if (el.style.display !== "none") el.style.display = "none";
    document.body.style.setProperty("--ov-h", "0px");
    overviewHtml = "";
    return;
  }
  const m = demo!.mission.run.mission;
  const done = new Set(demo!.mission.result().objectives.filter((o) => o.done).map((o) => o.id));
  const cur = nextObjective();
  const where = (sites: Site[]) => {
    const p = nearest(sites);
    const t = world().get(player(), Transform);
    if (!p || !t) return "";
    const a = ARROWS[((Math.round(Math.atan2(p.y - t.y, p.x - t.x) / (Math.PI / 4)) % 8) + 8) % 8]!;
    return `${a} ${Math.round(distTo(p))} m`;
  };
  const rows = m.objectives.map((o) => {
    const cls = done.has(o.id) ? "done" : o.optional ? "opt" : "";
    const lead = o === cur ? "Now: " : o.type === "escape" ? "Then: " : o.optional ? "Optional: " : "";
    return `<div class="r ${cls}"><span>${lead}${esc(o.text ? text(o.text) : o.id)}</span><span class="w">${done.has(o.id) ? "" : where(sitesOf(o))}</span></div>`;
  });
  const exits = exitSites().map((p) => `<div class="r"><span>${esc(p.name)}</span><span class="w">${where([p])}</span></div>`);
  const html = `<div class="t">Where to go</div>${rows.join("")}${exits.length ? `<div class="t" style="margin-top:.4rem">Exits</div>${exits.join("")}` : ""}`;
  if (html !== overviewHtml) el.innerHTML = overviewHtml = html;
  el.style.display = "block";
  document.body.style.setProperty("--ov-h", `${Math.ceil(el.getBoundingClientRect().height) + 8}px`);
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
const ghostLost = (kind: string) => kind === "ghost" && difficulty === "normal" && (rewinder?.rewinds ?? 0) > 0;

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
    stopMoving();
    void shell.readDocument(d);
    return;
  }
}

function showDebrief(): void {
  const r = demo!.mission.result();
  const voided = r.stars.some((x) => x.met && ghostLost(x.kind)) ? ["ghost"] : [];
  const rewinds = difficulty === "hard" ? null : (rewinder?.rewinds ?? 0);
  if (story) {
    shell.debrief({ levelId: level.id, story, result: r, voided, rewinds });
    return;
  }
  // A test room without story data still records the finish.
  shell.recordRun({ levelId: level.id, stars: [true, false, false], timeS: r.stats.ticks / 20 });
  toLevels();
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

function renderPrompt(p: Prompt | undefined): void {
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
  const row = (key: string, c?: Choice) => (c ? `<div class="row ${c.enabled ? "" : "off"}">${key}${esc(label(c.verb))}${HOLD.has(c.verb) ? " (hold)" : ""}${c.why ? ` &middot; ${esc(c.why)}` : ""}</div>` : "");
  const bar = busy ? `<div class="bar"><i style="${busy.current === "kill" ? "background:var(--bad);" : ""}width:${Math.min(100, Math.round(((busy.elapsed + 1) / Math.max(1, ticksOf(busy.current, busy.verb))) * 100))}%"></i></div>` : "";
  const sprite = infos.get(p.target)?.sprite;
  const cls = interactClass(art, sprite ? art.entries.get(sprite) : undefined, p.target, missionView);
  const nameCol = cls ? art.tokens.colors[cls.color] : undefined;
  el.innerHTML = `<div class="name"${nameCol ? ` style="color:${nameCol}"` : ""}>${esc(p.name)}</div>${row(glyph("primary"), p.primary)}${row(glyph("secondary"), p.secondary)}${bar}`;
  el.style.left = `${at.x}px`;
  el.style.top = `${at.y}px`;
  el.style.display = "block";
}

// ---------- bubbles ----------
// One per speaker, newest wins; DOM so text stays crisp and scales with the text-size setting.
interface Bubble {
  npc: EntityId;
  el: HTMLDivElement;
  until: number;
}
const BUBBLE_MS = 2600;
const BUBBLE_FADE_MS = 400;
let bubbles: Bubble[] = [];
function bubble(npc: EntityId, text: string, kind: "think" | "say"): void {
  let b = bubbles.find((x) => x.npc === npc);
  if (!b) {
    const el = document.createElement("div");
    $("bubbles").append(el);
    b = { npc, el, until: 0 };
    bubbles.push(b);
  }
  b.el.className = `bubble ${kind}`;
  b.el.innerHTML = `<span class="arrow"></span>${esc(text)}`;
  b.until = performance.now() + BUBBLE_MS;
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
  const placed: Array<{ l: number; t: number; r: number; b: number }> = [];
  bubbles = bubbles.filter((b) => {
    const p = posOf(b.npc);
    if (now > b.until || !p) {
      b.el.remove();
      return false;
    }
    return true;
  });
  const rows = bubbles
    .map((b) => ({ b, at: worldToScreen(cam, vp, { x: posOf(b.npc)!.x, y: posOf(b.npc)!.y - 0.95 }) }))
    .sort((u, v) => v.at.y - u.at.y);
  for (const { b, at } of rows) {
    const w = b.el.offsetWidth;
    const h = b.el.offsetHeight;
    const off = at.x < 0 || at.x > vp.w || at.y < 0 || at.y > vp.h + h;
    let l = Math.min(Math.max(at.x - w / 2, margin), vp.w - w - margin);
    let t = Math.min(Math.max(at.y - h - 10, margin), vp.h - h - margin);
    for (let guard = 0; guard < 8; guard++) {
      const hit = placed.find((q) => l < q.r && l + w > q.l && t < q.b && t + h > q.t);
      if (!hit) break;
      t = hit.t - h - 4;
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

let investigatingShown = -1;
function renderInvestigating(n: number): void {
  if (n === investigatingShown) return;
  investigatingShown = n;
  const el = $("investigating");
  el.style.display = n > 0 ? "block" : "none";
  el.textContent = `${n} guard${n === 1 ? "" : "s"} investigating`;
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
// Easy always shows every guard; elsewhere the "Show all guards" setting (shell access.showAllGuards, once it exists).
const showAllWanted = () => difficulty === "easy" || showAllSetting;
function useArt(next: typeof art): void {
  if (next === art) return;
  art = next;
  renderer.dispose();
  renderer.mount($("stage"), art);
}
const rig = new CameraRig({ zoom: art.tokens.scale.tilePx, tokens: (art.tokens as unknown as { camera?: ConstructorParameters<typeof CameraRig>[0]["tokens"] }).camera });
// Right stick reach for the camera lean on a pad: the stick at full tilt aims this many tiles from the player.
const PAD_AIM_TILES = 5.7;
let padStick: { x: number; y: number } | undefined;
const CAUGHT_FX = (art.tokens as unknown as { fx?: { caught?: { freezeS: number; closeS: number } } }).fx?.caught ?? { freezeS: 0.3, closeS: 0.7 };
const PG = (art.tokens.light as unknown as { mood: { playerGlow: { r: number; i: number; color: string } } }).mood.playerGlow;
const playerGlow = { radius: PG.r, color: PG.color, intensity: PG.i, flicker: "steady", on: true };
const systemReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
let reducedMotion = systemReducedMotion;
const PLAYER_VIEW = -1;

// Thrown and landed coins are runtime entities with no asset: a small amber disc, with a faint trail while in the air.
const coinOverlay: Canvas2DOverlay = {
  id: "demo.coins",
  layer: "props.over",
  draw({ ctx, art: pack, px }) {
    const w = world();
    ctx.fillStyle = pack.tokens.colors["interactive.use"] ?? "#e8a948";
    ctx.strokeStyle = pack.tokens.colors["bg"] ?? "#000";
    ctx.lineWidth = px * 1.5;
    for (const e of w.query(Transform)) {
      if (spawned.has(e) || e === player()) continue;
      const flying = w.has(e, Projectile);
      if (!flying && w.get(e, Pickup)?.item !== "coin") continue;
      const t = w.get(e, Transform)!;
      ctx.beginPath();
      ctx.arc(t.x, t.y, flying ? 0.09 : 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  },
};

const stepper = new FixedStepper(50);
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
  if (!ended && caughtAt < 0 && !shell.isOpen && !paused) idleChatter();
  // The sim froze at the catch; the renderer closes the iris on the player, then the card comes up.
  if (caughtAt >= 0 && !ended && now - caughtAt > (CAUGHT_FX.freezeS + CAUGHT_FX.closeS) * 1000) {
    ended = "caught";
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
    return p.rot + d * alpha;
  };
  const detect = detectView(w, detection, s.map, { floor, player: s.player, lightField });
  if (detect.hud) trackNearMiss(detect.hud.meter);
  if (detect.hud && caughtAt < 0) lastBand = detect.hud.band as typeof lastBand;
  const full = new Set(detect.observers.filter((o) => o.meter >= 1).map((o) => o.id));
  const half = new Set(detect.observers.filter((o) => o.meter >= 0.34 && o.meter < 1).map((o) => o.id));
  const entities: EntityView[] = [];
  for (const e of spawned) {
    if (!w.isAlive(e)) continue;
    if (w.has(e, Hidden) || w.get(e, Body)?.hidden) continue;
    const v = entityView(w, e, infos.get(e));
    if (!v) continue;
    if (v.active === false && !v.edge && !w.has(e, Role)) v.alpha = 0.45;
    const dx = stackDx.get(e);
    if (dx) v.x += dx;
    if (w.has(e, Role)) {
      const p = lerp(e, v.x, v.y);
      v.x = p.x;
      v.y = p.y;
      v.rot = lerpRot(e, v.rot);
      const h = w.get(e, Health)?.state;
      if (h === "knockedOut") v.state = "ko";
      else if (h === "dead") v.state = "dead";
      else if (full.has(e)) v.state = "alert";
      else if (half.has(e)) v.state = "suspicious";
    }
    entities.push(v);
  }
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
        ...(crouched ? { state: "crouch", ...(dark ? { alpha: 0.55 } : {}) } : dark ? { state: "hidden" } : {}),
      });
    }
  }
  const cursor = !usingPad() && Number.isFinite(mouse.x) ? screenToWorld(mouse.x, mouse.y) : undefined;
  const aim = padStick && pt ? { x: focus.x + padStick.x * PAD_AIM_TILES, y: focus.y + padStick.y * PAD_AIM_TILES } : cursor;
  // Safe area (critic round 1 F8): the clamp uses a viewport shrunk by the HUD bands, so at a map edge the camera
  // pulls the edge in past the panels instead of parking rooms, labels or the player under them.
  const vpReal = renderer.viewport();
  // The Tab overview is held for a moment only; the camera ignores it so the view does not jump.
  const safe = safeRect(false);
  const band = Math.max(0, safe.t, vpReal.h - safe.b);
  const camera = rig.update(focus, dt, s.map.size, { ...vpReal, h: Math.max(vpReal.h / 3, vpReal.h - 2 * band) }, { ...(aim ? { aim } : {}), reducedMotion });
  updatePins();
  const peekView = lastPeek ? peekViewOf(lastPeek, w.tick, 20, alpha) : undefined;
  const peeks = peekView ? [peekView] : [];
  // What the player can see (owner decision B): characters behind closed doors and walls are dropped with their cones
  // and arcs and leave a fading ghost; the HUD meter above was computed from every observer first.
  // Tick plus the frame's fraction: a game clock that stops on pause, smooth enough for the fades.
  visibleNow = pv.update(w, s.player, peeks, (w.tick + alpha) / 20);
  const seen = applyPlayerView(entities, detect, visibleNow, (id) => id >= 0 && isCharacter(w, id, s.player));
  renderer.draw({
    view: { tick: w.tick, map: s.map, floor, entities: seen.entities, detect: seen.detect, ghosts: pv.ghostViews(w.tick, (id) => infos.get(id)?.sprite), heard: pv.heardViews(), peek: peeks, mission: missionView },
    camera,
    alpha,
    time: (now - t0) / 1000,
    overlays: [coinOverlay, pinOverlay],
    reducedMotion,
    ...(caughtAt >= 0 && caughtPos ? { caught: { ...caughtPos, age: (now - caughtAt) / 1000 } } : {}),
  });
  renderInvestigating(detect.hud?.investigating ?? 0);
  renderPinArrow();
  renderOverview();
  renderPrompt(shell.isOpen ? undefined : currentPrompt());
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
  version: "0.14",
  // Save stamps; the shell package itself stays free of wall-clock reads.
  now: () => new Date().toISOString(),
  backdropMap: JSON.parse(harbourJson),
});

function applySettings(st: Settings): void {
  audioSettings = { master: st.audio.master, music: st.audio.music, sfx: st.audio.sfx, muted: st.audio.muted };
  sound?.settings(audioSettings);
  muted = st.audio.muted;
  if (crouchToggle !== (st.access.crouchMode === "toggle") || runToggle !== (st.access.runMode === "toggle")) {
    crouchToggle = st.access.crouchMode === "toggle";
    runToggle = st.access.runMode === "toggle";
    crouchOn = false;
    runOn = false;
    bindingsNow = moveBindings();
  }
  subtitles = st.access.subtitles;
  if (!subtitles) $("caption").style.display = "none";
  reducedMotion = systemReducedMotion || st.access.reducedMotion;
  useArt(withPalette(baseArt, st.access.detectPalette));
  showAllSetting = q.has("showall") || !!(st.access as { showAllGuards?: boolean }).showAllGuards;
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
  });
  // ?level=<id> skips the menus and starts that level (any level with a map, locked or not).
  const direct = q.get("level");
  if (direct && direct in LEVEL_SOURCES) {
    shell.hide();
    boot(direct);
  }
  shell.on("close", () => (swallowHeld = true));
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
