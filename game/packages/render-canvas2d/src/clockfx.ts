import { tokenColor, type ArtPack, type ClockLightView, type EntityView, type IconDef } from "@llmstealth/render-api";
import type { Canvas2DApi } from "./draw.js";
import type { FlipClock } from "./polish.js";

// c1-l3 Records Vault: the heavy doors (vault, roll shutter, yard gate), the van, and the light changes the facility
// clock only announces on clock_step (STYLE.md "Clock-driven visuals"). Numbers live in tokens.fx.clock.

export interface ClockFxTokens {
  vault: { swingS: number; dialTicks: number; dialR: number; dialAt: [number, number]; lit: string; unlit: string; pointer: string };
  shutter: { rollS: number; thudS: number; housingY: number; dust: string; warn: string; warnHz: number };
  gate: { slideS: number };
  van: { leaveS: number; leaveTiles: number; shake: number; shakeHz: number; puffs: number; puffS: number; puffColor: string; puffAlpha: number };
  pulse: { s: number; beats: number; grow: number; alpha: number };
  strike: { s: number; tubeLen: number; tubeW: number; alpha: number; afterAlpha: number; fadeS: number };
}

export function clockFxTokens(art: ArtPack): ClockFxTokens | undefined {
  return (art.tokens.fx as { clock?: ClockFxTokens } | undefined)?.clock;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeInOut = (u: number) => u * u * (3 - 2 * u);

type HeavyKind = "vault" | "shutter" | "gate";
function heavyKind(art: ArtPack, sprite: string | undefined): HeavyKind | undefined {
  const tags = sprite ? art.entries.get(sprite)?.tags : undefined;
  if (!tags) return undefined;
  return tags.includes("vault") ? "vault" : tags.includes("shutter") ? "shutter" : tags.includes("gate") ? "gate" : undefined;
}

// 0 shut .. 1 open, eased over the door's own time; a door first seen open or shut does not animate.
function openShare(doors: FlipClock, e: Readonly<EntityView>, time: number, dur: number, reduced: boolean): { u: number; since: number } {
  const open = e.active === false;
  const f = doors.see(`h${e.id}`, open, time);
  const since = time - f.at;
  const k = reduced ? 1 : easeInOut(clamp01(since / Math.max(1e-3, dur)));
  return { u: open ? k : 1 - k, since };
}

// Draws the vault, shutter and gate; false for every other door so the plain door path runs.
export function drawHeavyDoor(api: Canvas2DApi, e: Readonly<EntityView>, doors: FlipClock): boolean {
  const { ctx, art, frame } = api;
  const kind = heavyKind(art, e.sprite);
  const icon = e.sprite ? art.icons.get(e.sprite) : undefined;
  const F = clockFxTokens(art);
  if (!kind || !icon || !art.drawer || !F) return false;
  const reduced = !!frame.reducedMotion;
  const dur = kind === "vault" ? F.vault.swingS : kind === "shutter" ? F.shutter.rollS : F.gate.slideS;
  const { u, since } = openShare(doors, e, frame.time, dur, reduced);
  const alpha = e.alpha ?? 1;
  const draw = (state: string | undefined, a = alpha) => art.drawer!.drawIcon(ctx, icon, art, { x: 0, y: 0, alpha: a, ...(state ? { state } : {}) });
  const shut = e.locked ? "locked" : undefined;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(rad(e.rot));
  // The shutter and gate stretch to the gap the level gave them; the icon is drawn at its default width.
  if (kind !== "vault" && e.edge) ctx.scale(e.edge.len / icon.size[0], 1);
  if (kind === "vault") {
    if (u <= 0) {
      draw(shut);
      drawDial(ctx, art, F, e, frame.time, reduced);
    } else if (u >= 1) draw("open");
    else {
      // The slab turns about its hinge at the -x end, into the vault (-y), dial and all.
      draw("frame");
      ctx.translate(-icon.size[0] / 2, 0);
      ctx.rotate((-Math.PI / 2) * u);
      ctx.translate(icon.size[0] / 2, 0);
      draw(undefined);
    }
  } else if (kind === "shutter") {
    if (u >= 1) draw("open");
    else if (u <= 0) draw(shut);
    else {
      // From above, the curtain shortens into its drum on the -y side as it rolls up.
      draw("frame");
      ctx.save();
      ctx.translate(0, F.shutter.housingY);
      ctx.scale(1, Math.max(0.02, 1 - u));
      ctx.translate(0, -F.shutter.housingY);
      draw(shut, alpha * (0.4 + 0.6 * (1 - u)));
      ctx.restore();
    }
    if (u <= 0 && since >= F.shutter.rollS && since < F.shutter.rollS + F.shutter.thudS && !reduced) shutterThud(ctx, art, F, icon, (since - F.shutter.rollS) / F.shutter.thudS);
    if (u >= 1 && e.countdown !== undefined) shutterWarn(ctx, art, F, icon, frame.time, reduced);
  } else {
    if (u >= 1) draw("open");
    else if (u <= 0) draw(shut);
    else {
      draw("frame");
      draw(shut, alpha * (1 - u));
      draw("open", alpha * u);
    }
  }
  ctx.restore();
  return true;
}

// The time lock: a pointer that creeps, then races, and a ring of ticks that fills through the clock's warning lead
// (EntityView.countdown 1 -> 0). Unlocked but still shut, every tick is lit; plain locked, the dial sits still.
function drawDial(ctx: CanvasRenderingContext2D, art: ArtPack, F: ClockFxTokens, e: Readonly<EntityView>, time: number, reduced: boolean): void {
  const V = F.vault;
  const [cx, cy] = V.dialAt;
  const n = V.dialTicks;
  const left = e.countdown;
  const lit = !e.locked ? n : left === undefined ? 0 : Math.min(n, Math.ceil((1 - left) * n));
  ctx.save();
  ctx.translate(cx, cy);
  if (lit > 0 || left !== undefined) {
    ctx.lineWidth = art.tokens.lines.thin ?? 0.035;
    ctx.lineCap = "round";
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (k / n) * Math.PI * 2;
      ctx.strokeStyle = tokenColor(art, k < lit ? V.lit : V.unlit);
      ctx.globalAlpha = k < lit ? 0.95 : 0.45;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * V.dialR * 1.08, Math.sin(a) * V.dialR * 1.08);
      ctx.lineTo(Math.cos(a) * V.dialR * 1.32, Math.sin(a) * V.dialR * 1.32);
      ctx.stroke();
    }
  }
  // Turns per second: still when locked with no countdown, 0.15 at the warning, about 1.4 as it fires.
  let ang = -Math.PI / 2;
  if (left !== undefined && e.locked && !reduced) {
    const v = 1 - left;
    ang += time * Math.PI * 2 * (0.15 + 1.25 * v * v);
  } else if (e.locked) ang += rad(e.id * 47);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = tokenColor(art, V.pointer);
  ctx.lineWidth = art.tokens.lines.thin ?? 0.035;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(ang) * V.dialR * 0.9, Math.sin(ang) * V.dialR * 0.9);
  ctx.stroke();
  ctx.restore();
}

