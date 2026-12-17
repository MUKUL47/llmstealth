import { startDemo, DEMO_VERB_TICKS, type Demo, type DemoData } from "@llmstealth/headless/demo";
import { mergeLevel, wireLevel, type LevelDef, type LevelSources } from "@llmstealth/headless/level";
import { catalogFromStory, detectColors, mountShell, type Catalog, type Settings } from "@llmstealth/shell";
import { attachEventChecks } from "@llmstealth/plugins";
import { ACTIONS, BrowserInput, DEFAULT_BINDINGS, glyphId, moveIntent, steerIntent, type MovePayload } from "@llmstealth/input";
import { ActorAction, CANCEL_COMMAND, DEFAULT_ACTIONS_CONFIG, INTERACT_ACTION, Stance, degToVec } from "@llmstealth/actions";
import { Body, Carrying, combatOptions, mergeCombatConfig, type CombatOption } from "@llmstealth/combat";
import { Health, Interactable, Inventory, Lockable, Pickup, Role, Solid, Transform } from "@llmstealth/gameplay-base";
import { Hidden } from "@llmstealth/world-rules";
import { Projectile } from "@llmstealth/distractions";
import { FixedStepper, LightFieldCache, degOf, detectView, entityView, stickDeg, turnToward, viewInfoOf, type ViewInfo } from "@llmstealth/client";
import { CameraRig, Canvas2DRenderer, cameraTransform, worldToScreen, type Canvas2DOverlay, type EntityView } from "@llmstealth/render-canvas2d";
import type { EntityId, GameEvent } from "@llmstealth/core";
import type { DetectionConfig } from "@llmstealth/senses";
import pluginsJson from "../../../config/plugins.json?raw";
import harbourJson from "../../../maps/harbour-4.json?raw";
import c1l1Map from "../../../maps/c1-l1.json?raw";
import c1l2Map from "../../../maps/c1-l2.json?raw";
import c1l1Design from "../../../tools/maps/c1-l1.design.json?raw";
import c1l2Design from "../../../tools/maps/c1-l2.design.json?raw";
import storyManifestJson from "../../../../content/story/manifest.json?raw";
import detectionJson from "../../../../content/design/detection.json?raw";
import distractionsJson from "../../../../content/design/distractions.json?raw";
import scoringJson from "../../../../content/design/scoring.json?raw";
import missionJson from "../../../../content/story/missions/harbour-4.json?raw";
import stringsJson from "../../../../content/story/strings/en.json?raw";
import verbsJson from "../../../../packs/ui/data/verbs.json?raw";
import { loadArtPack } from "./art.js";
// The HUD's CSS colours (--c-hud-*) come from the art pack.
import "../../../../packs/art/tokens.css";
import { createAudio, type AudioEvent, type SoundsData } from "@llmstealth/audio";
import soundsJson from "../../../../content/audio/sounds.json?raw";
import { zoneAt } from "@llmstealth/headless/play";

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const q = new URLSearchParams(location.search);

const art = loadArtPack();
const detection = JSON.parse(detectionJson) as DetectionConfig;
const baseData: Omit<DemoData, "mission"> = {
  pluginsJson,
  detection,
  distractions: JSON.parse(distractionsJson),
  scoring: JSON.parse(scoringJson),
};

// ---------- levels ----------
const storyLevels = import.meta.glob("../../../../content/story/levels/*.json", { eager: true, import: "default" }) as Record<string, unknown>;
const storyLevel = (id: string) => storyLevels[`../../../../content/story/levels/${id}.json`];
// Levels with a map; the catalog shows every other written level as not built yet.
const LEVEL_SOURCES: Record<string, () => LevelSources> = {
  "harbour-4": () => ({ id: "harbour-4", map: JSON.parse(harbourJson), mission: JSON.parse(missionJson) }),
  "c1-l1": () => ({ id: "c1-l1", map: JSON.parse(c1l1Map), story: storyLevel("c1-l1"), design: JSON.parse(c1l1Design) }),
  "c1-l2": () => ({ id: "c1-l2", map: JSON.parse(c1l2Map), story: storyLevel("c1-l2"), design: JSON.parse(c1l2Design) }),
};

