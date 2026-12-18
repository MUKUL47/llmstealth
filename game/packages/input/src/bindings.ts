import type { ActionId } from "./actions.js";

export type Device = "keys" | "pad" | "mouse";

// Keys use KeyboardEvent.code, so WASD stays in the same physical place on AZERTY or Dvorak layouts.
// Pad buttons are indices in the W3C "standard" gamepad mapping; mouse buttons are MouseEvent.button.
export interface Bindings {
  keys: Partial<Record<ActionId, string[]>>;
  pad: Partial<Record<ActionId, number[]>>;
  mouse: Partial<Record<ActionId, number[]>>;
  stick: { xAxis: number; yAxis: number; deadzone: number; sneakTilt: number };
}

export const DEFAULT_BINDINGS: Bindings = {
  keys: {
    moveUp: ["KeyW", "ArrowUp"],
    moveDown: ["KeyS", "ArrowDown"],
    moveLeft: ["KeyA", "ArrowLeft"],
    moveRight: ["KeyD", "ArrowRight"],
    // Sneak (30 u/t, quiet) is a fast upright gait for closing on a walking guard; crouch is the slow, silent one.
    // V as well: Alt alone focuses the browser menu bar on Windows and Firefox, and Alt-drag moves windows on Linux.
    sneak: ["AltLeft", "KeyV"],
    crouch: ["KeyC"],
    run: ["ShiftLeft", "ShiftRight"],
    interact: ["KeyE"],
    gadget: ["KeyF"],
    // The lethal take-down (hold); the non-lethal one is a hold on interact. Space is walk-to-cursor (CLIENT_BINDINGS).
    takedown: ["KeyR"],
    pause: ["Escape", "KeyP"],
  },
  pad: {
    moveUp: [12],
    moveDown: [13],
    moveLeft: [14],
    moveRight: [15],
    sneak: [],
    crouch: [4, 10],
    // Either right shoulder runs: the bumper on pads without analog triggers, the trigger on those with them.
    run: [5, 7],
    interact: [0],
    gadget: [3],
    takedown: [2],
    pause: [9],
  },
  mouse: {},
  // sneakTilt is on the 0..127 intent scale: a stick pushed up to about half way sneaks.
  stick: { xAxis: 0, yAxis: 1, deadzone: 0.15, sneakTilt: 64 },
};

// One input maps to one action, so binding it elsewhere takes it off its old action.
export function rebind(b: Bindings, action: ActionId, device: Device, input: string | number, mode: "replace" | "add" = "replace"): Bindings {
  const table = b[device] as Partial<Record<ActionId, (string | number)[]>>;
  const next: Partial<Record<ActionId, (string | number)[]>> = {};
  for (const [id, list] of Object.entries(table) as [ActionId, (string | number)[]][]) {
    next[id] = list.filter((i) => i !== input);
  }
  next[action] = mode === "add" ? [...(next[action] ?? []), input] : [input];
  return { ...b, [device]: next, stick: { ...b.stick } };
}

// Neutral glyph ids for the UI pack: positions and shapes, never a console brand's letters or symbols.
const PAD_GLYPHS: Record<number, string> = {
  0: "pad.face.bottom",
  1: "pad.face.right",
  2: "pad.face.left",
  3: "pad.face.top",
  4: "pad.bumper.left",
  5: "pad.bumper.right",
  6: "pad.trigger.left",
  7: "pad.trigger.right",
  8: "pad.menu.left",
  9: "pad.menu.right",
  10: "pad.stick.left.press",
  11: "pad.stick.right.press",
  12: "pad.dpad.up",
  13: "pad.dpad.down",
  14: "pad.dpad.left",
  15: "pad.dpad.right",
  16: "pad.home",
};

const MOUSE_GLYPHS: Record<number, string> = { 0: "mouse.left", 1: "mouse.middle", 2: "mouse.right", 3: "mouse.back", 4: "mouse.forward" };

export function glyphId(device: Device, input: string | number): string {
  if (device === "keys") return `key.${input}`;
  if (device === "pad") return PAD_GLYPHS[input as number] ?? `pad.button.${input}`;
  return MOUSE_GLYPHS[input as number] ?? `mouse.button.${input}`;
}

export function glyphsFor(b: Bindings, action: ActionId, device: Device): string[] {
  const g = ((b[device] as Partial<Record<ActionId, (string | number)[]>>)[action] ?? []).map((i) => glyphId(device, i));
  if (device === "pad" && action.startsWith("move")) g.unshift(b.stick.xAxis >= 2 ? "pad.stick.right" : "pad.stick.left");
  return g;
}

// Controls the page handles itself and never sends to the sim: menus, help, the camera and the rewind.
export type ClientControl = "cancel" | "steer" | "overview" | "help" | "mute" | "restart" | "rewind" | "photo" | "wait" | "routeGhost" | "walkTo";

