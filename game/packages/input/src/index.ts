import type { Command } from "@llmstealth/core";
import { DEFAULT_BINDINGS, type Bindings } from "./bindings.js";
import { sample, type RawFrame } from "./sample.js";

export * from "./actions.js";
export * from "./bindings.js";
export * from "./sample.js";
export * from "./browser.js";

// Keeps the previous frame so callers only hand over the current one each tick.
export class InputSampler {
  private prev: RawFrame | null = null;

  constructor(
    public actor: number,
    public bindings: Bindings = DEFAULT_BINDINGS,
  ) {}

  poll(tick: number, now: RawFrame): Command[] {
    const out = sample({ tick, actor: this.actor, now, prev: this.prev, bindings: this.bindings });
    this.prev = now;
    return out;
  }
}
