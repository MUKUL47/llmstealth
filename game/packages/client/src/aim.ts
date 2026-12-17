// Facing at the input edge, in the client because it uses engine trig: only the integer degree it yields reaches the
// command queue.

// Degrees clockwise from +x (screen y points down), 0..359, or undefined for a zero vector.
export function degOf(x: number, y: number): number | undefined {
  if (x === 0 && y === 0) return undefined;
  const d = Math.round((Math.atan2(y, x) * 180) / Math.PI);
  return ((d % 360) + 360) % 360;
}

// Turns from `cur` toward `target` by at most `maxStep` degrees, the short way round.
export function turnToward(cur: number, target: number, maxStep: number): number {
  let diff = ((((target - cur) % 360) + 540) % 360) - 180;
  if (diff > maxStep) diff = maxStep;
  if (diff < -maxStep) diff = -maxStep;
  return (((cur + diff) % 360) + 360) % 360;
}

// The right stick's direction, or undefined while it rests inside the deadzone.
export function stickDeg(axes: readonly number[], xAxis: number, yAxis: number, deadzone: number): number | undefined {
  const x = axes[xAxis] ?? 0;
  const y = axes[yAxis] ?? 0;
  return x * x + y * y <= deadzone * deadzone ? undefined : degOf(x, y);
}
