// Feedback for a click-to-move order (loop 1, UX critic 3, after Shadow Tactics and Desperados III): a floor ring at
// the destination that pops once and stays until arrival, a dotted path, and a red cross with "Can't reach" where an
// unreachable click landed. An SVG layer over the canvas, so the renderer is untouched.
import type { Pt } from "./click-path.js";

export const POP_S = 0.3;
export const MISS_S = 1.4;
const RING_TILES = 0.38;
const SEGMENTS = 20;
const NS = "http://www.w3.org/2000/svg";

export interface MarkerState {
  dest: Pt;
  path: Pt[];
  at: number;
  run: boolean;
  // The click was not reached; the ring (amber) marks where the walk really ends. No cross: he is moving.
  near?: boolean;
}

// Depth-tested floor meshes for the ring and path (marker-floor.ts); without one the SVG layer draws them.
export interface MarkerFloor {
  show(at: Pt, r: number, color: string, path: readonly Pt[]): void;
  hide(): void;
}

// Pop scale for the ring: 1.7x shrinking to 1 over POP_S.
export function popScale(age: number): number {
  const u = Math.min(1, Math.max(0, age / POP_S));
  return 1 + 0.7 * (1 - u) * (1 - u);
}

const ringColor = (s: MarkerState) => (s.near ? "rgb(255,196,120)" : s.run ? "rgb(255,226,150)" : "rgb(214,240,232)");
// A note with no cross (a door the walk stops at) reads longer than the refusal.
const NOTE_S = 2.6;

export class MoveMarker {
  private svg: SVGSVGElement;
  private ring: SVGPolygonElement;
  private line: SVGPolylineElement;
  private cross: SVGPathElement;
  private label: SVGTextElement;
  private state: MarkerState | undefined;
  private missAt = -Infinity;
  private miss: Pt | undefined;
  private missText = "Can't reach";
  private cross_ = true;

  constructor(parent: HTMLElement = document.body) {
    this.svg = document.createElementNS(NS, "svg");
    this.svg.setAttribute("aria-hidden", "true");
    Object.assign(this.svg.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "3", overflow: "visible" });
    const el = <K extends keyof SVGElementTagNameMap>(k: K, attrs: Record<string, string>) => {
      const e = document.createElementNS(NS, k);
      for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, v);
      this.svg.append(e);
      return e;
    };
    this.line = el("polyline", { fill: "none", stroke: "rgba(214,240,232,0.75)", "stroke-width": "2.5", "stroke-dasharray": "2 7", "stroke-linecap": "round" });
    this.ring = el("polygon", { fill: "rgba(214,240,232,0.12)", stroke: "rgba(214,240,232,0.95)", "stroke-width": "2.5", "paint-order": "stroke" });
    this.cross = el("path", { fill: "none", stroke: "#ff5a4a", "stroke-width": "4", "stroke-linecap": "round" });
    this.label = el("text", { fill: "#ffb3aa", "font-size": "13", "font-family": "system-ui, sans-serif", "font-weight": "600", "text-anchor": "middle", stroke: "rgba(0,0,0,0.7)", "stroke-width": "3", "paint-order": "stroke" });
    this.label.textContent = "Can't reach";
    parent.append(this.svg);
    this.hide();
  }

  set(s: MarkerState): void {
    this.state = s;
  }

  // Arrival or a cancel: the ring and path go; a recent miss cross keeps fading on its own clock.
  clear(): void {
    this.state = undefined;
  }

  // A click that gives no walk at all: only the cross and why, and the order (if any) is dropped.
  missOnly(p: Pt, now: number, text = "Can't reach"): void {
    this.state = undefined;
    this.note(p, now, text, true);
  }

  // Words at a floor point, with or without the red cross; the walk order is kept.
  note(p: Pt, now: number, text: string, cross = false): void {
    this.miss = p;
    this.missAt = now;
    this.missText = text;
    this.cross_ = cross;
  }

  draw(project: (p: Pt) => { x: number; y: number }, from: Pt | undefined, now: number, floor?: MarkerFloor): void {
    const s = this.state;
    if (s && floor) {
      this.ring.style.display = "none";
      this.line.style.display = "none";
      floor.show(s.dest, popScale(now - s.at) * RING_TILES, ringColor(s), from ? [from, ...s.path] : s.path);
    } else if (s) {
      const k = popScale(now - s.at) * RING_TILES;
      const pts: string[] = [];
      for (let i = 0; i < SEGMENTS; i++) {
        const a = (i / SEGMENTS) * Math.PI * 2;
        const p = project({ x: s.dest.x + Math.cos(a) * k, y: s.dest.y + Math.sin(a) * k });
        pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
      }
      this.ring.setAttribute("points", pts.join(" "));
      this.ring.setAttribute("stroke", ringColor(s));
      this.ring.style.display = "";
      const line = (from ? [from, ...s.path] : s.path).map(project);
      this.line.setAttribute("points", line.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "));
      this.line.style.display = line.length > 1 ? "" : "none";
    } else {
      this.ring.style.display = "none";
      this.line.style.display = "none";
      floor?.hide();
    }
    const age = now - this.missAt;
    const life = this.cross_ ? MISS_S : NOTE_S;
    if (this.miss && age < life) {
      const c = project(this.miss);
      const r = 9;
      this.cross.setAttribute("d", `M${c.x - r},${c.y - r}L${c.x + r},${c.y + r}M${c.x + r},${c.y - r}L${c.x - r},${c.y + r}`);
      const o = String(Math.min(1, (life - age) / 0.4));
      this.cross.style.opacity = o;
      this.label.style.opacity = o;
      if (this.label.textContent !== this.missText) this.label.textContent = this.missText;
      this.label.setAttribute("fill", this.cross_ ? "#ffb3aa" : "#ffe0b0");
      this.label.setAttribute("x", String(c.x));
      this.label.setAttribute("y", String(c.y - (this.cross_ ? 16 : 30)));
      this.cross.style.display = this.cross_ ? "" : "none";
      this.label.style.display = "";
    } else {
      this.cross.style.display = "none";
      this.label.style.display = "none";
    }
  }

  hide(): void {
    for (const e of [this.ring, this.line, this.cross, this.label]) e.style.display = "none";
  }

  dispose(): void {
    this.svg.remove();
  }
}