// harbour-4 is the prologue job and is not in the story manifest; it goes first as its own chapter.
function buildCatalog(): Catalog {
  const manifest = JSON.parse(storyManifestJson) as { chapters: unknown[]; levels: Array<{ id: string; file?: string }> };
  const h4 = JSON.parse(missionJson) as { title: string; location: string; contract: { summary: string }; stars: Array<{ star: number; kind: string; text: string }>; unlocks: unknown };
  const files: Record<string, unknown> = {
    "harbour-4": { title: text(h4.title), location: text(h4.location), stars: h4.stars.map((x) => ({ ...x, text: text(x.text) })), unlocks: h4.unlocks },
  };
  for (const l of manifest.levels) if (storyLevel(l.id)) files[l.id] = storyLevel(l.id);
  const prologue = { id: "c0", title: "Prologue", task: text(h4.contract.summary), levels: [{ id: "harbour-4" }] };
  const cat = catalogFromStory({ ...manifest, chapters: [prologue, ...manifest.chapters] }, files);
  for (const ch of cat.chapters) for (const l of ch.levels) l.playable = l.id in LEVEL_SOURCES;
  return cat;
}

let level: LevelDef;
// The story shape: title and numbered star texts; the parsed MissionDef keeps only what scoring needs.
let missionRaw: { title: string; stars: Array<{ star: number; kind: string; text: string }> };
const starText = (id: string, kind: string) => text(missionRaw.stars.find((x) => (id === "finish" ? x.kind === "finish" : `s${x.star}` === id))?.text ?? kind);
const strings = JSON.parse(stringsJson) as Record<string, unknown>;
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
let ended: "caught" | "won" | undefined;
const prevPos = new Map<EntityId, { x: number; y: number; rot: number }>();
let lightField = new LightFieldCache();

function boot(levelId: string): void {
  const src = LEVEL_SOURCES[levelId];
  if (!src) throw new Error(`level ${levelId} has no map`);
  const m = mergeLevel(src());
  if (!m.ok) return fail(m.errors);
  const r = startDemo({ ...baseData, mission: m.level.mission, parTimeSeconds: m.level.parTimeSeconds }, m.level.map, Number(q.get("seed") ?? 1));
  if (!r.ok) return fail(r.errors);
  const wired = wireLevel(r.demo.session, m.level);
  if (wired.length > 0) return fail(wired);
  level = m.level;
  missionRaw = level.mission as typeof missionRaw;
  demo = r.demo;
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
  checksSeen = 0;
  caughtAt = -1;
  ended = undefined;
  prevPos.clear();
  lastMove = undefined;
  crouchOn = false;
  runOn = false;
  holding = undefined;
  faceDeg = undefined;
  // Dev only: wrong payloads, unknown events and undeclared emitters go to the console; production skips the checks.
  checks?.detach();
  checks = dev ? attachEventChecks(s.sched.bus, demo.plugins, "dev") : undefined;
  // Each restart builds a new bus; the one sound instance follows whichever bus is live.
  s.sched.bus.on("*", (e) => soundFeed?.({ type: e.type, payload: e.payload }));
  for (const id of ["caught", "won", "caption"]) $(id).style.display = "none";
  // Its key is lights and doors only, so a new map needs a new cache.
  lightField = new LightFieldCache();
  renderObjectives();
}

function fail(errors: string[]): never {
  $("fatal").textContent = errors.join("\n");
  throw new Error(errors.join("\n"));
}

// Back to a menu: the run is dropped, the HUD hidden.
function leaveLevel(): void {
  active = false;
  ended = undefined;
  document.body.classList.remove("in-level");
  for (const id of ["caught", "won", "caption", "toast", "prompt"]) $(id).style.display = "none";
}