export const CLIENT_BINDINGS: Record<ClientControl, { keys: string[]; pad: number[]; mouse?: number[] }> = {
  cancel: { keys: ["KeyQ"], pad: [1] },
  steer: { keys: ["Space"], pad: [], mouse: [2] },
  // View is "where to go" on a pad (critic round 2 U21); mute lives in the pause menu's settings there.
  overview: { keys: ["Tab"], pad: [8] },
  help: { keys: ["F1"], pad: [] },
  mute: { keys: ["KeyM"], pad: [] },
  // Critic round 2 G18: restart shared Pad 0 (use) and Pad 9 (pause), so mashing either on the end card replayed at
  // once. The left trigger is bound to nothing in play.
  restart: { keys: ["Enter"], pad: [6] },
  // The right face button, the caught card's own Back (which rewinds there), so every screen names one button; the
  // left bumper was also crouch (critic round 3 U3-14). Cancel shares it, but rewind only exists once caught.
  rewind: { keys: ["Backspace"], pad: [1] },
  photo: { keys: ["F2"], pad: [] },
  // Wait it out (critic round 4 L4-I4): held while hidden on a clocked level. The right stick press is free in play.
  wait: { keys: ["KeyT"], pad: [11] },
  // 3D view only (critic 3D round 1 B5): hold to read the known guards' next 6 s, and left click to walk to a spot.
  routeGhost: { keys: ["KeyZ"], pad: [] },
  walkTo: { keys: [], pad: [], mouse: [0] },
};

// One row of the controls table. keys are KeyboardEvent codes or mouse.* glyph ids; pad holds glyph ids.
export interface ControlRow {
  id: string;
  label: string;
  keys: string[];
  pad: string[];
}

const extraKeys: Partial<Record<string, string[]>> = { gadget: ["KeyG"] };

// The single source for the Settings controls table, the pause card and the in-game keys strip, so they cannot drift.
export function controlRows(b: Bindings = DEFAULT_BINDINGS, c: Record<ClientControl, { keys: string[]; pad: number[]; mouse?: number[] }> = CLIENT_BINDINGS): ControlRow[] {
  const k = (a: ActionId) => [...(b.keys[a] ?? []), ...(extraKeys[a] ?? []), ...(b.mouse[a] ?? []).map((m) => glyphId("mouse", m))];
  const p = (a: ActionId) => (b.pad[a] ?? []).map((i) => glyphId("pad", i));
  const ck = (id: ClientControl) => [...c[id].keys, ...(c[id].mouse ?? []).map((m) => glyphId("mouse", m))];
  const cp = (id: ClientControl) => c[id].pad.map((i) => glyphId("pad", i));
  const stick = b.stick.xAxis >= 2 ? "pad.stick.right" : "pad.stick.left";
  const aim = b.stick.xAxis >= 2 ? "pad.stick.left" : "pad.stick.right";
  return [
    { id: "move", label: "Move", keys: ["KeyW", "KeyA", "KeyS", "KeyD"], pad: [stick] },
    { id: "aim", label: "Aim and face", keys: ["mouse.move"], pad: [aim] },
    { id: "steer", label: "Walk to cursor", keys: ck("steer"), pad: [] },
    { id: "crouch", label: "Crouch", keys: k("crouch"), pad: p("crouch") },
    { id: "run", label: "Run", keys: k("run"), pad: p("run") },
    // A half-tilted stick sneaks on a pad; there is no button for it.
    { id: "sneak", label: "Sneak", keys: k("sneak"), pad: [`${stick}.half`] },
    { id: "interact", label: "Use, open, take", keys: k("interact"), pad: p("interact") },
    { id: "peek", label: "Peek through a door (hold)", keys: k("interact"), pad: p("interact") },
    { id: "subdue", label: "Subdue from behind (hold)", keys: k("interact"), pad: p("interact") },
    { id: "kill", label: "Kill from behind (hold)", keys: k("takedown"), pad: p("takedown") },
    { id: "cancel", label: "Cancel", keys: ck("cancel"), pad: cp("cancel") },
    { id: "throw", label: "Throw coin or can", keys: k("gadget"), pad: p("gadget") },
    { id: "overview", label: "Where to go (hold)", keys: ck("overview"), pad: cp("overview") },
    { id: "pause", label: "Pause", keys: k("pause"), pad: p("pause") },
    { id: "rewind", label: "Rewind when caught", keys: ck("rewind"), pad: cp("rewind") },
    { id: "wait", label: "Wait it out, hidden (hold)", keys: ck("wait"), pad: cp("wait") },
    { id: "routeGhost", label: "Guard routes, next 6 s (hold, 3D)", keys: ck("routeGhost"), pad: [] },
    { id: "walkTo", label: "Walk to a spot (3D)", keys: ck("walkTo"), pad: [] },
    { id: "zoom", label: "Zoom (3D)", keys: ["mouse.wheel"], pad: [] },
    { id: "help", label: "Show or hide the keys strip", keys: ck("help"), pad: [] },
    { id: "mute", label: "Mute", keys: ck("mute"), pad: [] },
    { id: "photo", label: "Photo mode", keys: ck("photo"), pad: [] },
  ];
}
