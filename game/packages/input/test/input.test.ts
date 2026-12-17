import { describe, expect, it } from "vitest";
import {
  DEFAULT_BINDINGS as B,
  EMPTY_FRAME,
  InputSampler,
  glyphsFor,
  isSimCommand,
  moveIntent,
  rebind,
  sample,
  steerIntent,
  type RawFrame,
} from "../src/index.ts";
import { DIR_X, DIR_Y } from "@llmstealth/core";
import { stepVector } from "@llmstealth/gameplay-base";

const keys = (...k: string[]): RawFrame => ({ keys: k, mouse: [], pad: null });
const pad = (x: number, y: number, ...buttons: number[]): RawFrame => {
  const pressed = Array.from({ length: 17 }, (_, i) => buttons.includes(i));
  return { keys: [], mouse: [], pad: { axes: [x, y, 0, 0], pressed } };
};
const step = (now: RawFrame, prev: RawFrame | null = EMPTY_FRAME, bindings = B) => sample({ tick: 7, actor: 3, now, prev, bindings });

describe("keyboard", () => {
  it("maps WASD and arrows to a move command for the tick and actor", () => {
    expect(step(keys("KeyD"))).toEqual([{ tick: 7, source: "input", actor: 3, type: "move", payload: { ix: 127, iy: 0, gait: "walk" } }]);
    expect(moveIntent(keys("ArrowUp"), B)).toEqual({ ix: 0, iy: -127, gait: "walk" });
  });

  it("normalises a diagonal to the same length as an axis", () => {
    const { ix, iy } = moveIntent(keys("KeyW", "KeyD"), B);
    expect(ix).toBe(-iy);
    expect(ix * ix + iy * iy).toBeLessThanOrEqual(127 * 127);
    expect(ix * ix + iy * iy).toBeGreaterThan(125 * 125);
  });

  it("opposite keys cancel", () => {
    expect(moveIntent(keys("KeyA", "KeyD"), B)).toMatchObject({ ix: 0, iy: 0 });
  });

  it("fires press actions once on the edge, not while held", () => {
    expect(step(keys("KeyE")).map((c) => c.type)).toEqual(["interact"]);
    expect(step(keys("KeyE"), keys("KeyE"))).toEqual([]);
    expect(step(keys("Space", "KeyF")).map((c) => c.type)).toEqual(["gadget", "takedown"]);
  });

  it("sends move only when intent changes, and a stop", () => {
    expect(step(keys("KeyD"), keys("KeyD"))).toEqual([]);
    expect(step(EMPTY_FRAME, keys("KeyD"))[0]!.payload).toEqual({ ix: 0, iy: 0, gait: "walk" });
    expect(step(EMPTY_FRAME, null)).toEqual([]);
  });
});

describe("gait", () => {
  it("run while shift is held, crouch while C is held, crouch wins over run and tilt", () => {
    expect(moveIntent(keys("KeyD", "ShiftLeft"), B).gait).toBe("run");
    expect(moveIntent(keys("KeyD", "KeyC"), B).gait).toBe("crouch");
    expect(moveIntent(keys("KeyD", "KeyC", "ShiftLeft"), B).gait).toBe("crouch");
    expect(moveIntent(pad(0.4, 0, 10), B).gait).toBe("crouch");
    expect(moveIntent(pad(1, 0, 4, 5), B).gait).toBe("crouch");
  });

  it("crouching in place still sends a move, so the stance changes without moving", () => {
    expect(step(keys("KeyC"), EMPTY_FRAME)[0]!.payload).toEqual({ ix: 0, iy: 0, gait: "crouch" });
  });

  it("Alt sneaks by default and the key can be rebound", () => {
    expect(moveIntent(keys("KeyD", "AltLeft"), B).gait).toBe("sneak");
    expect(moveIntent(keys("KeyD", "KeyQ"), rebind(B, "sneak", "keys", "KeyQ")).gait).toBe("sneak");
  });

  it("a light stick tilt sneaks, full tilt walks, run button runs at any tilt", () => {
    expect(moveIntent(pad(0.4, 0), B).gait).toBe("sneak");
    expect(moveIntent(pad(1, 0), B).gait).toBe("walk");
    expect(moveIntent(pad(0.4, 0, 5), B).gait).toBe("run");
  });
});

