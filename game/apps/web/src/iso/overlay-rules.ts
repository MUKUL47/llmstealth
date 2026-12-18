// Screen budget for the iso view (loop 1, art critic 5 and UX critic 5, 6 and 8: "too many things going on"). Pure, so
// the rules are tested without a renderer.

// What wins when two overlays want the same screen space, most important first. Threat (a guard's stage icon and his
// cone) is never covered; the player is next; then the action prompt; then the one floating label; then the quiet
// layers.
export const OVERLAY_ORDER = ["threat", "player", "prompt", "lastSeen", "route", "ghostTag", "badge", "roomName"] as const;
export type OverlayKind = (typeof OVERLAY_ORDER)[number];

export const rank = (k: OverlayKind): number => OVERLAY_ORDER.indexOf(k);

// One floating text label at a time: the highest-ranked candidate, the nearest to the player among equals.
export function pickLabel<L extends { kind: OverlayKind; d?: number }>(cands: readonly L[]): L | undefined {
  let best: L | undefined;
  for (const c of cands) {
    if (!best || rank(c.kind) < rank(best.kind) || (rank(c.kind) === rank(best.kind) && (c.d ?? Infinity) < (best.d ?? Infinity))) best = c;
  }
  return best;
}

// Interactable badges (class glyphs, padlocks) only near the player, or all of them while the plan view (Tab) is held.
export const BADGE_NEAR = 3;
// A badge on the thing the player stands on would sit over his head (the exit glyph at the spawn): the player outranks it.
export const BADGE_UNDER = 0.8;
export function badgeShown(distance: number, planView: boolean): boolean {
  if (distance < BADGE_UNDER) return false;
  return planView || distance <= BADGE_NEAR;
}

// Floor room names: about 40% smaller than before and faint; the room the player stands in needs no name; the
// objective's room reads a little stronger.
export const ROOM_NAME = { size: 0.36, alpha: 0.26, hot: 0.5 };
export function roomNameAlpha(text: string, playerRooms: ReadonlySet<string>, hot: ReadonlySet<string>): number {
  if (playerRooms.has(text)) return 0;
  return hot.has(text) ? ROOM_NAME.hot : ROOM_NAME.alpha;
}

// One alert vocabulary: the alarm chip speaks the sim's detection stages, the same words as the light meter, so the
// two can never disagree (UX critic 5: CALM beside CURIOUS). The facility alarm tiers (alert, lockdown) keep their own
// names, as they are a different thing with a clock. A chase is the "spotted" stage. Null: no label (nothing to say).
export function alertLabel(tier: string, chaser: boolean, stage: string | undefined): string | null {
  if (chaser) return "SPOTTED";
  if (tier !== "calm") return tier.toUpperCase();
  if (!stage || stage === "unaware") return null;
  return stage.toUpperCase();
}

// The visible outline is the role colour lightened (art critic loop 2, issue 2): the old x0.65 darkening was invisible on
// the slate (dark green on blue-grey) and weak on amber. Same hue, saturation up a fifth, lightness up 0.08 (at least 0.7, at most 0.86).
export function outlineColor(hex: string): string {
  const h = hex.replace("#", "").padStart(6, "0");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  let l = (mx + mn) / 2;
  let s = mx === mn ? 0 : l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn);
  let hue = 0;
  if (mx !== mn) hue = mx === r ? (g - b) / (mx - mn) + (g < b ? 6 : 0) : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4;
  hue /= 6;
  s = Math.min(1, s * 1.2);
  l = Math.min(0.86, Math.max(l + 0.08, 0.7));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const ch = (t: number) => {
    t = (t + 1) % 1;
    const v = t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    return Math.round(v * 255).toString(16).padStart(2, "0");
  };
  return "#" + ch(hue + 1 / 3) + ch(hue) + ch(hue - 1 / 3);
}

// One label per entity (art critic loop 2, issue 8): a guard showing a stage icon or a speech bubble already carries
// his one label, so the floating route label takes the first candidate spot at least `clear` tiles from all of them,
// or none.
export const LABEL_BUSY_CLEAR = 2.5;
export function clearSpot<P extends { x: number; y: number }>(cands: readonly P[], busy: readonly { x: number; y: number }[], clear = LABEL_BUSY_CLEAR): P | undefined {
  return cands.find((c) => busy.every((b) => Math.hypot(c.x - b.x, c.y - b.y) >= clear));
}
