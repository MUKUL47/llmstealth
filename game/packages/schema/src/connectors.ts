import type { TileRect } from "./map.js";

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

export interface ConnectorKindSpec {
  minEnds: number;
  maxEnds: number;
  // Only crawl routes may start and end on one floor.
  sameFloor: boolean;
}

// One entry per kind; adding a kind means adding one entry, never touching checkConnectors.
export const CONNECTOR_KINDS: Readonly<Record<string, ConnectorKindSpec>> = {
  stairs: { minEnds: 2, maxEnds: 2, sameFloor: false },
  ladder: { minEnds: 2, maxEnds: 2, sameFloor: false },
  shaft: { minEnds: 2, maxEnds: 2, sameFloor: false },
  vent: { minEnds: 2, maxEnds: 2, sameFloor: true },
  elevator: { minEnds: 2, maxEnds: Infinity, sameFloor: false },
};

export interface ConnectorContext {
  size: { w: number; h: number };
  // Valid block rects per floor id; a floor missing here is an unknown floor.
  floorBlocks: Map<number, TileRect[]>;
}

export function checkConnectors(
  list: unknown,
  path: string,
  ctx: ConnectorContext,
  err: (path: string, msg: string) => void,
  warn: (path: string, msg: string) => void,
): void {
  if (list === undefined) return;
  if (!Array.isArray(list)) return err(path, "must be an array");

  const seen = new Map<string, string>();
  // Per floor, over connectors that really cross floors and have no errors.
  const reached = new Set<number>();
  const entered = new Set<number>();
  const left = new Set<number>();

  list.forEach((c: unknown, i) => {
    const cp = `${path}[${i}]`;
    if (!isObj(c)) return err(cp, "must be an object");
    let bad = false;
    const fail = (p: string, m: string) => {
      bad = true;
      err(p, m);
    };

    if (typeof c.id !== "string" || c.id === "" || /\s/.test(c.id)) fail(`${cp}.id`, "must be a non-empty string without spaces");
    else if (seen.has(c.id)) fail(`${cp}.id`, `duplicate connector id "${c.id}" (first used at ${seen.get(c.id)})`);
    else seen.set(c.id, `${cp}.id`);

    const spec = typeof c.kind === "string" && Object.hasOwn(CONNECTOR_KINDS, c.kind) ? CONNECTOR_KINDS[c.kind] : undefined;
    if (!spec) fail(`${cp}.kind`, `unknown connector kind ${JSON.stringify(c.kind)} (known: ${Object.keys(CONNECTOR_KINDS).join(", ")})`);

    if (c.oneWay !== undefined && typeof c.oneWay !== "boolean") fail(`${cp}.oneWay`, "must be true or false when given");
    if (c.tags !== undefined && (!Array.isArray(c.tags) || c.tags.some((t) => typeof t !== "string" || t === "")))
      fail(`${cp}.tags`, "must be an array of non-empty strings when given");

    const ep = `${cp}.ends`;
    if (!Array.isArray(c.ends)) return fail(ep, "must be an array of { floor, at } ends");
    if (spec && (c.ends.length < spec.minEnds || c.ends.length > spec.maxEnds))
      fail(ep, `${c.kind} needs ${spec.maxEnds === spec.minEnds ? spec.minEnds : `at least ${spec.minEnds}`} ends, got ${c.ends.length}`);

    const floors: number[] = [];
    const tiles = new Set<string>();
    c.ends.forEach((e: unknown, ei) => {
      const p = `${ep}[${ei}]`;
      if (!isObj(e)) return fail(p, "must be an object");
      const floorOk = isInt(e.floor) && ctx.floorBlocks.has(e.floor);
      if (!isInt(e.floor)) fail(`${p}.floor`, "must be an integer floor id");
      else if (!floorOk) fail(`${p}.floor`, `floor ${e.floor} does not exist`);
      else floors.push(e.floor);

      const at = e.at;
      if (!isObj(at) || !isInt(at.x) || !isInt(at.y)) return fail(`${p}.at`, "must be { x, y } with integer tile values");
      if (at.x < 0 || at.y < 0 || at.x >= ctx.size.w || at.y >= ctx.size.h)
        return fail(`${p}.at`, `${at.x},${at.y} is outside the ${ctx.size.w}x${ctx.size.h} map`);
      if (!floorOk) return;
      const { x, y } = at;
      const hit = ctx.floorBlocks.get(e.floor as number)!.findIndex((w) => x >= w.x && x < w.x + w.w && y >= w.y && y < w.y + w.h);
      if (hit >= 0) return fail(`${p}.at`, `${x},${y} is inside block ${hit} of floor ${e.floor}`);
      const key = `${e.floor}:${x},${y}`;
      if (tiles.has(key)) fail(`${p}.at`, `${x},${y} on floor ${e.floor} is used by another end of this connector`);
      tiles.add(key);
    });

    if (bad || !spec) return;
    const distinct = new Set(floors);
    if (!spec.sameFloor && distinct.size !== floors.length) return err(ep, `${c.kind} ends must be on different floors`);
    if (distinct.size < 2) return;

    // Ends after the first are destinations; a two-way link is both for every end.
    floors.forEach((f, k) => {
      reached.add(f);
      if (c.oneWay !== true) {
        entered.add(f);
        left.add(f);
      } else if (k === 0) left.add(f);
      else entered.add(f);
    });
  });

  const floorIds = [...ctx.floorBlocks.keys()];
  if (floorIds.length < 2) return;
  for (const f of floorIds) {
    if (!reached.has(f)) warn(path, `floor ${f} is not reached by any connector`);
    else if (entered.has(f) && !left.has(f)) warn(path, `floor ${f} can be entered but not left (only one-way links arrive there)`);
  }
}