// The curtain hitting the floor: a line of dust along its foot.
function shutterThud(ctx: CanvasRenderingContext2D, art: ArtPack, F: ClockFxTokens, icon: IconDef, v: number): void {
  const half = icon.size[0] / 2;
  ctx.save();
  ctx.fillStyle = tokenColor(art, F.shutter.dust);
  const n = Math.round(half * 4);
  for (let k = 0; k <= n; k++) {
    const x = -half + (k / n) * half * 2;
    for (const side of [-1, 1]) {
      ctx.globalAlpha = 0.45 * (1 - v);
      ctx.beginPath();
      ctx.arc(x + side * 0.05 * v, 0.12 * side + side * 0.18 * v, 0.03 + 0.06 * v, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// A clock step will drop the open shutter: its floor line blinks in the locked colour until it does.
function shutterWarn(ctx: CanvasRenderingContext2D, art: ArtPack, F: ClockFxTokens, icon: IconDef, time: number, reduced: boolean): void {
  const half = icon.size[0] / 2 - 0.04;
  ctx.save();
  ctx.strokeStyle = tokenColor(art, F.shutter.warn);
  ctx.globalAlpha = reduced ? 0.7 : 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(time * Math.PI * 2 * F.shutter.warnHz));
  ctx.lineWidth = art.tokens.lines.thin ?? 0.035;
  ctx.setLineDash([0.16, 0.16]);
  ctx.beginPath();
  ctx.moveTo(-half, 0);
  ctx.lineTo(half, 0);
  ctx.stroke();
  ctx.restore();
}

// ---------- the van ----------

export interface VehiclePose {
  dx: number;
  dy: number;
  alpha: number;
  // Driving off: 0..1 of the leave; absent while it idles.
  leave?: number;
}

export const isVehicle = (art: ArtPack, sprite: string | undefined): boolean => !!sprite && !!art.entries.get(sprite)?.tags.includes("vehicle") && art.entries.get(sprite)?.category === "prop";

// Idling: a small engine shake. Disabled (the clock took it away, or the host keeps a removed one for its exit): it
// drives off along its facing, slow then fast, and fades at the end. undefined once it is gone.
export function vehiclePose(F: ClockFxTokens, doors: FlipClock, e: Readonly<EntityView>, time: number, reduced: boolean): VehiclePose | undefined {
  const V = F.van;
  const leaving = e.disabled === true;
  const f = doors.see(`v${e.id}`, leaving, time);
  if (!leaving) {
    if (reduced) return { dx: 0, dy: 0, alpha: e.alpha ?? 1 };
    const s = V.shake * Math.sin(time * Math.PI * 2 * V.shakeHz + e.id);
    const a = rad(e.rot);
    return { dx: -Math.sin(a) * s, dy: Math.cos(a) * s, alpha: e.alpha ?? 1 };
  }
  const u = (time - f.at) / V.leaveS;
  if (!(u >= 0 && u < 1)) return undefined;
  const d = V.leaveTiles * u * u;
  const a = rad(e.rot);
  const fade = u > 0.7 ? (1 - u) / 0.3 : 1;
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, alpha: (e.alpha ?? 1) * fade, leave: u };
}

// Exhaust from the rear (-x end) on one side: a few puffs drifting back and growing; thicker while it pulls away.
export function drawExhaust(ctx: CanvasRenderingContext2D, art: ArtPack, F: ClockFxTokens, icon: IconDef, e: Readonly<EntityView>, pose: VehiclePose, time: number, reduced: boolean): void {
  if (reduced) return;
  const V = F.van;
  const n = pose.leave === undefined ? V.puffs : V.puffs * 2;
  const period = pose.leave === undefined ? V.puffS : V.puffS * 0.5;
  ctx.save();
  ctx.translate(e.x + pose.dx, e.y + pose.dy);
  ctx.rotate(rad(e.rot));
  ctx.fillStyle = tokenColor(art, V.puffColor);
  const rearX = -icon.size[0] / 2;
  const sideY = icon.size[1] * 0.3;
  for (let k = 0; k < n; k++) {
    const p = (time / period + k / n + e.id * 0.37) % 1;
    const drift = Math.sin((k + 1) * 2.3 + time * 0.7) * 0.12 * p;
    ctx.globalAlpha = V.puffAlpha * pose.alpha * (1 - p) * (pose.leave === undefined ? 1 : 1.3);
    ctx.beginPath();
    ctx.arc(rearX - 0.15 - 0.9 * p, sideY + drift, 0.05 + 0.2 * p, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- clock lights ----------

// light_pulse: each lamp of the circuit flares `beats` times over pulse.s. light_ramp and a step's `lights`: the
// fluorescent tubes strike (ends glow, stutter, catch), then fade to a faint tube while the sim's light ramps up.
export function drawClockLights(api: Canvas2DApi, onFloor: readonly Readonly<EntityView>[], list: readonly ClockLightView[] | undefined): void {
  const { ctx, art, frame } = api;
  const F = clockFxTokens(art);
  if (!F || !list?.length) return;
  const byId = new Map(onFloor.map((e) => [e.id, e]));
  const reduced = !!frame.reducedMotion;
  ctx.save();
  for (const c of list) {
    for (const id of c.lights) {
      const e = byId.get(id);
      if (!e?.light) continue;
      const col = tokenColor(art, e.light.color);
      if (c.kind === "pulse") pulse(ctx, F, e, col, c.age, reduced);
      else strike(ctx, art, F, e, col, c.age, c.seconds, reduced);
    }
  }
  ctx.restore();
}

function pulse(ctx: CanvasRenderingContext2D, F: ClockFxTokens, e: Readonly<EntityView>, col: string, age: number, reduced: boolean): void {
  const P = F.pulse;
  const u = age / P.s;
  if (!(u >= 0 && u < 1) || !e.light) return;
  // Reduced motion: one soft swell instead of the beats.
  const env = reduced ? Math.sin(Math.PI * u) : Math.max(0, Math.sin(Math.PI * u * P.beats * 2)) * (1 - u * 0.5);
  const r = e.light.radius * (0.55 + P.grow * u);
  const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = P.alpha * env;
  ctx.fillStyle = g;
  ctx.fillRect(e.x - r, e.y - r, 2 * r, 2 * r);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 0.6 * env;
  ctx.strokeStyle = col;
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  ctx.arc(e.x, e.y, 0.25 + 1.2 * u, 0, Math.PI * 2);
  ctx.stroke();
}

// A fluorescent's start: the tube ends glow first, then it stutters on, then holds. Seeded by the lamp id so a row of
// tubes never catches in step.
function strike(ctx: CanvasRenderingContext2D, art: ArtPack, F: ClockFxTokens, e: Readonly<EntityView>, col: string, age: number, seconds: number, reduced: boolean): void {
  const S = F.strike;
  const end = Math.max(S.s, seconds) + S.fadeS;
  if (!(age >= 0 && age < end)) return;
  const lag = ((e.id * 0.61803) % 1) * 0.35;
  const t = age - lag;
  if (t < 0) return;
  const k = t / S.s;
  let body = 0;
  let ends = 0;
  if (reduced) body = clamp01(k);
  else if (k < 0.3) ends = 0.5 + 0.5 * Math.sin(t * 40);
  else if (k < 1) {
    ends = 1;
    body = Math.sin(t * 53 + e.id) > 0.2 ? 1 : 0.15;
  } else body = 1;
  // Full while it strikes, easing to afterAlpha while the sim's light ramps up, then gone over fadeS.
  const hold = Math.max(S.s, seconds);
  const fade = t < S.s ? 1 : age < hold ? 1 - (1 - S.afterAlpha) * clamp01((t - S.s) / Math.max(1e-3, hold - S.s)) : S.afterAlpha * (1 - (age - hold) / S.fadeS);
  const a = rad(e.rot);
  const L2 = S.tubeLen / 2;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(a);
  ctx.lineCap = "round";
  if (body > 0) {
    ctx.globalCompositeOperation = "screen";
    ctx.strokeStyle = col;
    ctx.globalAlpha = S.alpha * body * fade;
    ctx.lineWidth = S.tubeW * 3;
    ctx.beginPath();
    ctx.moveTo(-L2, 0);
    ctx.lineTo(L2, 0);
    ctx.stroke();
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.strokeStyle = tokenColor(art, "hud.text");
  ctx.lineWidth = S.tubeW;
  ctx.globalAlpha = Math.max(body * S.alpha, 0.25) * fade;
  ctx.beginPath();
  ctx.moveTo(-L2, 0);
  ctx.lineTo(L2, 0);
  ctx.stroke();
  if (ends > 0) {
    ctx.fillStyle = col;
    ctx.globalAlpha = S.alpha * ends * fade;
    for (const x of [-L2, L2]) {
      ctx.beginPath();
      ctx.arc(x, 0, S.tubeW * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
