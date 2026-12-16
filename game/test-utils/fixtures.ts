import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseMap, type MapData } from "../packages/schema/src/index.ts";

export const GAME_ROOT = fileURLToPath(new URL("..", import.meta.url));

export const readJson = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

// Name is the file name without extension under maps/fixtures/, e.g. "room".
export const fixturePath = (name: string) => join(GAME_ROOT, "maps", "fixtures", `${name}.json`);

export const loadFixture = (name: string): any => readJson(fixturePath(name));

export const loadMapFixture = (name: string): MapData => parseMap(loadFixture(name));

// Every JSON file the game ships or tests against, relative to the game root.
export function allDataFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir).sort()) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".json")) out.push(relative(GAME_ROOT, p));
    }
  };
  for (const d of ["maps", "levels", "campaigns", "fixtures"]) walk(join(GAME_ROOT, d));
  return out;
}
