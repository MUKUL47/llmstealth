import { UNITS_PER_TILE as U, tileToUnits, truncDiv, type ComponentType, type EntityId, type GameEvent, type TickContext, type World } from "@llmstealth/core";
import { Light, Transform } from "@llmstealth/gameplay-base";
import { centreOf } from "@llmstealth/actions";
import type { DeviceSpec, DistractionsConfig } from "./config.js";
import { countTrick, emitStimulus, lowered } from "./stimulus.js";
import { pocket } from "./throw.js";
import {
  DISTRACTION_EVENTS as EV,
  Device,
  type DeviceEvent,
  type DeviceRefusal,
  type DeviceRefusedEvent,
  type DeviceStoppedEvent,
  type StopReason,
} from "./state.js";

// Read by component id so distractions never depends on world-rules.
type CircuitLike = { id: string; powered: boolean };
function circuitOf(w: World, e: EntityId): CircuitLike | undefined {
  const t = w.componentType("circuit") as ComponentType<CircuitLike> | undefined;
  return t ? w.get(e, t) : undefined;
}

export function devicePowered(w: World, e: EntityId): boolean {
  return circuitOf(w, e)?.powered ?? true;
}

function roleOf(w: World, e: EntityId): string | undefined {
  const t = w.componentType("role") as ComponentType<{ kind: string }> | undefined;
  return t ? w.get(e, t)?.kind : undefined;
}

const floorOf = (w: World, e: EntityId) => w.get(e, Transform)?.floor ?? 0;

// Generic aliases, so an NPC or a prompt can say "trigger" / "reset" without knowing the device's own verbs.
export const TRIGGER_ALIAS = "trigger";
export const RESET_ALIAS = "reset";

type Ctx = Pick<TickContext, "world" | "bus" | "tick">;

function refuse(c: Ctx, device: EntityId, d: Device, actor: EntityId, reason: DeviceRefusal, parent?: GameEvent): void {
  c.bus.emit<DeviceRefusedEvent>(EV.deviceRefused, { device, kind: d.kind, actor, reason, tick: c.tick }, parent);
}

export function triggerDevice(c: Ctx, cfg: DistractionsConfig, device: EntityId, actor: EntityId, parent?: GameEvent): boolean {
  const w = c.world;
  const d = w.get(device, Device);
  if (!d) return false;
  const spec = cfg.devices[d.kind];
  if (!spec) return refuse(c, device, d, actor, "unknown_kind", parent), false;
  if (d.state === "armed" || d.state === "on") return refuse(c, device, d, actor, "busy", parent), false;
  if (d.state === "cooldown") return refuse(c, device, d, actor, "cooldown", parent), false;
  if (spec.needsPower && !devicePowered(w, device)) return refuse(c, device, d, actor, "no_power", parent), false;
  d.actor = actor;
  d.repeat = countTrick(w, `${actor}:${spec.stimulus}`, c.tick, cfg.abuse.windowTicks);
  d.priority = lowered(cfg.stimuli[spec.stimulus]!.priority, d.repeat, cfg.abuse);
  if (spec.delayTicks > 0) {
    d.state = "armed";
    d.timer = spec.delayTicks;
    c.bus.emit<DeviceEvent>(EV.deviceArmed, { device, kind: d.kind, actor, tick: c.tick }, parent);
  } else turnOn(c, device, d, spec, parent);
  return true;
}

function turnOn(c: Ctx, device: EntityId, d: Device, spec: DeviceSpec, parent?: GameEvent): void {
  d.state = "on";
  d.timer = spec.durationTicks;
  d.pulse = 0;
  c.bus.emit<DeviceEvent>(EV.deviceStarted, { device, kind: d.kind, actor: d.actor, tick: c.tick }, parent);
}

export function stopDevice(c: Ctx, cfg: DistractionsConfig, device: EntityId, actor: EntityId, why: StopReason, parent?: GameEvent): boolean {
  const d = c.world.get(device, Device);
  if (!d || (d.state !== "on" && d.state !== "armed")) return false;
  const spec = cfg.devices[d.kind];
  d.state = spec && spec.cooldownTicks > 0 ? "cooldown" : "idle";
  d.timer = spec?.cooldownTicks ?? 0;
  d.pulse = 0;
  c.bus.emit<DeviceStoppedEvent>(EV.deviceStopped, { device, kind: d.kind, actor, why, tick: c.tick }, parent);
  return true;
}

