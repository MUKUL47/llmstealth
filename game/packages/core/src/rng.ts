import { byId } from "./order.js";
function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export class Rng {
  private s: number;
  private readonly streams = new Map<string, Rng>();

  constructor(readonly seed: number) {
    this.s = seed >>> 0;
  }

  get state(): number {
    return this.s;
  }

  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  // Same name returns the same instance, so state persists across callers.
  stream(name: string): Rng {
    let r = this.streams.get(name);
    if (!r) {
      r = new Rng((this.seed ^ hashString(name)) >>> 0);
      this.streams.set(name, r);
    }
    return r;
  }

  streamStates(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const k of [...this.streams.keys()].sort(byId)) out[k] = this.streams.get(k)!.state;
    return out;
  }
}
