const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

function test(cond, v) {
  if (cond === null || typeof cond !== 'object' || Array.isArray(cond)) return v === cond;
  for (const [op, x] of Object.entries(cond)) {
    if (op === 'eq' && v !== x) return false;
    if (op === 'ne' && v === x) return false;
    if (op === 'gt' && !(v > x)) return false;
    if (op === 'gte' && !(v >= x)) return false;
    if (op === 'lt' && !(v < x)) return false;
    if (op === 'lte' && !(v <= x)) return false;
    if (op === 'in' && !x.includes(v)) return false;
    if (op === 'nin' && x.includes(v)) return false;
    if (op === 'exists' && (v !== undefined) !== x) return false;
  }
  return true;
}

export const matches = (when, payload) =>
  !when || Object.entries(when).every(([path, cond]) => test(cond, get(payload, path)));

/** Turns game events into play()/tension calls using events.json. All matching rules fire. */
export function createEventRouter(map, { play, raiseTension, rng = Math.random }) {
  return function handle(type, payload = {}) {
    const rules = map.events[type];
    if (!rules) return 0;
    let fired = 0;
    for (const rule of rules) {
      if (!matches(rule.when, payload)) continue;
      if (rule.chance !== undefined && rng() > rule.chance) continue;
      if (rule.play !== undefined) {
        const ids = [].concat(rule.play);
        const [px, py] = rule.pos ?? ['x', 'y'];
        const x = get(payload, px), y = get(payload, py);
        play(ids[Math.floor(rng() * ids.length)], {
          volume: rule.volume,
          pos: typeof x === 'number' && typeof y === 'number' ? { x, y } : undefined,
        });
      }
      if (rule.tension) raiseTension(rule.tension.floor, rule.tension.hold ?? 8);
      fired++;
    }
    return fired;
  };
}
