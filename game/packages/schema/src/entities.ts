import type { EntityData, MapData } from "./map.js";
import { collectRouteIds, isRouteKey } from "./routes.js";

export interface AssetInfo {
  // Dotted component-field keys the asset allows in `overrides`.
  overrideKeys: ReadonlySet<string>;
  // false for abstract parents (editor.placeable false); absent means placeable.
  placeable?: boolean;
  // Placement rules (edge snap, footprint); absent skips the placement checks. See withEditorInfo in assets.ts.
  editor?: { snap: "tile" | "edge"; footprint: { w: number; h: number } };
}

export type AssetLookup = (assetId: string) => AssetInfo | undefined;

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

const OVERRIDE_KEY = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)+$/;
const ROTATIONS = [0, 90, 180, 270];

// Ids are unique across the whole map, not per floor: routes and key refs name entities without a floor.
export function checkEntities(
  list: unknown,
  path: string,
  size: { w: number; h: number },
  seenIds: Map<string, string>,
  err: (path: string, msg: string) => void,
  lookup?: AssetLookup,
  routeIds: ReadonlySet<string> = new Set(),
): void {
  if (list === undefined) return;
  if (!Array.isArray(list)) return err(path, "must be an array");
  list.forEach((e: unknown, i) => {
    const ep = `${path}[${i}]`;
    if (!isObj(e)) return err(ep, "must be an object");

    const assetOk = typeof e.asset === "string" && e.asset !== "" && !/\s/.test(e.asset);
    if (!assetOk) err(`${ep}.asset`, 'must be an asset id string without spaces, e.g. "door.basic"');

    const at = e.at;
    if (!isObj(at) || !isInt(at.x) || !isInt(at.y)) {
      err(`${ep}.at`, "must be { x, y } with integer tile values");
    } else if (size.w > 0 && (at.x < 0 || at.y < 0 || at.x >= size.w || at.y >= size.h)) {
      err(`${ep}.at`, `${at.x},${at.y} is outside the ${size.w}x${size.h} map`);
    }

    if (!ROTATIONS.includes(e.rot as number)) {
      err(`${ep}.rot`, `must be one of 0, 90, 180, 270, got ${JSON.stringify(e.rot)}`);
    }

    if (e.id !== undefined) {
      if (typeof e.id !== "string" || e.id === "") err(`${ep}.id`, "must be a non-empty string when given");
      else if (seenIds.has(e.id)) err(`${ep}.id`, `duplicate entity id "${e.id}" (first used at ${seenIds.get(e.id)})`);
      else seenIds.set(e.id, `${ep}.id`);
    }

    const info = assetOk && lookup ? lookup(e.asset as string) : undefined;
    if (info?.placeable === false) err(`${ep}.asset`, `asset "${e.asset as string}" is abstract (editor.placeable is false) and cannot be placed`);

    if (e.overrides !== undefined) {
      const op = `${ep}.overrides`;
      if (!isObj(e.overrides)) return err(op, "must be an object of dotted keys, e.g. { \"lockable.locked\": true }");
      if (assetOk && lookup && !info) err(`${ep}.asset`, `unknown asset "${e.asset as string}"`);
      for (const [k, v] of Object.entries(e.overrides)) {
        const kp = `${op}["${k}"]`;
        if (!OVERRIDE_KEY.test(k)) err(kp, 'key must be dotted like "component.field"');
        else if (info && !info.overrideKeys.has(k)) err(kp, `asset "${e.asset as string}" has no overridable field "${k}"`);
        if (isRouteKey(k) && (typeof v !== "string" || !routeIds.has(v)))
          err(kp, `must name an existing route id, got ${JSON.stringify(v)}`);
        if (typeof v === "object" || v === undefined || (typeof v === "number" && !Number.isFinite(v))) {
          err(kp, "value must be a string, finite number or boolean (overrides are flat)");
        }
      }
    } else if (assetOk && lookup && !info) {
      err(`${ep}.asset`, `unknown asset "${e.asset as string}"`);
    }
  });
}

export function validateEntities(map: MapData, assetLookup?: AssetLookup): string[] {
  const errors: string[] = [];
  const seen = new Map<string, string>();
  const routeIds = collectRouteIds(map.routes);
  map.floors.forEach((f, fi) =>
    checkEntities(f.entities, `floors[${fi}].entities`, map.size, seen, (p, m) => errors.push(`${p}: ${m}`), assetLookup, routeIds),
  );
  return errors;
}

export type { EntityData };
