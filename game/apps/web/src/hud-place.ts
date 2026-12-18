// Where a world-anchored HUD card goes so it never covers the player (3D critic round 2: the van's card sat on his
// feet). Pure screen maths, so it is tested without a DOM.

export interface Rect {
  l: number;
  t: number;
  r: number;
  b: number;
}

export type CardSide = "above" | "below" | "left" | "right";

export interface CardSpot {
  side: CardSide;
  // Top-left corner, CSS px.
  x: number;
  y: number;
}

const GAP = 10;

const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

// `top` and `foot` are the target's screen points over and under it; the sides use their middle. Tries above, below,
// then the side away from the player, then the other; the first that is clear of every `avoid` rect and on screen wins,
// else the one covering them least. The first rect is the player; the rest are guards showing a stage icon (loop 1
// overlay priority: threat and the player are never covered).
export function placeCard(size: { w: number; h: number }, top: { x: number; y: number }, foot: { x: number; y: number }, avoid: Rect | readonly Rect[] | undefined, view: { w: number; h: number }, margin = 8): CardSpot {
  const rects: readonly Rect[] = !avoid ? [] : Array.isArray(avoid) ? avoid : [avoid as Rect];
  const first = rects[0];
  const midY = (top.y + foot.y) / 2;
  const away = first && (first.l + first.r) / 2 > top.x ? "left" : "right";
  const order: CardSide[] = ["above", "below", away, away === "left" ? "right" : "left"];
  const spot = (side: CardSide): CardSpot => {
    if (side === "above") return { side, x: top.x - size.w / 2, y: top.y - size.h - GAP };
    if (side === "below") return { side, x: foot.x - size.w / 2, y: foot.y + GAP };
    if (side === "left") return { side, x: top.x - size.w - GAP * 3, y: midY - size.h / 2 };
    return { side, x: top.x + GAP * 3, y: midY - size.h / 2 };
  };
  let best: { s: CardSpot; cost: number } | undefined;
  for (const side of order) {
    const s = spot(side);
    // Kept on screen: a card pushed off the edge is no use.
    s.x = Math.min(Math.max(margin, s.x), view.w - size.w - margin);
    s.y = Math.min(Math.max(margin, s.y), view.h - size.h - margin);
    const card = { l: s.x, t: s.y, r: s.x + size.w, b: s.y + size.h };
    const cost = rects.reduce((sum, r) => sum + overlap(card, r), 0);
    if (cost === 0) return s;
    if (!best || cost < best.cost) best = { s, cost };
  }
  return best!.s;
}
