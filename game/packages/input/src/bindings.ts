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
    // Sneak (26 u/t, quiet) is a fast upright gait for closing on a walking guard; crouch is the slow, silent one.
    sneak: ["AltLeft"],
    crouch: ["KeyC"],
    run: ["ShiftLeft", "ShiftRight"],
    interact: ["KeyE"],
    gadget: ["KeyF"],
    takedown: ["Space"],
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