function pulse(c: Ctx, cfg: DistractionsConfig, device: EntityId, d: Device, spec: DeviceSpec): void {
  const p = centreOf(c.world, device);
  if (!p) return;
  emitStimulus(c, { def: cfg.stimuli[spec.stimulus]!, x: p.x, y: p.y, floor: floorOf(c.world, device), source: device, actor: d.actor, repeat: d.repeat, priority: d.priority });
}

// One tick of every device: delays run out, running ones pulse and time out, a lost circuit stops them.
export function tickDevices(c: Ctx, cfg: DistractionsConfig): void {
  const w = c.world;
  for (const e of w.query(Device as ComponentType<unknown>)) {
    const d = w.get(e, Device)!;
    const spec = cfg.devices[d.kind];
    if (!spec || d.state === "idle") continue;
    if (d.state === "cooldown") {
      if (--d.timer <= 0) {
        d.state = "idle";
        d.timer = 0;
      }
      continue;
    }
    if (spec.needsPower && !devicePowered(w, e)) {
      stopDevice(c, cfg, e, 0, "power");
      continue;
    }
    if (d.state === "armed") {
      if (--d.timer > 0) continue;
      turnOn(c, e, d, spec);
    }
    if (d.pulse === 0) pulse(c, cfg, e, d, spec);
    d.pulse = d.pulse + 1 >= spec.pulseTicks ? 0 : d.pulse + 1;
    if (spec.durationTicks > 0 && --d.timer <= 0) stopDevice(c, cfg, e, 0, "duration");
  }
}

// A finished interact or an NPC's use: a device's trigger verb starts it, its reset verb stops it; an NPC's "pickup" on
// a landed throwable pockets it.
export function useDevice(c: Ctx, cfg: DistractionsConfig, actor: EntityId, target: EntityId, verb: string, parent?: GameEvent, byNpc = false): void {
  if (byNpc && verb === "pickup" && pocket(c, cfg, actor, target, parent)) return;
  const d = c.world.get(target, Device);
  const spec = d && cfg.devices[d.kind];
  if (!d || !spec) return;
  if (verb === spec.resetVerb || verb === RESET_ALIAS) stopDevice(c, cfg, target, actor, "reset", parent);
  else if (verb === spec.triggerVerb || verb === TRIGGER_ALIAS) triggerDevice(c, cfg, target, actor, parent);
}

// ---- lights

function centroid(w: World, lights: EntityId[]): { x: number; y: number } | undefined {
  if (lights.length === 0) return undefined;
  let sx = 0;
  let sy = 0;
  for (const e of lights) {
    const t = w.get(e, Transform)!;
    sx += tileToUnits(Math.floor(t.x)) + U / 2;
    sy += tileToUnits(Math.floor(t.y)) + U / 2;
  }
  return { x: truncDiv(sx, lights.length), y: truncDiv(sy, lights.length) };
}

// The stimulus sits at the middle of the lights that changed (the room going dark), else at the switch or fuse box,
// which is also the source an NPC relights.
function lightsStimulus(c: Ctx, cfg: DistractionsConfig, id: string, lights: EntityId[], at: EntityId, actor: EntityId, parent: GameEvent): void {
  const def = id === "" ? undefined : cfg.stimuli[id];
  if (!def) return;
  const w = c.world;
  const role = roleOf(w, actor);
  if (role !== undefined && !cfg.lights.byRoles.includes(role)) return;
  const p = centroid(w, lights) ?? centreOf(w, at);
  if (!p) return;
  const floor = lights.length > 0 ? floorOf(w, lights[0]!) : floorOf(w, at);
  const repeat = countTrick(w, `${actor}:${id}`, c.tick, cfg.abuse.windowTicks);
  emitStimulus(c, { def, x: p.x, y: p.y, floor, source: at, actor, repeat, priority: lowered(def.priority, repeat, cfg.abuse) }, parent);
}

export function onLightsSwitched(c: Ctx, cfg: DistractionsConfig, ev: GameEvent): void {
  const p = ev.payload as { group: string; on: boolean; switch: EntityId; actor: EntityId };
  if (p.on) return;
  const w = c.world;
  const lights = w.query(Light as ComponentType<unknown>).filter((e) => w.get(e, Light)!.group === p.group);
  lightsStimulus(c, cfg, cfg.lights.off, lights, p.switch, p.actor, ev);
}

export function onPowerCut(c: Ctx, cfg: DistractionsConfig, ev: GameEvent): void {
  const p = ev.payload as { circuit: string; box: EntityId; actor: EntityId };
  const w = c.world;
  const lights = w.query(Light as ComponentType<unknown>).filter((e) => circuitOf(w, e)?.id === p.circuit);
  lightsStimulus(c, cfg, cfg.lights.powerCut, lights, p.box, p.actor, ev);
}
