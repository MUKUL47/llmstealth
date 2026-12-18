// Stealth feedback (loop 2 FIXLIST C4, gameplay 4): a faint floor ring for each of the player's footsteps, sized by the
// sim's own hearing rule, and a near-miss cue when a guard's meter rose and drained without spotting him. An SVG layer
// over the canvas like the move marker, so the renderer is untouched.
import type { Pt } from "./click-path.js";

const NS = "http://www.w3.org/2000/svg";
const RING_S = 0.7;
const MISS_S = 1.6;
const SEGMENTS = 36;
const MAX_RINGS = 6;

// The sim's hearing reach for one noise, in tiles: the source radius (already scaled by the floor under the step) times
// the listener's range, as senses/hearing.ts hearLevel computes it before walls. 0 means nobody hears it.
export function hearingReachTiles(radiusUnits: number, rangePermille: number, unitsPerTile: number): number {
  if (radiusUnits <= 0 || rangePermille <= 0) return 0;
  return Math.trunc((radiusUnits * rangePermille) / 1000) / unitsPerTile;
}

// Per observer: a meter that rose to at least `peak` and drained to `clear` without reaching spotted is a near miss.
export class NearMissTracker {
  private peaks = new Map<number, { peak: number; spotted: boolean }>();
  constructor(
    readonly peak = 0.34,
    readonly clear = 0.02,
  ) {}

  // Returns the observers whose near miss ended this update.
  update(observers: readonly { id: number; meter: number; stage: string }[]): number[] {
    const out: number[] = [];
    for (const o of observers) {
      const s = this.peaks.get(o.id) ?? { peak: 0, spotted: false };
      s.peak = Math.max(s.peak, o.meter);
      if (o.stage === "spotted") s.spotted = true;
      if (o.meter <= this.clear) {
        if (s.peak >= this.peak && !s.spotted) out.push(o.id);
        s.peak = 0;
        s.spotted = false;
      }
      this.peaks.set(o.id, s);
    }
    return out;
  }

  reset(): void {
    this.peaks.clear();
  }
}

interface Ring {
  at: Pt;
  r: number;
  t: number;
  loud: boolean;
}

export class NoiseRings {
  private svg: SVGSVGElement;
  private rings: SVGPolygonElement[] = [];
  private missRing: SVGPolygonElement;
  private missText: SVGTextElement;
  private live: Ring[] = [];
  private miss: { at: Pt; t: number } | undefined;

  constructor(parent: HTMLElement = document.body) {
    this.svg = document.createElementNS(NS, "svg");
    this.svg.setAttribute("aria-hidden", "true");
    Object.assign(this.svg.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "2", overflow: "visible" });
    for (let i = 0; i < MAX_RINGS; i++) {
      const p = document.createElementNS(NS, "polygon");
      p.setAttribute("fill", "none");
      p.setAttribute("stroke-width", "1.5");
      p.style.display = "none";
      this.svg.append(p);
      this.rings.push(p);
    }
    this.missRing = document.createElementNS(NS, "polygon");
    this.missRing.setAttribute("fill", "none");
    this.missRing.setAttribute("stroke", "rgb(190,230,255)");
    this.missRing.setAttribute("stroke-width", "2");
    this.missText = document.createElementNS(NS, "text");
    Object.entries({ fill: "rgb(210,236,255)", "font-size": "13", "font-family": "system-ui, sans-serif", "font-weight": "600", "text-anchor": "middle", stroke: "rgba(0,0,0,0.65)", "stroke-width": "3", "paint-order": "stroke" }).forEach(([k, v]) => this.missText.setAttribute(k, v));
    this.missText.textContent = "Close call";
    this.svg.append(this.missRing, this.missText);
    parent.append(this.svg);
    this.hide();
  }

  // One footstep the sim emitted; `loud` marks a step that sends a guard to look (a run on a hard floor).
  step(at: Pt, reachTiles: number, now: number, loud = false): void {
    if (reachTiles <= 0) return;
    this.live.push({ at, r: reachTiles, t: now, loud });
    if (this.live.length > MAX_RINGS) this.live.shift();
  }

  nearMiss(at: Pt, now: number): void {
    this.miss = { at, t: now };
  }

  reset(): void {
    this.live.length = 0;
    this.miss = undefined;
    this.hide();
  }

  draw(project: (p: Pt) => { x: number; y: number }, now: number, reducedMotion = false): void {
    const poly = (c: Pt, r: number) => {
      const pts: string[] = [];
      for (let i = 0; i < SEGMENTS; i++) {
        const a = (i / SEGMENTS) * Math.PI * 2;
        const p = project({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
        pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
      }
      return pts.join(" ");
    };
    this.live = this.live.filter((r) => now - r.t < RING_S);
    this.rings.forEach((el, i) => {
      const r = this.live[i];
      if (!r) return void (el.style.display = "none");
      const u = (now - r.t) / RING_S;
      // Grows to the true reach, then holds there as it fades: the edge the player reads is the hearing edge.
      const k = reducedMotion ? 1 : Math.min(1, 0.55 + u * 1.2);
      el.setAttribute("points", poly(r.at, r.r * k));
      el.setAttribute("stroke", r.loud ? "rgb(255,214,150)" : "rgb(220,232,240)");
      el.style.opacity = String((r.loud ? 0.55 : 0.32) * (1 - u));
      el.style.display = "";
    });
    const m = this.miss;
    if (m && now - m.t < MISS_S) {
      const u = (now - m.t) / MISS_S;
      this.missRing.setAttribute("points", poly(m.at, reducedMotion ? 0.9 : 0.5 + u * 0.8));
      this.missRing.style.opacity = String(0.8 * (1 - u));
      const c = project(m.at);
      this.missText.setAttribute("x", c.x.toFixed(1));
      this.missText.setAttribute("y", (c.y - 46).toFixed(1));
      this.missText.style.opacity = String(Math.min(1, (1 - u) * 2));
      this.missRing.style.display = "";
      this.missText.style.display = "";
    } else {
      this.missRing.style.display = "none";
      this.missText.style.display = "none";
    }
  }

  hide(): void {
    for (const e of [...this.rings, this.missRing, this.missText]) e.style.display = "none";
  }

  dispose(): void {
    this.svg.remove();
  }
}