// ---------- sound ----------
let soundFeed: ((e: AudioEvent) => void) | undefined;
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
function startSound() {
  return createAudio(
    { subscribe: (fn) => ((soundFeed = fn), () => (soundFeed = undefined)) },
    JSON.parse(soundsJson) as SoundsData,
    {
      player: () => unitsOf(player()),
      playerId: () => player(),
      positionOf: (e) => unitsOf(e),
      zoneKindAt: (p) => zoneRowAt(p)?.kind,
      zoneIdAt: (p) => zoneRowAt(p)?.id,
      assetOf: (e) => demo!.session.assetOf(e),
    },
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
$("stage").addEventListener("mousemove", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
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
  restart: ["Enter", "KeyR", "Pad0", "Pad9"],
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

const KEY_LABEL: Record<string, string> = { KeyE: "E", KeyR: "R", KeyQ: "Q", KeyF: "F", Escape: "Esc", KeyM: "M", Enter: "Enter" };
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
  const key = `${mode}|${crouchToggle}|${runToggle}`;
  if (key === hintMode) return;
  hintMode = key;
  const b = (s: string) => `<b>${s}</b>`;
  $("keys").innerHTML =
    mode === "pad"
      ? [
          `${b("L stick")} move`,
          `${b("R stick")} aim`,
          `${b("L bumper")} crouch${crouchToggle ? " (toggle)" : ""}`,
          `${b("R trigger")} run${runToggle ? " (toggle)" : ""}`,
          `${glyph("primary")} use / subdue (hold)`,
          `${glyph("secondary")} second action`,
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
          `${b("E")} use / subdue (hold)`,
          `${b("R")} second action`,
          `${b("Q")} cancel`,
          `${b("F")} throw coin`,
          `${b("M")} mute`,
          `${b("Esc")} pause`,
        ].join(" &middot; ");
  const go = mode === "pad" ? glyph("restart") : "<b>Enter</b>";
  for (const id of ["again-caught", "again-won"]) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = go;
  }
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
    if (open) return [{ verb: "close", type: INTERACT_ACTION, payload: { verb: "close" }, enabled: true }];
    // "open" on a locked door unlocks it first when the key is in the bag (world rules), so one key does both.
    const hasKey = (w.get(player(), Inventory)?.keys ?? []).includes(lock.key);
    if (!lock.locked) return [{ verb: "open", type: INTERACT_ACTION, payload: { verb: "open" }, enabled: true }];
    return [{ verb: hasKey ? "unlock" : "open", type: INTERACT_ACTION, payload: { verb: "open" }, enabled: hasKey, ...(hasKey ? {} : { why: "Locked" }) }];
  }
  if (w.has(player(), Hidden)) return [{ verb: "exit_hide", type: INTERACT_ACTION, payload: { verb: it.actions[0] }, enabled: true }];
  const skip = new Set(["peek", "lock", "unlock", "search", "hack"]);
  return it.actions.filter((v) => !skip.has(v)).map((v) => ({ verb: v, type: INTERACT_ACTION, payload: { verb: v }, enabled: true }));
}

function combatChoice(o: CombatOption): Choice {
  if (o.verb === "hide" || o.verb === "drop") return { verb: o.verb === "hide" ? "hide_body" : "drop", type: "drop", payload: {}, enabled: true };
  return { verb: o.verb, type: o.verb, payload: { target: o.target }, enabled: true };
}

function currentPrompt(): Prompt | undefined {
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
  const slot = w.get(p, ActorAction);
  const t = slot?.promptTarget ?? 0;
  if (t === 0) return undefined;
  const choices = interactChoices(t);
  if (choices.length === 0) return undefined;
  return { target: t, name: nameOf(t) || "Item", primary: choices[0], ...(choices[1] ? { secondary: choices[1] } : {}) };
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

function run(c: Choice | undefined, key: string): void {
  if (!c) return;
  if (!c.enabled) return toast(c.why ?? "Not now");
  demo!.session.command(c.type, c.payload);
  if (HOLD.has(c.verb)) holding = { key, action: c.type };
}

// Where the player wants to face this tick, before the turn rate: the right stick on a pad, the cursor on keyboard
// and mouse, else the walking direction; undefined keeps the current heading (standing still).
function wantedFacing(f: ReturnType<typeof input.frame>, mv: MovePayload): number | undefined {
  if (usingPad() && f.pad) {
    const r = stickDeg(f.pad.axes, RIGHT_STICK.x, RIGHT_STICK.y, RIGHT_STICK.deadzone);
    if (r !== undefined) return r;
  } else if (Number.isFinite(mouse.x)) {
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
    sound.settings({ muted });
    toast(muted ? "Sound off" : "Sound on");
  }
  if (ended) {
    if (pressed("restart")) boot(level.id);
    else if (down.has("KeyL") && !before.has("KeyL")) toLevels();
    return;
  }
  if (paused) return;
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
  updateFacing(f, mv);
  const p = currentPrompt();
  const k1 = pressedKey("primary");
  if (k1) run(p?.primary, k1);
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
    case "caught":
      if (pl.target === s.player && caughtAt < 0) caughtAt = performance.now();
      break;
    case "objective_done":
      toast(`Done: ${objectiveText(String(pl.id))}`);
      renderObjectives();
      break;
    case "item_picked":
      if (pl.actor === s.player) toast(`Took: ${pl.item === "key.manager" ? "manager's keycard" : pl.item === "stub-book" ? "the stub book" : String(pl.item)}`);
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
      recordWin();
      showResults();
      break;
  }
}

