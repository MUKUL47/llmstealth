import type { EntityId, GameEvent, World } from "@llmstealth/core";
import { Light } from "@llmstealth/gameplay-base";
import type { ClockLightView, EntityView } from "@llmstealth/render-canvas2d";
import { CLOCK_STEP_EVENT, Circuit, clockRunOf, clockStateOf, type ClockStepEvent } from "@llmstealth/world-rules";

// Host side of the clock-driven visuals (c1-l3): the sim only says "step X fired", so the page looks the step up in the
// level's clock and hands the renderer plain data: which lamps flare or strike, and how far a door's time lock has run.

const TICK_RATE = 20;
// Door changes a time lock can count down to.
const DOOR_FX = new Set(["unlock", "open", "lock", "close"]);

// Per entity, the share of the warning lead still left before a clock step changes it (EntityView.countdown).
export function clockCountdowns(w: World): Map<EntityId, number> {
  const out = new Map<EntityId, number>();
  const run = clockRunOf(w);
  const st = run && clockStateOf(w);
  if (!run || !st) return out;
  const see = (i: number, due: number) => {
    const s = run.steps[i];
    if (!s || s.warnLead <= 0) return;
    const left = due - w.tick;
    if (left < 0 || left > s.warnLead) return;
    for (const fx of s.fx) {
      if (!DOOR_FX.has(fx.do) || fx.target === 0) continue;
      const v = left / s.warnLead;
      out.set(fx.target, Math.min(out.get(fx.target) ?? 1, v));
    }
  };
  run.steps.forEach((_, i) => {
    if (st.next[i]! >= 0) see(i, st.next[i]!);
  });
  for (let k = 0; k < st.pending.length; k += 2) see(st.pending[k]!, st.pending[k + 1]!);
  return out;
}

function circuitLights(w: World, circuit: string): EntityId[] {
  if (!circuit || !w.componentType(Circuit.id)) return [];
  return w.query(Circuit, Light).filter((e) => w.get(e, Circuit)!.id === circuit);
}

interface Beat {
  kind: ClockLightView["kind"];
  lights: EntityId[];
  at: number;
  seconds: number;
}

// Beats are timed on the render clock (seconds), like every other render effect.
export class ClockLights {
  private beats: Beat[] = [];

  reset(): void {
    this.beats = [];
  }

  onEvent(w: World, e: GameEvent, time: number): void {
    if (e.type !== CLOCK_STEP_EVENT) return;
    const p = e.payload as ClockStepEvent;
    const step = clockRunOf(w)?.steps.find((s) => s.id === p.step);
    if (!step) return;
    step.fx.forEach((fx, j) => {
      if (!(j === 0 && p.skipped)) {
        if (fx.do === "light_pulse") this.add("pulse", circuitLights(w, fx.circuit), time, 0);
        else if (fx.do === "light_ramp") this.add("strike", circuitLights(w, fx.circuit), time, fx.ticks / TICK_RATE);
      }
      if (fx.lights !== "") this.add("strike", circuitLights(w, fx.lights), time, 0);
    });
  }

  private add(kind: Beat["kind"], lights: EntityId[], at: number, seconds: number): void {
    if (lights.length) this.beats.push({ kind, lights, at, seconds });
  }

  views(time: number): ClockLightView[] {
    this.beats = this.beats.filter((b) => time - b.at < Math.max(4, b.seconds + 4));
    return this.beats.map((b) => ({ kind: b.kind, lights: b.lights, age: time - b.at, seconds: b.seconds }));
  }
}

// A vehicle the clock removed still drives off screen: its last view is kept, disabled, for the renderer's leave.
export class DepartedVehicles {
  private last = new Map<EntityId, EntityView>();
  private gone = new Map<EntityId, { view: EntityView; until: number }>();

  reset(): void {
    this.last.clear();
    this.gone.clear();
  }

  // `isVehicle` says which views to keep; returns the views to draw in place of removed vehicles.
  update(entities: readonly EntityView[], isVehicle: (v: EntityView) => boolean, time: number, keepS = 6): EntityView[] {
    const now = new Set<EntityId>();
    for (const v of entities) {
      if (!isVehicle(v)) continue;
      now.add(v.id);
      this.last.set(v.id, v);
      this.gone.delete(v.id);
    }
    for (const [id, v] of this.last) {
      if (now.has(id)) continue;
      this.last.delete(id);
      this.gone.set(id, { view: { ...v, disabled: true }, until: time + keepS });
    }
    const out: EntityView[] = [];
    for (const [id, g] of this.gone) {
      if (time > g.until) this.gone.delete(id);
      else out.push(g.view);
    }
    return out;
  }
}
