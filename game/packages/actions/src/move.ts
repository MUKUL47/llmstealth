import { Mover, Transform } from "@llmstealth/gameplay-base";
import { INTENT_MAX } from "@llmstealth/gameplay-base";
import type { Action } from "./action.js";
import type { ActionsConfig } from "./config.js";
import { MOVE_MODES, Stance, type MoveMode } from "./state.js";
import { applyFacing } from "./face.js";

export const MOVE_ACTION = "move";

export interface MoveArgs {
  ix: number;
  iy: number;
  mode: MoveMode;
}

const isIntent = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= -INTENT_MAX && v <= INTENT_MAX;

// Only sets the mover's intent and speed; base.collision-move (move phase) does the step and the collision, so there
// is one movement path for player and NPCs alike.
export function moveAction(config: ActionsConfig): Action<MoveArgs> {
  const apply = (mover: Mover, args: MoveArgs) => {
    mover.ix = args.ix;
    mover.iy = args.iy;
    mover.speed = config.move.speeds[args.mode];
    mover.moving = true;
  };
  return {
    id: MOVE_ACTION,
    duration: () => 0,
    interruptible: true,
    parse(p) {
      const o = (p ?? {}) as Record<string, unknown>;
      if (!isIntent(o.ix) || !isIntent(o.iy)) return { refused: "bad_intent" };
      // The input package names this field `gait`; accept both so either side can be renamed later.
      const mode = o.mode ?? o.gait ?? "walk";
      if (!(MOVE_MODES as readonly unknown[]).includes(mode)) return { refused: "bad_mode" };
      return { ix: o.ix, iy: o.iy, mode: mode as MoveMode };
    },
    onCommand(ctx, actor, args) {
      const w = ctx.world;
      if (!w.isAlive(actor) || !w.has(actor, Mover) || !w.componentType(Stance.id)) return;
      const crouched = args.mode === "crouch";
      const s = w.get(actor, Stance);
      if (s) s.crouched = crouched;
      else if (crouched) w.add(actor, Stance, { crouched });
    },
    isNoop: (a) => a.ix === 0 && a.iy === 0,
    canStart: (world, actor) => (world.has(actor, Mover) && world.has(actor, Transform) ? true : { refused: "cannot_move" }),
    start(ctx, actor, args, slot) {
      slot.ix = args.ix;
      slot.iy = args.iy;
      slot.mode = args.mode;
      apply(ctx.world.get(actor, Mover)!, args);
    },
    update(ctx, actor, args, slot) {
      slot.ix = args.ix;
      slot.iy = args.iy;
      slot.mode = args.mode;
      const mover = ctx.world.get(actor, Mover);
      if (mover) apply(mover, args);
    },
    tick(ctx, actor, slot) {
      const mover = ctx.world.get(actor, Mover);
      if (!mover) return "failed";
      if (slot.ix === 0 && slot.iy === 0) return "done";
      if (!applyFacing(ctx.world, actor, slot)) {
        slot.fx = slot.ix;
        slot.fy = slot.iy;
      }
      apply(mover, slot);
      return "running";
    },
    end(ctx, actor, slot) {
      const mover = ctx.world.get(actor, Mover);
      if (mover) {
        mover.moving = false;
        mover.ix = 0;
        mover.iy = 0;
      }
      slot.ix = 0;
      slot.iy = 0;
    },
  };
}
