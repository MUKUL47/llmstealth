import type { EntityView } from "@llmstealth/render-api";
import type { AnimFlags, AnimInput, AnimRole } from "./anim-driver.js";

// Share of the takedown hold at which the strike starts, so its impact frame (0.3 s in) lands near the drop.
const STRIKE_AT = 0.7;

export function animRoleOf(tags: readonly string[] | undefined, sprite: string | undefined): AnimRole {
  const has = (r: string) => !!tags?.includes(r) || !!sprite?.startsWith(r);
  if (has("player")) return "player";
  if (has("civilian") || has("vip") || has("operator")) return "civilian";
  return "guard";
}

// What the render view alone tells the driver. Hiding in a container, caught, peek and listen are not in the view:
// the caller passes them in `extra`.
export function animInputFromView(e: EntityView, carrying: boolean, extra: AnimFlags = {}): AnimInput {
  const s = e.state;
  const flags: AnimFlags = {
    crouched: s === "crouch" || s === "hiddenCrouch",
    down: s === "ko" || s === "dead",
    alerted: s === "alert",
    searching: s === "suspicious",
    carrying,
    ...(e.hold && e.hold.u >= STRIKE_AT ? { interact: { kind: "strike", target: e.hold.target } } : {}),
    ...extra,
  };
  return { x: e.x, z: e.y, facingDeg: e.rot, flags };
}
