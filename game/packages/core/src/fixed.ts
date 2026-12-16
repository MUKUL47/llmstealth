// Integer sub-tile units. 1 tile = 256 units, a power of two, so tile <-> unit conversion of any float tile
// coordinate is exact. At 20 Hz a walk of 3 tiles/s is 38 units/tick and a slow 0.5 tiles/s is still 6 units/tick,
// so speeds stay integers without visible stepping; 1 unit is about 4 mm on a 1 m tile.
// Safe range: every value is a JS number holding an integer. |coordinate| <= 2^26 units (262144 tiles) keeps
// distSq below 2^53, which is exact. Maps are a few hundred tiles (~10^5 units), far inside it.
// Never use `|0`, `>>` or Math.imul on these values: they wrap at 2^31 units (8M tiles) and distSq exceeds that.
export const UNITS_PER_TILE = 256;
export const MAX_COORD = 67108864;

export type Units = number;

export function tileToUnits(tile: number): Units {
  return Math.floor(tile * UNITS_PER_TILE);
}

export function unitsToTile(u: Units): number {
  return u / UNITS_PER_TILE;
}

export function tileIndexOfUnits(u: Units): number {
  return floorDiv(u, UNITS_PER_TILE);
}

export function tileCenterUnits(index: number): Units {
  return index * UNITS_PER_TILE + UNITS_PER_TILE / 2;
}

// % on integers is exact; a float divide followed by floor is not guaranteed at large magnitudes.
export function floorDiv(a: number, b: number): number {
  const m = ((a % b) + b) % b;
  return (a - m) / b;
}

// Rounds toward zero so that +v and -v give mirrored results (movement east and west must match).
export function truncDiv(a: number, b: number): number {
  return (a - (a % b)) / b;
}

export function add(a: Units, b: Units): Units {
  return a + b;
}

export function clamp(v: Units, lo: Units, hi: Units): Units {
  return v < lo ? lo : v > hi ? hi : v;
}

// a * num / den truncated toward zero. a * num must stay under 2^53.
export function scale(a: Units, num: number, den: number): Units {
  return truncDiv(a * num, den);
}

export function distSq(ax: Units, ay: Units, bx: Units, by: Units): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

// Largest r with r*r <= n. Newton on integers, so it never touches Math.sqrt.
export function isqrt(n: number): number {
  if (n < 0 || !Number.isInteger(n)) throw new RangeError(`isqrt needs a non-negative integer, got ${n}`);
  if (n < 2) return n;
  let x = n;
  let y = floorDiv(x + 1, 2);
  while (y < x) {
    x = y;
    y = floorDiv(x + floorDiv(n, x), 2);
  }
  return x;
}

export function dist(ax: Units, ay: Units, bx: Units, by: Units): Units {
  return isqrt(distSq(ax, ay, bx, by));
}

// 16 headings (22.5 degrees each) instead of sin/cos: the engine's own trig may differ between browsers.
// Heading 0 = +x (east); indices increase toward +y (clockwise on screen). Heading 4 = south, 8 = west, 12 = north.
// 16 gives smooth NPC turning and cone sweeps; 8 would make cones jump 45 degrees. Vectors are scaled by DIR_SCALE.
export const HEADINGS = 16;
export const DIR_SCALE = 1024;
export const DIR_X: readonly number[] = [1024, 946, 724, 392, 0, -392, -724, -946, -1024, -946, -724, -392, 0, 392, 724, 946];
export const DIR_Y: readonly number[] = [0, 392, 724, 946, 1024, 946, 724, 392, 0, -392, -724, -946, -1024, -946, -724, -392];

export function normalizeHeading(h: number): number {
  return ((h % HEADINGS) + HEADINGS) % HEADINGS;
}

export function turnHeading(h: number, steps: number): number {
  return normalizeHeading(h + steps);
}

// Movement of `speed` units along heading h: speed * dir / DIR_SCALE, truncated toward zero.
export function stepAlong(h: number, speed: Units): { dx: Units; dy: Units } {
  const i = normalizeHeading(h);
  return { dx: scale(speed, DIR_X[i]!, DIR_SCALE), dy: scale(speed, DIR_Y[i]!, DIR_SCALE) };
}

// Nearest heading to a delta by largest integer dot product; ties go to the lower index. (0,0) gives heading 0.
export function headingOf(dx: number, dy: number): number {
  let best = 0;
  let bestDot = -Infinity;
  for (let i = 0; i < HEADINGS; i++) {
    const d = dx * DIR_X[i]! + dy * DIR_Y[i]!;
    if (d > bestDot) {
      bestDot = d;
      best = i;
    }
  }
  return best;
}