describe("gamepad", () => {
  it("drops tilt inside the deadzone", () => {
    expect(moveIntent(pad(0.1, -0.1), B)).toMatchObject({ ix: 0, iy: 0 });
    expect(step(pad(0.1, 0.05))).toEqual([]);
  });

  it("full tilt gives the full intent, and past the rim is clamped", () => {
    expect(moveIntent(pad(1, 0), B)).toMatchObject({ ix: 127, iy: 0 });
    const { ix, iy } = moveIntent(pad(1, 1), B);
    expect(ix * ix + iy * iy).toBeLessThanOrEqual(127 * 127);
  });

  it("d-pad and keys win over the stick", () => {
    expect(moveIntent(pad(1, 0, 12), B)).toMatchObject({ ix: 0, iy: -127 });
  });

  it("face buttons map to actions; pause is not a sim command", () => {
    const cmds = step(pad(0, 0, 0, 9));
    expect(cmds.map((c) => c.type)).toEqual(["interact", "pause"]);
    expect(cmds.filter(isSimCommand).map((c) => c.type)).toEqual(["interact"]);
  });
});

describe("rebinding", () => {
  it("moves a key to a new action and takes it off the old one", () => {
    const b = rebind(B, "interact", "keys", "Space");
    expect(step(keys("Space"), EMPTY_FRAME, b).map((c) => c.type)).toEqual(["interact"]);
    expect(b.keys.takedown).toEqual([]);
    expect(B.keys.interact).toEqual(["KeyE"]);
  });

  it("can bind a mouse button and report neutral glyphs", () => {
    const b = rebind(B, "takedown", "mouse", 0);
    expect(step({ keys: [], mouse: [0], pad: null }, EMPTY_FRAME, b).map((c) => c.type)).toEqual(["takedown"]);
    expect(glyphsFor(b, "takedown", "mouse")).toEqual(["mouse.left"]);
    expect(glyphsFor(B, "interact", "pad")).toEqual(["pad.face.bottom"]);
    expect(glyphsFor(B, "moveUp", "pad")).toEqual(["pad.stick.left", "pad.dpad.up"]);
    expect(glyphsFor(B, "run", "keys")).toEqual(["key.ShiftLeft", "key.ShiftRight"]);
  });
});

describe("determinism", () => {
  it("the same frames give the same commands", () => {
    const frames: RawFrame[] = [keys("KeyW"), keys("KeyW", "KeyD"), pad(0.3, 0.7, 0), pad(0.3, 0.7), keys("KeyE", "KeyC"), EMPTY_FRAME];
    const run = () => {
      const s = new InputSampler(1);
      return frames.flatMap((f, t) => s.poll(t, f));
    };
    expect(run()).toEqual(run());
    expect(JSON.stringify(run())).toMatchInlineSnapshot(`"[{"tick":0,"source":"input","actor":1,"type":"move","payload":{"ix":0,"iy":-127,"gait":"walk"}},{"tick":1,"source":"input","actor":1,"type":"move","payload":{"ix":89,"iy":-89,"gait":"walk"}},{"tick":2,"source":"input","actor":1,"type":"move","payload":{"ix":35,"iy":83,"gait":"walk"}},{"tick":2,"source":"input","actor":1,"type":"interact"},{"tick":4,"source":"input","actor":1,"type":"move","payload":{"ix":0,"iy":0,"gait":"crouch"}},{"tick":4,"source":"input","actor":1,"type":"interact"},{"tick":5,"source":"input","actor":1,"type":"move","payload":{"ix":0,"iy":0,"gait":"walk"}}]"`);
  });
});

describe("steer toward the cursor", () => {
  it("gives the same intent, and so the same steps, as a fully tilted stick pointing the same way", () => {
    const noDeadzone = { ...B, stick: { ...B.stick, deadzone: 0 } };
    // Integer unit vectors on the 1024 scale, like the face table's.
    for (let deg = 0; deg < 16; deg++) {
      const fx = DIR_X[deg]!;
      const fy = DIR_Y[deg]!;
      const steer = steerIntent(fx, fy, "walk");
      const stick = moveIntent(pad(fx / 1024, fy / 1024), noDeadzone);
      expect(steer, `deg ${deg}`).toEqual(stick);
      expect(stepVector(steer.ix, steer.iy, 31)).toEqual(stepVector(stick.ix, stick.iy, 31));
    }
  });
});
