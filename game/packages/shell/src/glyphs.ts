import { h } from "./dom.js";

// Structural copy of @llmstealth/input Bindings/ActionDef, so the shell needs no runtime dependency on input.
export interface BindingsView {
  keys: Partial<Record<string, string[]>>;
  pad: Partial<Record<string, number[]>>;
  stick?: { xAxis: number };
}

export interface ActionView {
  id: string;
  label: string;
}

// Structural copy of @llmstealth/input ControlRow: keys are KeyboardEvent codes or mouse.* ids, pad holds glyph ids.
export interface ControlView {
  id: string;
  label: string;
  keys: string[];
  pad: string[];
}

const KEY_NAMES: Record<string, string> = {
  Space: "Space", Escape: "Esc", Enter: "Enter", Tab: "Tab", Backspace: "Bksp",
  ShiftLeft: "L Shift", ShiftRight: "R Shift", ControlLeft: "L Ctrl", ControlRight: "R Ctrl", AltLeft: "L Alt", AltRight: "R Alt",
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
  "mouse.left": "Left click", "mouse.right": "Right mouse", "mouse.middle": "Middle click", "mouse.move": "Mouse", "mouse.wheel": "Wheel",
};

export function keyLabel(code: string): string {
  if (KEY_NAMES[code]) return KEY_NAMES[code]!;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  return code;
}

// Positions and shapes only, never a console brand's letters or symbols.
const FACE: Record<number, string> = { 0: "bottom", 1: "right", 2: "left", 3: "top" };
const DPAD: Record<number, string> = { 12: "↑", 13: "↓", 14: "←", 15: "→" };
const PAD_TEXT: Record<number, string> = {
  4: "L bumper", 5: "R bumper", 6: "L trigger", 7: "R trigger", 8: "View", 9: "Menu", 10: "L stick press", 11: "R stick press", 16: "Home",
};

function faceGlyph(pos: string): HTMLElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon face");
  svg.setAttribute("aria-hidden", "true");
  const at: Record<string, [number, number]> = { top: [12, 5], right: [19, 12], bottom: [12, 19], left: [5, 12] };
  for (const [k, [cx, cy]] of Object.entries(at)) {
    const c = document.createElementNS(ns, "circle");
    c.setAttribute("cx", String(cx));
    c.setAttribute("cy", String(cy));
    c.setAttribute("r", k === pos ? "3.6" : "2.4");
    if (k === pos) c.setAttribute("class", "on");
    svg.append(c);
  }
  return h("span", { class: "glyph glyph-pad", title: `${pos} face button` }, svg, h("span", { class: "sr" }, `${pos} face button`));
}

export function padGlyph(btn: number): HTMLElement {
  const f = FACE[btn];
  if (f) return faceGlyph(f);
  const d = DPAD[btn];
  if (d) return h("span", { class: "glyph glyph-pad" }, h("span", { "aria-hidden": "true" }, `✛${d}`), h("span", { class: "sr" }, `d-pad ${d}`));
  return h("span", { class: "glyph glyph-pad" }, PAD_TEXT[btn] ?? `Button ${btn}`);
}

export function keyGlyph(code: string): HTMLElement {
  return h("span", { class: "glyph" }, keyLabel(code));
}

export function bindingCells(b: BindingsView, action: string): { keys: HTMLElement[]; pad: HTMLElement[] } {
  const keys = (b.keys[action] ?? []).map(keyGlyph);
  const pad = (b.pad[action] ?? []).map(padGlyph);
  if (action.startsWith("move")) pad.unshift(h("span", { class: "glyph glyph-pad" }, b.stick && b.stick.xAxis >= 2 ? "R stick" : "L stick"));
  return { keys, pad };
}

const PAD_IDS: Record<string, number> = {
  "pad.face.bottom": 0, "pad.face.right": 1, "pad.face.left": 2, "pad.face.top": 3, "pad.bumper.left": 4, "pad.bumper.right": 5,
  "pad.trigger.left": 6, "pad.trigger.right": 7, "pad.menu.left": 8, "pad.menu.right": 9, "pad.stick.left.press": 10,
  "pad.stick.right.press": 11, "pad.dpad.up": 12, "pad.dpad.down": 13, "pad.dpad.left": 14, "pad.dpad.right": 15, "pad.home": 16,
};
const PAD_WORDS: Record<string, string> = {
  "pad.stick.left": "L stick", "pad.stick.right": "R stick", "pad.stick.left.half": "L stick, half tilt", "pad.stick.right.half": "R stick, half tilt",
};

export function padGlyphId(id: string): HTMLElement {
  const i = PAD_IDS[id];
  return i !== undefined ? padGlyph(i) : h("span", { class: "glyph glyph-pad" }, PAD_WORDS[id] ?? id);
}

export function controlCells(c: ControlView): { keys: HTMLElement[]; pad: HTMLElement[] } {
  // WASD reads as one glyph, not four.
  const keys = c.id === "move" ? [keyGlyph("WASD")] : c.keys.map(keyGlyph);
  return { keys, pad: c.pad.map(padGlyphId) };
}
