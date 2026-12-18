import { describe, expect, it } from "vitest";
import * as THREE from "../src/iso/vendor/three.module.js";
import { BODY_LIFT, LampMask, MAX_MASKED, liftBody, maskSlots } from "../src/iso/light-mask.js";

const T: any = THREE;
const compile = (m: any) => {
  const sh = { uniforms: {}, vertexShader: "", fragmentShader: T.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(sh);
  return sh as { uniforms: Record<string, unknown>; fragmentShader: string };
};

describe("maskSlots", () => {
  it("follows Three's point-light order: shadow casters first, else scene order", () => {
    const a = { name: "a", castShadow: false, slot: { layer: 0, channel: "r" } };
    const b = { name: "b", castShadow: true };
    const c = { name: "c", castShadow: false, slot: { layer: 1, channel: "b" } };
    const { sel, layer } = maskSlots([a, b, c], (o: any) => o.slot);
    expect(sel.length).toBe(MAX_MASKED);
    expect(sel[0]).toEqual([0, 0, 0, 1]);
    expect(sel[1]).toEqual([1, 0, 0, 0]);
    expect(sel[2]).toEqual([0, 0, 1, 0]);
    expect(layer.slice(0, 3)).toEqual([0, 0, 1]);
    expect(sel[3]).toEqual([0, 0, 0, 1]);
  });
});

describe("liftBody", () => {
  it("a vertex-coloured body lifts by its vertex colour, not a white emissive", () => {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true });
    liftBody(m);
    expect(m.emissive.toArray()).toEqual([BODY_LIFT, BODY_LIFT, BODY_LIFT]);
    expect(compile(m).fragmentShader).toContain("vec3 totalEmissiveRadiance = emissive * vColor.rgb;");
  });

  it("a single-colour material keeps emissive = colour x lift", () => {
    const m = new T.MeshStandardMaterial({ color: new T.Color(0.5, 0.25, 0) });
    liftBody(m);
    expect(m.emissive.r).toBeCloseTo(0.3);
    expect(m.emissive.g).toBeCloseTo(0.15);
  });

  it("a clone of a lifted material can be lifted again (clone drops the shader patch)", () => {
    const m = new T.MeshStandardMaterial({ vertexColors: true });
    liftBody(m);
    const c = m.clone();
    liftBody(c);
    expect(compile(c).fragmentShader).toContain("emissive * vColor.rgb");
  });
});

describe("LampMask.patch", () => {
  it("multiplies each point light's direct term by its mask channel and keeps the lift patch", () => {
    const mask = new LampMask();
    const m = new T.MeshStandardMaterial({ vertexColors: true });
    liftBody(m);
    mask.patch(m);
    const sh = compile(m);
    expect(sh.fragmentShader).toContain("directLight.color *= forgeLampMask( lmSel[ i ], lmLayer[ i ], lmWorld );");
    expect(sh.fragmentShader).toContain("emissive * vColor.rgb");
    expect(sh.uniforms.lmSel).toBe(mask.uniforms.lmSel);
    expect(m.customProgramCacheKey()).toBe("lamp-mask+lift-vc");
  });

  it("leaves unlit materials alone", () => {
    const m = new T.MeshBasicMaterial();
    new LampMask().patch(m);
    expect(m.customProgramCacheKey()).not.toContain("lamp-mask");
  });

  it("update maps visible scene point lights to channels", async () => {
    const mask = new LampMask();
    const gltf = { parser: { getDependency: async () => new T.Texture() } };
    await mask.load(gltf, { texture: 0, origin: [-3, -1], size: [40, 31], layers: 2 });
    const scene = new T.Scene();
    const torch = new T.PointLight();
    torch.castShadow = true;
    const lamp = new T.PointLight();
    lamp.userData.forge = { lightMask: { layer: 1, channel: "g" } };
    const off = new T.PointLight();
    off.visible = false;
    off.userData.forge = { lightMask: { layer: 0, channel: "r" } };
    scene.add(lamp, off, torch);
    mask.update(scene);
    expect(mask.uniforms.lmSel.value[0].toArray()).toEqual([0, 0, 0, 1]);
    expect(mask.uniforms.lmSel.value[1].toArray()).toEqual([0, 1, 0, 0]);
    expect(mask.uniforms.lmLayer.value[1]).toBe(1);
    expect(mask.masked).toBe(1);
    expect(mask.uniforms.lmRect.value.toArray()).toEqual([-3, -1, 40, 31]);
  });
});
