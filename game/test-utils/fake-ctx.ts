export type Call = { op: string; args: unknown[] };

// Records every method call and property write; getTransform answers from the last setTransform, which symbol.js
// needs to size its glow.
// Pass a shared log to record several contexts (a frame and its offscreen canvases) in one sequence.
export function fakeCtx(calls: Call[] = []): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  let m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get(_t, key: string) {
      if (key === "getTransform") return () => ({ ...m });
      if (key in target) return target[key];
      // Gradients and patterns: a recording stand-in, so colour stops land in the same log.
      if (key.startsWith("create")) return (...args: unknown[]) => {
        calls.push({ op: key, args });
        return { kind: key, addColorStop: (...a: unknown[]) => void calls.push({ op: "addColorStop", args: a }) };
      };
      return (...args: unknown[]) => {
        if (key === "setTransform") m = { a: args[0] as number, b: args[1] as number, c: args[2] as number, d: args[3] as number, e: args[4] as number, f: args[5] as number };
        calls.push({ op: key, args });
      };
    },
    set(_t, key: string, value) {
      target[key] = value;
      calls.push({ op: `=${key}`, args: [value] });
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

// Offscreen canvases for GeometryCache: each canvas is a tagged object, its context logs into `calls`.
export function fakeCanvases(calls: Call[] = []) {
  const made: Array<{ w: number; h: number }> = [];
  const make = (w: number, h: number) => {
    made.push({ w, h });
    calls.push({ op: "makeCanvas", args: [w, h] });
    return { canvas: { tag: `canvas${made.length}`, width: w, height: h } as unknown as CanvasImageSource, ctx: fakeCtx(calls).ctx };
  };
  return { make, made, calls };
}
