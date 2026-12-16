import { readFileSync, readdirSync, statSync } from "node:fs";
import { byId } from "@llmstealth/core";
import { join } from "node:path";

// Node-only on purpose: core and schema stay IO-free, so reading files lives here.
// Keys are paths relative to `dir` with "/" separators, which is the `files` shape loadAssets wants.
export function readAssetFiles(dir: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const walk = (d: string, rel: string) => {
    for (const name of readdirSync(d).sort(byId)) {
      const p = join(d, name);
      const r = rel === "" ? name : `${rel}/${name}`;
      if (statSync(p).isDirectory()) walk(p, r);
      else if (name.endsWith(".json")) {
        try {
          out[r] = JSON.parse(readFileSync(p, "utf8"));
        } catch (e) {
          throw new Error(`${r}: ${(e as Error).message}`);
        }
      }
    }
  };
  walk(dir, "");
  return out;
}
