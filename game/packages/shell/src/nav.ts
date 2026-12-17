export type Dir = "up" | "down" | "left" | "right";

export interface NavHooks {
  back(): void;
  tab(step: -1 | 1): void;
  menu(): void;
  moved?(): void;
}

const FOCUSABLE = "[data-focusable]";
const REPEAT_DELAY = 380;
const REPEAT_EVERY = 110;

// Keyboard and gamepad focus movement inside one root. Geometric nearest neighbour, so screens need no focus maps.
export class Nav {
  active = false;
  private opener: Event | undefined;
  private raf = 0;
  private prev: Record<string, boolean> = {};
  private heldSince: Record<string, number> = {};
  private lastRepeat: Record<string, number> = {};

  constructor(private root: HTMLElement, private hooks: NavHooks) {
    addEventListener("keydown", this.onKey, true);
    addEventListener("pointerdown", this.onPointer, true);
  }

  destroy() {
    removeEventListener("keydown", this.onKey, true);
    removeEventListener("pointerdown", this.onPointer, true);
    cancelAnimationFrame(this.raf);
  }

  start() {
    // The key or button that opened the shell must not also act inside it.
    // window.event is the event being dispatched right now, i.e. the key press that opened us, if any.
    this.opener = (globalThis as { event?: Event }).event;
    this.prev = this.padState() ?? {};
    if (!this.active) {
      this.active = true;
      this.raf = requestAnimationFrame(this.poll);
    }
  }

  stop() {
    this.active = false;
    cancelAnimationFrame(this.raf);
  }

  items(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.offsetParent !== null || e === document.activeElement);
  }

  focusFirst(scope: ParentNode = this.root) {
    const el = scope.querySelector<HTMLElement>("[data-autofocus]") ?? scope.querySelector<HTMLElement>(FOCUSABLE);
    el?.focus({ preventScroll: true });
  }

  move(dir: Dir) {
    const scope = this.root.querySelector<HTMLElement>("[data-modal]") ?? this.root;
    const all = [...scope.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || !all.includes(cur)) return all[0]?.focus();
    const c = cur.getBoundingClientRect();
    const cx = c.x + c.width / 2;
    const cy = c.y + c.height / 2;
    let best: HTMLElement | undefined;
    let bd = Infinity;
    for (const el of all) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      const vertical = dir === "up" || dir === "down";
      // Distance from the nearest edge on the travel axis, so wide rows and narrow tabs still line up.
      const along = dir === "up" ? c.top - r.bottom : dir === "down" ? r.top - c.bottom : dir === "left" ? c.left - r.right : r.left - c.right;
      const centreAlong = dir === "up" ? cy - (r.y + r.height / 2) : dir === "down" ? r.y + r.height / 2 - cy : dir === "left" ? cx - (r.x + r.width / 2) : r.x + r.width / 2 - cx;
      if (centreAlong <= 1) continue;
      const across = vertical ? Math.max(0, r.left - c.right, c.left - r.right) : Math.max(0, r.top - c.bottom, c.top - r.bottom);
      const d = Math.max(0, along) + across * 3;
      if (d < bd) {
        bd = d;
        best = el;
      }
    }
    best?.focus();
    best?.scrollIntoView?.({ block: "nearest" });
    if (best) this.hooks.moved?.();
  }

  private adjust(dir: -1 | 1): boolean {
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || !this.root.contains(cur) || !cur.hasAttribute("data-adjust")) return false;
    cur.dispatchEvent(new CustomEvent("shell:adjust", { detail: dir }));
    return true;
  }

  private setDevice(d: "kbd" | "pad") {
    if (this.root.dataset.input !== d) this.root.dataset.input = d;
  }

  private onPointer = () => this.setDevice("kbd");

  private onKey = (e: KeyboardEvent) => {
    if (!this.active) return;
    if (e === this.opener) return;
    this.setDevice("kbd");
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA") && e.key !== "Escape") return;
    const dirs: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
    const dir = dirs[e.key];
    let handled = true;
    if (dir) {
      if ((dir === "left" || dir === "right") && this.adjust(dir === "left" ? -1 : 1)) {
        /* adjusted */
      } else this.move(dir);
    } else if (e.key === "Escape" || e.key === "Backspace") {
      if (!e.repeat) this.hooks.back();
    } else if (e.key === "PageUp" || e.key === "q" || e.key === "Q") this.hooks.tab(-1);
    else if (e.key === "PageDown" || e.key === "e" || e.key === "E") this.hooks.tab(1);
    else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  private padState(): Record<string, boolean> | null {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p !== null);
    if (!pad) return null;
    const b = (i: number) => pad.buttons[i]?.pressed === true;
    const ax = (i: number) => pad.axes[i] ?? 0;
    return {
      up: b(12) || ax(1) < -0.6,
      down: b(13) || ax(1) > 0.6,
      left: b(14) || ax(0) < -0.6,
      right: b(15) || ax(0) > 0.6,
      a: b(0),
      b: b(1),
      lb: b(4),
      rb: b(5),
      start: b(9),
    };
  }

  // The right stick scrolls the panel under focus, or the page, so long lists need no focus hopping (U3-8).
  private stickScroll() {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p !== null);
    const ry = pad?.axes[3] ?? 0;
    if (Math.abs(ry) < 0.3) return;
    let el = document.activeElement as HTMLElement | null;
    while (el && el !== this.root && !(el.scrollHeight > el.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    const target = el && el !== this.root ? el : this.root.querySelector<HTMLElement>(".zoom");
    target?.scrollBy({ top: ry * 18 });
  }

  private poll = (now: number) => {
    if (!this.active) return;
    this.stickScroll();
    const st = this.padState();
    if (st) {
      for (const [k, down] of Object.entries(st)) {
        const was = this.prev[k] === true;
        if (down && !was) {
          this.heldSince[k] = now;
          this.lastRepeat[k] = now;
          this.press(k);
        } else if (down && (k === "up" || k === "down" || k === "left" || k === "right")) {
          // Held directions repeat, so a slider can sweep and long lists scroll.
          if (now - (this.heldSince[k] ?? now) > REPEAT_DELAY && now - (this.lastRepeat[k] ?? now) > REPEAT_EVERY) {
            this.lastRepeat[k] = now;
            this.press(k);
          }
        }
      }
      this.prev = st;
    }
    this.raf = requestAnimationFrame(this.poll);
  };

  private press(k: string) {
    this.setDevice("pad");
    const cur = document.activeElement as HTMLElement | null;
    if (k === "a") {
      if (cur && this.root.contains(cur)) cur.click();
      else this.focusFirst();
    } else if (k === "b") this.hooks.back();
    else if (k === "start") this.hooks.menu();
    else if (k === "lb") this.hooks.tab(-1);
    else if (k === "rb") this.hooks.tab(1);
    else if ((k === "left" || k === "right") && this.adjust(k === "left" ? -1 : 1)) return;
    else this.move(k as Dir);
  }
}
