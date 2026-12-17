import { describe, expect, it } from "vitest";
import type { EntityView, ObserverView, WorldView } from "@llmstealth/render-api";
import type { MapData } from "@llmstealth/schema";
import { gateNodes, stealthLayers, type Knowledge } from "../src/iso/stealth-view.js";

const KNOWN = 10;
const HIDDEN = 11;
const CAMERA = 20;
const PLAYER = -1;

const ent = (id: number, x: number, y: number): EntityView => ({ id, x, y, floor: 0, rot: 0, sprite: id === PLAYER ? "player.basic" : "guard.basic" });
const obs = (id: number, x: number, y: number): ObserverView => ({ id, x, y, floor: 0, rot: 0, kind: id === CAMERA ? "camera" : "guard", cosHalf: 0.7, range: 6, rangeFloor: 0.4, active: true, overhead: id === CAMERA, meter: 0.3, stage: "curious", inSight: false, hold: false });

// The view as the renderer might get it if anything ever let a hidden guard through: both guards and their cones are
// listed, plus the traces the hidden one leaves.
const view: WorldView = {
  tick: 100,
  map: { floors: [{ id: 0 }], size: { w: 20, h: 20 } } as unknown as MapData,
  entities: [ent(PLAYER, 2, 2), ent(KNOWN, 5, 2), ent(HIDDEN, 12, 9)],
  detect: { stages: [], observers: [obs(KNOWN, 5, 2), obs(HIDDEN, 12, 9), obs(CAMERA, 8, 8)] },
  ghosts: [{ id: HIDDEN, x: 11, y: 9, rot: 90, floor: 0, fade: 0.6 }],
  heard: [{ x: 12, y: 9, floor: 0, age: 0.2, level: 40, run: false }],
  torches: [{ x: 12, y: 9, rot: 180, floor: 0 }],
};

// The sim's visibility says the player sees KNOWN and not HIDDEN; the camera is not a character.
const k: Knowledge = { known: (id) => id === KNOWN, character: (id) => id === KNOWN || id === HIDDEN };

describe("known-flag gating (owner rule 1)", () => {
  it("a hidden guard yields traces only: no figure, no cone, but ghost, pulse and torch stay", () => {
    const L = stealthLayers(view, k, 0);
    expect([...L.figures]).toEqual([KNOWN]);
    expect([...L.hidden]).toEqual([HIDDEN]);
    expect(L.cones.map((o) => o.id).sort()).toEqual([KNOWN, CAMERA].sort());
    expect(L.ghosts.map((g) => g.id)).toEqual([HIDDEN]);
    expect(L.heard).toHaveLength(1);
    expect(L.torches).toHaveLength(1);
  });

  it("every known cone shows at once (owner rule 4)", () => {
    const all: Knowledge = { known: () => true, character: k.character };
    const L = stealthLayers(view, all, 0);
    expect(L.cones.map((o) => o.id).sort()).toEqual([KNOWN, HIDDEN, CAMERA].sort());
    // A guard in view drops his own last-seen ghost.
    expect(L.ghosts).toHaveLength(0);
  });

  it("gates the drawn character nodes even when something else placed them", () => {
    const nodes = new Map([[PLAYER, { visible: true }], [KNOWN, { visible: false }], [HIDDEN, { visible: true }]]);
    gateNodes(nodes, stealthLayers(view, k, 0), k);
    expect(nodes.get(PLAYER)!.visible).toBe(true);
    expect(nodes.get(KNOWN)!.visible).toBe(true);
    expect(nodes.get(HIDDEN)!.visible).toBe(false);
  });

  it("keeps a down or inactive observer's cone off, and other floors out", () => {
    const v2: WorldView = { ...view, detect: { stages: [], observers: [{ ...obs(KNOWN, 5, 2), down: true }, { ...obs(CAMERA, 8, 8), floor: 1 }] } };
    expect(stealthLayers(v2, k, 0).cones).toHaveLength(0);
  });
});
