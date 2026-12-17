import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateMap } from "@llmstealth/schema";
import { loadCatalog } from "../src/catalog.js";
import { formatMap } from "../src/format.js";
import { History, addEntity, addSegment, addWall, cutWallFor, newMap, paintTile, removeWall, snapPoint, type Doc } from "../src/model.js";

const mapText = (name: string) => readFileSync(new URL(`../../../maps/${name}`, import.meta.url), "utf8");

describe("edge walls", () => {
  it("adds a run and merges it with a touching run of the same kind", () => {
    let d = newMap("t", 10, 8);
    d = addWall(d, 0, "h", 3, 0, 4);
    d = addWall(d, 0, "h", 3, 4, 7);
    expect(d.floors[0]!.edges).toEqual([{ x: 0, y: 3, len: 7, axis: "h" }]);
  });

  it("removing the middle splits the run and leaves other lines untouched", () => {
    let d = newMap("t", 10, 8);
    d = addWall(d, 0, "v", 2, 0, 8);
    d = addWall(d, 0, "h", 3, 0, 6);
    const other = d.floors[0]!.edges![0];
    d = removeWall(d, 0, "h", 3, 2, 3);
    expect(d.floors[0]!.edges).toEqual([other, { x: 0, y: 3, len: 2, axis: "h" }, { x: 3, y: 3, len: 3, axis: "h" }]);
    expect(d.floors[0]!.edges![0]).toBe(other);
  });

  it("keeps a different kind as its own run and is a no-op when nothing changes", () => {
    let d = newMap("t", 10, 8);
    d = addWall(d, 0, "h", 1, 0, 2);
    d = addWall(d, 0, "h", 1, 2, 4, "move");
    expect(d.floors[0]!.edges).toEqual([{ x: 0, y: 1, len: 2, axis: "h" }, { x: 2, y: 1, len: 2, axis: "h", blocks: "move" }]);
    expect(addWall(d, 0, "h", 1, 0, 2)).toBe(d);
    expect(removeWall(d, 0, "h", 5, 0, 2)).toBe(d);
  });

  it("clamps to the map and a door cuts its gap", () => {
    let d = newMap("t", 4, 4);
    d = addWall(d, 0, "h", 2, -3, 9);
    expect(d.floors[0]!.edges).toEqual([{ x: 0, y: 2, len: 4, axis: "h" }]);
    d = cutWallFor(d, 0, { at: { x: 1, y: 2 }, rot: 0 }, 1);
    expect(d.floors[0]!.edges).toEqual([{ x: 0, y: 2, len: 1, axis: "h" }, { x: 2, y: 2, len: 2, axis: "h" }]);
  });
});

describe("blocks", () => {
  it("paints a stroke into one rect and erasing splits it", () => {
    let d = newMap("t", 6, 6);
    for (let x = 1; x < 4; x++) d = paintTile(d, 0, x, 2, true);
    expect(d.floors[0]!.blocks).toEqual([{ x: 1, y: 2, w: 3, h: 1 }]);
    d = paintTile(d, 0, 2, 2, false);
    expect(d.floors[0]!.blocks).toEqual([{ x: 1, y: 2, w: 1, h: 1 }, { x: 3, y: 2, w: 1, h: 1 }]);
  });

  it("splits a room it paints into, so the map stays valid", () => {
    let d: Doc = { ...newMap("t", 4, 4), floors: [{ id: 0, rooms: [{ id: "r", label: "R", rect: { x: 0, y: 0, w: 4, h: 4 }, lit: true }], blocks: [] }] };
    d = paintTile(d, 0, 1, 1, true);
    expect(validateMap(d).ok).toBe(true);
    expect(d.floors[0]!.rooms.map((r) => r.id)).toEqual(["r", "r-2", "r-3", "r-4"]);
  });
});

describe("undo / redo", () => {
  it("steps back and forward, and a drag is one step", () => {
    const h = new History(newMap("t", 6, 6));
    const d0 = h.doc;
    h.set(addWall(h.doc, 0, "h", 1, 0, 2));
    const d1 = h.doc;
    h.begin();
    for (let x = 0; x < 4; x++) h.set(paintTile(h.doc, 0, x, 3, true));
    h.end();
    const d2 = h.doc;
    expect(h.undo()).toBe(true);
    expect(h.doc).toBe(d1);
    expect(h.undo()).toBe(true);
    expect(h.doc).toBe(d0);
    expect(h.undo()).toBe(false);
    h.redo();
    h.redo();
    expect(h.doc).toBe(d2);
    h.undo();
    h.set(addEntity(h.doc, 0, { asset: "plant.pot", at: { x: 1, y: 1 }, rot: 0 }).doc);
    expect(h.canRedo).toBe(false);
  });
});

describe("segments", () => {
  it("snaps ends to sixteenths, clamped to the map, and refuses zero length", () => {
    const d = newMap("t", 4, 4);
    expect(snapPoint(d, 1.03, 2.5)).toEqual([16, 40]);
    expect(snapPoint(d, 1.47, 0.2)).toEqual([24, 3]);
    expect(snapPoint(d, -1, 9)).toEqual([0, 64]);
    expect(snapPoint(d, 1.3, 1.7, 16)).toEqual([16, 32]);
    const r = addSegment(d, 0, { a: [16, 16], b: [40, 33] });
    expect(r.doc.floors[0]!.segments).toEqual([{ a: [16, 16], b: [40, 33] }]);
    expect(validateMap(r.doc).ok).toBe(true);
    expect(addSegment(d, 0, { a: [5, 5], b: [5, 5] }).doc).toBe(d);
  });
});

describe("round trip", () => {
  const cat = loadCatalog();
  for (const name of ["harbour-4.json", "harbour-full.json"]) {
    it(`${name} saves byte-stable apart from formatting`, () => {
      const text = mapText(name);
      const doc = JSON.parse(text) as Doc;
      const out = formatMap(doc);
      expect(JSON.stringify(JSON.parse(out))).toBe(JSON.stringify(JSON.parse(text)));
      // An edit and its undo give back the very same doc.
      const h = new History(doc);
      h.set(addWall(h.doc, 0, "h", 1, 0, 1, "sight"));
      h.undo();
      expect(formatMap(h.doc)).toBe(out);
      expect(validateMap(doc, cat.lookup).ok).toBe(true);
    });
  }
});
