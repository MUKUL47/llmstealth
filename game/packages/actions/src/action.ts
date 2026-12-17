import { Registry, type Command, type EntityId, type TickContext, type World } from "@llmstealth/core";
import { ActorAction } from "./state.js";

export type ActionStatus = "running" | "done" | "failed";
export type EndReason = "done" | "failed" | "cancelled" | "interrupted";
export type Refusal = { refused: string };

// One interface for every verb, for the player, NPCs and the director. `args` comes from a command payload and is
// checked by parse() before anything else sees it; whatever an action must remember goes into the actor's slot.
export interface Action<A = unknown> {
  id: string;
  // Ticks the action runs before it is done; 0 means it runs until tick() says otherwise (movement).
  duration(slot: ActorAction, world?: World): number;
  // Another start may replace it; otherwise the new start is refused as "busy".
  interruptible: boolean;
  parse(payload: unknown): A | Refusal;
  canStart(world: World, actor: EntityId, args: A): true | Refusal;
  start(ctx: TickContext, actor: EntityId, args: A, slot: ActorAction): void;
  // A repeated command for the action already running (a new stick angle) updates it instead of restarting it.
  update?(ctx: TickContext, actor: EntityId, args: A, slot: ActorAction): void;
  // Runs for every parsed command before the noop and start checks, for state that must change even when standing
  // still (crouching or turning in place).
  onCommand?(ctx: TickContext, actor: EntityId, args: A, slot: ActorAction): void;
  // A start whose args mean "nothing to do" (a released stick) is dropped without a refusal or an interrupt.
  isNoop?(args: A): boolean;
  // Called after `elapsed` was increased for this tick. Reaching duration() ends the action as done, so the effect of a
  // timed action belongs in end(why = "done").
  tick(ctx: TickContext, actor: EntityId, slot: ActorAction): ActionStatus;
  end(ctx: TickContext, actor: EntityId, slot: ActorAction, why: EndReason): void;
}

export const CANCEL_COMMAND = "cancel";
export const ACTION_REFUSED = "action_refused";

export interface ActionRefusedEvent {
  actor: EntityId;
  action: string;
  reason: string;
  tick: number;
}

const isRefusal = (v: unknown): v is Refusal => typeof v === "object" && v !== null && "refused" in v;

export class ActionRegistry {
  private readonly items = new Registry<Action<never>>("action");

  register<A>(action: Action<A>): void {
    this.items.register(action as unknown as Action<never>);
  }

  get(id: string): Action<unknown> | undefined {
    return this.items.get(id) as Action<unknown> | undefined;
  }

  ids(): string[] {
    return this.items.list().map((a) => a.id);
  }
}

function clearSlot(slot: ActorAction): void {
  slot.current = "";
  slot.elapsed = 0;
  slot.target = 0;
  slot.verb = "";
}

// A slot is added on the actor's first command when content did not give it one. World.add defers the insert to the
// end of the phase, so the returned object is used directly for the rest of this tick.
function slotOf(world: World, actor: EntityId): ActorAction {
  return world.get(actor, ActorAction) ?? world.add(actor, ActorAction);
}

function endCurrent(ctx: TickContext, registry: ActionRegistry, actor: EntityId, slot: ActorAction, why: EndReason): void {
  registry.get(slot.current)?.end(ctx, actor, slot, why);
  clearSlot(slot);
}

function refuse(ctx: TickContext, actor: EntityId, action: string, reason: string): void {
  ctx.bus.emit<ActionRefusedEvent>(ACTION_REFUSED, { actor, action, reason, tick: ctx.tick });
}

// `touched` holds slots used this tick, so a slot added this tick (still deferred in the world) gets its first tick().
function handleCommand(ctx: TickContext, registry: ActionRegistry, cmd: Command, touched: Map<EntityId, ActorAction>): void {
  const actor = cmd.actor;
  if (!ctx.world.isAlive(actor)) return;
  if (cmd.type === CANCEL_COMMAND) {
    const slot = touched.get(actor) ?? ctx.world.get(actor, ActorAction);
    if (slot && slot.current !== "") endCurrent(ctx, registry, actor, slot, "cancelled");
    return;
  }
  const action = registry.get(cmd.type);
  if (!action) return;
  const args = action.parse(cmd.payload);
  if (isRefusal(args)) return refuse(ctx, actor, action.id, args.refused);
  const slot = touched.get(actor) ?? slotOf(ctx.world, actor);
  touched.set(actor, slot);
  action.onCommand?.(ctx, actor, args, slot);
  if (slot.current === action.id && action.update) return action.update(ctx, actor, args, slot);
  if (action.isNoop?.(args)) return;
  const ok = action.canStart(ctx.world, actor, args);
  if (ok !== true) return refuse(ctx, actor, action.id, ok.refused);
  if (slot.current !== "") {
    const running = registry.get(slot.current);
    if (running && !running.interruptible) return refuse(ctx, actor, action.id, "busy");
    endCurrent(ctx, registry, actor, slot, "interrupted");
  }
  slot.current = action.id;
  action.start(ctx, actor, args, slot);
}

// Commands first, in queue order, then every running action ticks once in ascending entity id order.
export function runActions(ctx: TickContext, registry: ActionRegistry): void {
  const touched = new Map<EntityId, ActorAction>();
  for (const cmd of ctx.commands) handleCommand(ctx, registry, cmd, touched);
  const actors = new Set(ctx.world.query(ActorAction));
  for (const e of touched.keys()) actors.add(e);
  for (const actor of [...actors].sort((a, b) => a - b)) {
    const slot = touched.get(actor) ?? ctx.world.get(actor, ActorAction)!;
    if (slot.current === "") continue;
    const action = registry.get(slot.current);
    if (!action || !ctx.world.isAlive(actor)) {
      clearSlot(slot);
      continue;
    }
    slot.elapsed++;
    let status = action.tick(ctx, actor, slot);
    const d = action.duration(slot, ctx.world);
    if (status === "running" && d > 0 && slot.elapsed >= d) status = "done";
    if (status !== "running") endCurrent(ctx, registry, actor, slot, status);
  }
}
