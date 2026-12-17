import type { ComponentType, World, EntityId } from "@llmstealth/core";
import { Transform } from "@llmstealth/gameplay-base";
import type { Action } from "./action.js";
import { ActorAction } from "./state.js";

export const FACE_ACTION = "face";

export interface FaceArgs {
  // Degrees clockwise from +x (east), like Transform.rot.
  deg: number;
}

// Added on the first face command: from then on facing belongs to face commands, not to the move intent, so the player
// can aim one way and walk another. Actors that never get one (NPCs, bots) keep facing where they walk and keep their
// state hash.
export interface Facing {
  deg: number;
}
export const Facing: ComponentType<Facing> = {
  id: "facing",
  defaults: () => ({ deg: 0 }),
  schema: { deg: { kind: "number", int: true, min: 0, max: 359 } },
};

// round(sin(d) * 1024) for d = 0..90, so facing vectors come from a table and never from the engine's own trig.
const SIN_Q: readonly number[] = [
  0, 18, 36, 54, 71, 89, 107, 125, 143, 160, 178, 195, 213, 230, 248, 265, 282, 299, 316, 333, 350, 367, 384, 400, 416, 433, 449, 465, 481, 496, 512, 527, 543, 558, 573, 587,
  602, 616, 630, 644, 658, 672, 685, 698, 711, 724, 737, 749, 761, 773, 784, 796, 807, 818, 828, 839, 849, 859, 868, 878, 887, 896, 904, 912, 920, 928, 935, 943, 949, 956,
  962, 968, 974, 979, 984, 989, 994, 998, 1002, 1005, 1008, 1011, 1014, 1016, 1018, 1020, 1022, 1023, 1023, 1024, 1024,
];

function sin1024(deg: number): number {
  const d = ((deg % 360) + 360) % 360;
  if (d <= 90) return SIN_Q[d]!;
  if (d <= 180) return SIN_Q[180 - d]!;
  if (d <= 270) return -SIN_Q[d - 180]!;
  return -SIN_Q[360 - d]!;
}

// Unit vector of a heading in degrees, scaled by 1024 (the same scale as DIR_X / DIR_Y).
export function degToVec(deg: number): { fx: number; fy: number } {
  return { fx: sin1024(deg + 90), fy: sin1024(deg) };
}

// The move action calls this each tick so a face command that arrived in the tick the Facing component was added
// (inserts are deferred to the end of the phase) still wins from the next tick on.
export function applyFacing(world: World, actor: EntityId, slot: ActorAction): boolean {
  const f = world.get(actor, Facing);
  if (!f) return false;
  const v = degToVec(f.deg);
  slot.fx = v.fx;
  slot.fy = v.fy;
  return true;
}

const isDeg = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 360;

// Turning never takes the action slot: it works while standing, walking, or in the middle of a use.
export function faceAction(): Action<FaceArgs> {
  return {
    id: FACE_ACTION,
    duration: () => 0,
    interruptible: true,
    parse(p) {
      const deg = (p as Record<string, unknown> | null | undefined)?.deg;
      return isDeg(deg) ? { deg } : { refused: "bad_heading" };
    },
    onCommand(ctx, actor, args, slot) {
      const w = ctx.world;
      if (!w.componentType(Facing.id)) return;
      const f = w.get(actor, Facing);
      if (f) f.deg = args.deg;
      else w.add(actor, Facing, { deg: args.deg });
      const t = w.get(actor, Transform);
      if (t) t.rot = args.deg;
      const v = degToVec(args.deg);
      slot.fx = v.fx;
      slot.fy = v.fy;
    },
    isNoop: () => true,
    canStart: () => true,
    start() {},
    tick: () => "done",
    end() {},
  };
}
