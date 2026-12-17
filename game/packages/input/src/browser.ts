import type { RawFrame, PadFrame } from "./sample.js";
import type { Bindings } from "./bindings.js";

// Structural stand-ins for the DOM types, so this package builds without lib.dom and the web app passes `window`
// and `navigator` in.
interface KeyEventLike {
  code: string;
  repeat: boolean;
  preventDefault(): void;
}
interface MouseEventLike {
  button: number;
}
interface GamepadLike {
  connected: boolean;
  id: string;
  mapping: string;
  axes: readonly number[];
  buttons: readonly { pressed: boolean }[];
}
export interface BrowserHost {
  addEventListener(type: string, fn: (e: never) => void): void;
  removeEventListener(type: string, fn: (e: never) => void): void;
}
export interface NavigatorLike {
  getGamepads?(): readonly (GamepadLike | null)[];
}

export type PadStatus = { state: "none" } | { state: "connected"; id: string; standard: boolean };

// Collects raw device state between ticks. The game loop calls frame() once per 20 Hz tick and feeds it to sample().
export class BrowserInput {
  private keys = new Set<string>();
  private mouse = new Set<number>();
  // Keys pressed and released between two ticks still count once, or a quick tap would be lost at 20 Hz.
  private tapped = new Set<string>();
  private mouseTapped = new Set<number>();
  // Pad buttons seen down by poll() since the last frame(): a tap shorter than one 20 Hz tick still counts.
  private padTapped = new Set<number>();
  private padPrev: boolean[] = [];
  private off: (() => void)[] = [];
  // The device used last, for prompt glyphs and for whether the mouse or the right stick aims.
  lastDevice: "keys" | "pad" = "keys";

  constructor(
    private host: BrowserHost,
    private nav: NavigatorLike,
    private bindings: () => Bindings,
    mouseTarget?: BrowserHost,
  ) {
    const on = <E>(t: BrowserHost, type: string, fn: (e: E) => void) => {
      t.addEventListener(type, fn as (e: never) => void);
      this.off.push(() => t.removeEventListener(type, fn as (e: never) => void));
    };
    on<KeyEventLike>(host, "keydown", (e) => {
      // Bound keys must not scroll the page (arrows, space) or trigger browser shortcuts.
      if (this.isBound(e.code)) e.preventDefault();
      this.lastDevice = "keys";
      if (e.repeat) return;
      this.keys.add(e.code);
      this.tapped.add(e.code);
    });
    on<KeyEventLike>(host, "keyup", (e) => this.keys.delete(e.code));
    // Keyup never arrives for keys released while the tab is in the background; without this they stay stuck down.
    on(host, "blur", () => {
      this.keys.clear();
      this.mouse.clear();
    });
    if (mouseTarget) {
      on(mouseTarget, "mousemove", () => (this.lastDevice = "keys"));
      on<MouseEventLike>(mouseTarget, "mousedown", (e) => {
        this.lastDevice = "keys";
        this.mouse.add(e.button);
        this.mouseTapped.add(e.button);
      });
      on<MouseEventLike>(host, "mouseup", (e) => this.mouse.delete(e.button));
    }
  }

  private isBound(code: string): boolean {
    return Object.values(this.bindings().keys).some((l) => l?.includes(code));
  }

  // Browsers hide every pad until a button is pressed on it after the page loads (an anti-fingerprinting rule), so
  // "none" means "press any button on the controller", not "no controller plugged in".
  private pad(): GamepadLike | undefined {
    const pads = (this.nav.getGamepads?.() ?? []).filter((g): g is GamepadLike => !!g && g.connected);
    return pads.find((g) => g.mapping === "standard") ?? pads[0];
  }

  padStatus(): PadStatus {
    const p = this.pad();
    return p ? { state: "connected", id: p.id, standard: p.mapping === "standard" } : { state: "none" };
  }

  // Call once per animation frame. Browsers have no gamepad events for buttons or sticks, so pads are only seen by
  // polling; this also notes which device was used last.
  poll(): void {
    const p = this.pad();
    if (!p) {
      this.padPrev = [];
      return;
    }
    const now = p.buttons.map((b) => b.pressed);
    now.forEach((d, i) => {
      if (d) this.padTapped.add(i);
      if (d && !this.padPrev[i]) this.lastDevice = "pad";
    });
    this.padPrev = now;
    // Only a clear push counts, so a drifting stick does not steal the glyphs from the keyboard.
    if (p.axes.some((a) => Math.abs(a) > 0.5)) this.lastDevice = "pad";
  }

  frame(): RawFrame {
    this.poll();
    const p = this.pad();
    const pad: PadFrame | null = p ? { axes: [...p.axes], pressed: p.buttons.map((b, i) => b.pressed || this.padTapped.has(i)) } : null;
    this.padTapped.clear();
    const keys = [...new Set([...this.keys, ...this.tapped])].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const mouse = [...new Set([...this.mouse, ...this.mouseTapped])].sort((a, b) => a - b);
    this.tapped.clear();
    this.mouseTapped.clear();
    return { keys, mouse, pad };
  }

  dispose(): void {
    for (const f of this.off) f();
    this.off = [];
  }
}
