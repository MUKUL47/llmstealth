import type { World } from "./world.js";
import { byId } from "./order.js";

function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") {
    if (typeof v === "number" && !Number.isFinite(v)) throw new Error("non-finite number in state");
    return JSON.stringify(v) ?? "null";
  }
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort(byId);
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
}

function fnv32(s: string, seed: number): number {
  let h = seed;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function serializeState(world: World): string {
  const comps: Record<string, Array<[number, unknown]>> = {};
  for (const id of world.componentIds()) comps[id] = world.dump(id);
  return canonical({
    tick: world.tick,
    entities: world.entities(),
    components: comps,
    nextId: world.nextEntityId,
    rng: { root: world.rng.state, streams: world.rng.streamStates() },
  });
}

// Two independent 32-bit FNV passes, 64 bits of hex; a change detector, not cryptographic.
export function stateHash(world: World): string {
  const s = serializeState(world);
  const a = fnv32(s, 0x811c9dc5).toString(16).padStart(8, "0");
  const b = fnv32(s, 0x9747b28c).toString(16).padStart(8, "0");
  return a + b;
}