function pumpEvents(): void {
  const ev = demo!.session.events;
  for (; seen < ev.length; seen++) onEvent(ev[seen]!);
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
const GUARD_LINES: Record<string, string> = {
  curious: "Guard: \u201cHuh?\u201d",
  investigate: "Guard: \u201cWhat was that?\u201d",
  search: "Guard: \u201cI know someone's here.\u201d",
  chase: "Guard: \u201cHey! Stop right there!\u201d",
  return: "Guard: \u201cMust be nothing.\u201d",
};
function captionFor(e: GameEvent): void {
  const s = demo!.session;
  const pl = e.payload as Record<string, unknown>;
  switch (e.type) {
    case "state": {
      const role = world().get(pl.npc as EntityId, Role)?.kind;
      const line = role === "civilian" ? (pl.to === "flee" ? "Civilian: a scream" : undefined) : GUARD_LINES[String(pl.to)];
      if (line) caption(line, posOfEntity(pl.npc));
      break;
    }
    case "radio_call":
      caption("Guard radio: \u201cCheck that area.\u201d", fromUnits(pl));
      break;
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

// ---------- HUD and screens ----------
let toastUntil = 0;
function toast(msg: string): void {
  const el = $("toast");
  el.textContent = msg;
  el.style.display = "block";
  toastUntil = performance.now() + 2200;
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
  const rows = m.objectives
    .filter((o) => o === next || o.optional || done.has(o.id))
    .map((o) => `<div class="o ${o.optional ? "opt" : ""} ${done.has(o.id) ? "done" : ""}">${o.optional ? "Optional: " : ""}${esc(o.text ? text(o.text) : o.id)}</div>`);
  $("objective").innerHTML = `<div class="t">${esc(text(level.title))}</div>${rows.join("")}`;
}

function showResults(): void {
  const r = demo!.mission.result();
  const m = demo!.mission.run.mission;
  const secs = r.stats.ticks / 20;
  const time = `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, "0")}`;
  const objs = m.objectives.map((o) => {
    const ok = r.objectives.find((x) => x.id === o.id)?.done;
    return `<li class="${ok ? "" : "no"}">${ok ? "&#10003;" : "&#10007;"} ${o.optional ? "(optional) " : ""}${esc(o.text ? text(o.text) : o.id)}</li>`;
  });
  const stars = r.stars.map((s) => `<li class="${s.met ? "" : "no"}">${s.met ? "&#9733;" : "&#9734;"} ${esc(starText(s.id, s.kind))}</li>`);
  $("results").innerHTML = `<h1>Mission complete</h1><div>${esc(text(level.title))}</div>
    <div class="stars">${"&#9733;".repeat(r.starsEarned)}${"&#9734;".repeat(Math.max(0, 3 - r.starsEarned))}</div>
    <b>Objectives</b><ul>${objs.join("")}</ul><b>Stars</b><ul>${stars.join("")}</ul>
    <div class="stat"><span>Time</span><span>${time}</span></div>
    <div class="stat"><span>Times spotted</span><span>${r.stats.spots}</span></div>
    <div class="stat"><span>Score</span><span>${r.score.total}</span></div>
    <p class="hint">Press <span id="again-won">${usingPad() ? glyph("restart") : "<b>Enter</b>"}</span> to play again, <b>L</b> for level select.</p>
    <div class="actions"><button type="button" data-act="again">Play again</button><button type="button" data-act="levels">Level select</button></div>`;
  $("won").style.display = "flex";
}

// Stars by number (1 = finish) so the save keeps which star was earned, not only how many.
function recordWin(): void {
  const r = demo!.mission.result();
  const met = (n: number) => {
    const def = missionRaw.stars.find((x) => x.star === n);
    const id = !def || def.kind === "finish" ? "finish" : `s${n}`;
    return r.stars.find((x) => x.id === id)?.met === true;
  };
  shell.recordRun({ levelId: level.id, stars: [met(1), met(2), met(3)], timeS: r.stats.ticks / 20 });
}

function toLevels(): void {
  leaveLevel();
  shell.show("levels");
}

for (const id of ["won", "caught"]) {
  $(id).addEventListener("click", (e) => {
    const act = (e.target as HTMLElement).closest("[data-act]")?.getAttribute("data-act");
    if (act === "again") boot(level.id);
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
  const at = worldToScreen(cam, renderer.viewport(), { x: v?.x ?? t.x, y: (v?.y ?? t.y) - 0.6 });
  const slot = w.get(player(), ActorAction);
  const busy = slot && slot.current !== "" && slot.current !== "move" ? slot : undefined;
  const row = (key: string, c?: Choice) => (c ? `<div class="row ${c.enabled ? "" : "off"}">${key}${esc(label(c.verb))}${HOLD.has(c.verb) ? " (hold)" : ""}${c.why ? ` &middot; ${esc(c.why)}` : ""}</div>` : "");
  const bar = busy ? `<div class="bar"><i style="width:${Math.min(100, Math.round(((busy.elapsed + 1) / Math.max(1, ticksOf(busy.current, busy.verb))) * 100))}%"></i></div>` : "";
  el.innerHTML = `<div class="name">${esc(p.name)}</div>${row(glyph("primary"), p.primary)}${row(glyph("secondary"), p.secondary)}${bar}`;
  el.style.left = `${at.x}px`;
  el.style.top = `${at.y}px`;
  el.style.display = "block";
}

// ---------- drawing ----------
const renderer = new Canvas2DRenderer();
renderer.mount($("stage"), art);
const rig = new CameraRig({ zoom: art.tokens.scale.tilePx });
const PG = (art.tokens.light as unknown as { mood: { playerGlow: { r: number; i: number; color: string } } }).mood.playerGlow;
const playerGlow = { radius: PG.r, color: PG.color, intensity: PG.i, flicker: "steady", on: true };
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
  const s = demo!.session;
  input.poll();
  renderHints();
  for (let i = 0; i < steps; i++) {
    readInput();
    if (paused || ended) continue;
    for (const e of s.world.query(Transform)) {
      const t = s.world.get(e, Transform)!;
      prevPos.set(e, { x: t.x, y: t.y, rot: t.rot });
    }
    s.sched.step();
    pumpEvents();
  }
  // The guard's grab plays out for a moment before the caught screen.
  if (caughtAt >= 0 && !ended && now - caughtAt > 900) {
    ended = "caught";
    $("caught").style.display = "flex";
  }
  if (captionUntil && now > captionUntil) {
    $("caption").style.display = "none";
    captionUntil = 0;
  }
  if (toastUntil && now > toastUntil) {
    $("toast").style.display = "none";
    toastUntil = 0;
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
  const full = new Set(detect.observers.filter((o) => o.meter >= 1).map((o) => o.id));
  const half = new Set(detect.observers.filter((o) => o.meter >= 0.34 && o.meter < 1).map((o) => o.id));
  const entities: EntityView[] = [];
  for (const e of spawned) {
    if (!w.isAlive(e)) continue;
    if (w.has(e, Hidden) || w.get(e, Body)?.hidden) continue;
    const v = entityView(w, e, infos.get(e));
    if (!v) continue;
    if (v.active === false && !v.edge && !w.has(e, Role)) v.alpha = 0.45;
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
  const camera = rig.update(focus, dt, s.map.size, renderer.viewport());
  renderer.draw({ view: { tick: w.tick, map: s.map, floor, entities, detect }, camera, alpha, time: (now - t0) / 1000, overlays: [coinOverlay], reducedMotion });
  renderPrompt(currentPrompt());
  requestAnimationFrame(frame);
}

let sound: ReturnType<typeof startSound>;
try {
  boot();
  sound = startSound();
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
    restart: boot,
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
    // Stops the clock without the pause card, so a screenshot shows the moment it was taken at.
    freeze(on: boolean) {
      paused = on;
    },
    action: () => world().get(player(), ActorAction)?.current ?? "",
    prompt: () => {
      const p = currentPrompt();
      return p && { name: p.name, primary: p.primary?.verb, secondary: p.secondary?.verb };
    },
  };
}
