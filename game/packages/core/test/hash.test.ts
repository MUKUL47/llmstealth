import { describe, expect, it } from "vitest";
import { World, serializeState, stateHash, type ComponentType } from "../src/index.ts";

const Pos: ComponentType<{ x: number; note?: string }> = {
  id: "pos",
  defaults: () => ({ x: 0 }),
  schema: { x: { kind: "number" } },
};

function world(seed = 1) {
  const w = new World(seed);
  w.register(Pos);
  return w;
}

describe("stateHash covers all simulation state", () => {
  it("changes when the root rng is drawn from", () => {
    const a = world();
    const b = world();
    b.rng.next();
    expect(stateHash(a)).not.toBe(stateHash(b));
  });

  it("changes when an extra entity id was handed out and destroyed", () => {
    const a = world();
    const b = world();
    a.create();
    b.create();
    b.destroy(b.create());
    expect(a.entities()).toEqual(b.entities());
    expect(stateHash(a)).not.toBe(stateHash(b));
  });

  it("is the same for identically built worlds", () => {
    expect(stateHash(world(7))).toBe(stateHash(world(7)));
  });

  it("changes when a named stream is first touched", () => {
    const a = world();
    const b = world();
    b.rng.stream("ai");
    expect(stateHash(a)).not.toBe(stateHash(b));
  });

  it("throws on a non-finite number in state", () => {
    const w = world();
    w.add(w.create(), Pos).x = Number.NaN;
    expect(() => stateHash(w)).toThrow(/non-finite/);
  });

  it("skips undefined fields", () => {
    const a = world();
    const b = world();
    a.add(a.create(), Pos);
    b.add(b.create(), Pos).note = undefined;
    expect(serializeState(a)).toBe(serializeState(b));
  });

  it("hashes -0 and 0 the same", () => {
    const a = world();
    const b = world();
    a.add(a.create(), Pos).x = 0;
    b.add(b.create(), Pos).x = -0;
    expect(stateHash(a)).toBe(stateHash(b));
  });
});
