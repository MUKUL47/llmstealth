import { describe, expect, it } from "vitest";
import { ForgeSet, bindEntities, collectSetNodes, parseSet } from "../src/iso/set-scene.js";

// A minimal set as the forge writes one: quantised positions (KHR_mesh_quantization), a normalised 8-bit COLOR_0,
// extras.forge on the scene and nodes, and a KHR_lights_punctual lamp that names its placement in `for`.
function tinySet(): ArrayBuffer {
  const pos = new Int16Array([0, 0, 0, 32767, 0, 0, 0, 32767, 0]);
  const col = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
  const idx = new Uint16Array([0, 1, 2, 0]);
  const json = {
    asset: { version: "2.0" },
    extensionsUsed: ["KHR_mesh_quantization", "KHR_lights_punctual"],
    extensionsRequired: ["KHR_mesh_quantization"],
    extensions: { KHR_lights_punctual: { lights: [{ type: "point", intensity: 30, range: 4, color: [1, 0.8, 0.6] }] } },
    scene: 0,
    scenes: [{ nodes: [0, 2, 3], extras: { forge: { variant: "set", rooms: [{ id: "a", rects: [{ x: 0, z: 0, w: 4, d: 4 }] }], cutPolicy: { default: "walls-down" } } } }],
    nodes: [
      { name: "door_x", mesh: 0, children: [1], extras: { forge: { id: "door.basic", entityId: "door-x", state: "closed" } } },
      { name: "door_x-leaf", translation: [-0.4, 0, 0], extras: { forge: { pivot: "leaf", node: "leaf" } } },
      { name: "light-lamp_a_light", translation: [1, 2.4, 1], extensions: { KHR_lights_punctual: { light: 0 } }, extras: { forge: { light: "lamp_a_light", for: "lamp_a", shadow: false } } },
      { name: "crate", mesh: 0, translation: [3, 0, 3], extras: { forge: { entityId: "crate-9" } } },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2, material: 0 }] }],
    materials: [{ name: "vc-matte-r100", pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] } }],
    accessors: [
      { bufferView: 0, componentType: 5122, normalized: true, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5121, normalized: true, count: 3, type: "VEC4" },
      { bufferView: 2, componentType: 5123, count: 3, type: "SCALAR" },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: pos.byteLength, byteStride: 8 },
      { buffer: 0, byteOffset: pos.byteLength, byteLength: col.byteLength },
      { buffer: 0, byteOffset: pos.byteLength + col.byteLength, byteLength: 6 },
    ],
    buffers: [{ byteLength: 0 }],
  };
  // Stride 8 keeps each SHORT VEC3 on a 4-byte boundary, as glTF requires.
  const pos8 = new Int16Array(12);
  for (let i = 0; i < 3; i++) pos8.set(pos.subarray(i * 3, i * 3 + 3), i * 4);
  const body = new Uint8Array(pos8.byteLength + col.byteLength + 8);
  body.set(new Uint8Array(pos8.buffer), 0);
  body.set(col, pos8.byteLength);
  body.set(new Uint8Array(idx.buffer), pos8.byteLength + col.byteLength);
  json.bufferViews[0]!.byteLength = pos8.byteLength;
  json.bufferViews[1]!.byteOffset = pos8.byteLength;
  json.bufferViews[2]!.byteOffset = pos8.byteLength + col.byteLength;
  json.buffers[0]!.byteLength = body.byteLength;
  const pad = (b: Uint8Array, fill: number) => {
    const out = new Uint8Array(Math.ceil(b.byteLength / 4) * 4).fill(fill);
    out.set(b);
    return out;
  };
  const j = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const b = pad(body, 0);
  const glb = new Uint8Array(12 + 8 + j.byteLength + 8 + b.byteLength);
  const dv = new DataView(glb.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, glb.byteLength, true);
  dv.setUint32(12, j.byteLength, true);
  dv.setUint32(16, 0x4e4f534a, true);
  glb.set(j, 20);
  dv.setUint32(20 + j.byteLength, b.byteLength, true);
  dv.setUint32(24 + j.byteLength, 0x004e4942, true);
  glb.set(b, 28 + j.byteLength);
  return glb.buffer;
}

describe("forge set loader", () => {
  it("reads extras.forge, the quantised positions and the normalised vertex colours", async () => {
    const gltf = await parseSet(tinySet());
    expect(gltf.scene.userData.forge.variant).toBe("set");
    const door = gltf.scene.getObjectByName("door_x");
    expect(door.userData.forge.entityId).toBe("door-x");
    const geo = door.geometry;
    expect(geo.attributes.position.normalized).toBe(true);
    expect(geo.attributes.position.array).toBeInstanceOf(Int16Array);
    expect(geo.attributes.color.normalized).toBe(true);
    expect(geo.attributes.color.itemSize).toBe(4);
    expect(geo.attributes.color.getX(0)).toBeCloseTo(1, 5);
    expect(door.material.vertexColors).toBe(true);
  });

  it("binds game entities to set nodes by entityId, and lamps by their placement instance", async () => {
    const gltf = await parseSet(tinySet());
    const nodes = collectSetNodes(gltf.scene);
    const r = bindEntities(nodes, [
      [5, "door-x"],
      [7, "lamp-a"],
      [9, "guard-1"],
    ]);
    expect(r.bound.get("door-x")?.node?.name).toBe("door_x");
    expect(r.bound.get("door-x")?.id).toBe(5);
    expect(r.bound.get("lamp-a")?.node).toBeUndefined();
    expect(r.bound.get("lamp-a")?.lights).toHaveLength(1);
    expect(r.unbound).toEqual(["guard-1"]);
    expect(r.orphans).toEqual(["crate-9"]);
  });

  it("drives a bound door's pivot between the manifest's closed and open poses", async () => {
    const fs = new ForgeSet(await parseSet(tinySet()));
    const b = bindEntities(collectSetNodes(fs.root), [[5, "door-x"]]).bound.get("door-x")!;
    const states = {
      closed: { leaf: { translation: [-0.4, 0, 0], rotation: [0, 0, 0, 1] } },
      open: { leaf: { translation: [-0.4, 0, 0], rotation: [0, -Math.SQRT1_2, 0, Math.SQRT1_2] } },
    };
    const leaf = fs.root.getObjectByName("door_x-leaf");
    fs.setOpen(b, { states }, 1);
    expect(leaf.quaternion.y).toBeCloseTo(-Math.SQRT1_2, 5);
    fs.setOpen(b, { states }, 0);
    expect(leaf.quaternion.y).toBeCloseTo(0, 5);
    expect(fs.roomAt(1, 1)).toBe("a");
  });
});
