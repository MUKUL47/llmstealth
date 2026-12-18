import * as THREE from "./vendor/three.module.js";

// Ported from forge/viewer/scene-player.js (`addPatch`, `liftBody`, `createLightMask`); the contract is the set's
// extras.forge.lightMask, forge README "Scenes: Lamp occlusion". Set lamps cast no real-time shadow, so every lit
// material multiplies each masked point light's direct term by that lamp's channel of the baked top-down mask.

type T = any;

export const MAX_MASKED = 16;
// Self-lit share of a body's own colour, so a dark uniform still separates from a dark floor (forge A4-6).
export const BODY_LIFT = 0.6;

// Kept outside userData: Material.clone() JSON-copies userData and never copies onBeforeCompile, so a flag there
// would mark a clone as patched when it is not.
const patches = new WeakMap<T, Record<string, (sh: T) => void>>();
const lifted = new WeakSet<T>();

export function addPatch(material: T, key: string, fn: (sh: T) => void): void {
  let p = patches.get(material);
  if (!p) patches.set(material, (p = {}));
  if (p[key]) return;
  p[key] = fn;
  const set = p;
  material.onBeforeCompile = (sh: T) => {
    for (const f of Object.values(set)) f(sh);
  };
  material.customProgramCacheKey = () => Object.keys(set).sort().join("+");
  material.needsUpdate = true;
}

// A merged forge body is white with its slot colours in COLOR_0 (forge engine/char-merge.mjs): the lift must read the
// vertex colour, or the body glows white.
export const isLifted = (material: T): boolean => lifted.has(material);

export function liftBody(material: T, lift = BODY_LIFT): void {
  if (!material?.emissive || lifted.has(material)) return;
  lifted.add(material);
  if (!material.vertexColors) {
    material.emissive.copy(material.color).multiplyScalar(lift);
    return;
  }
  material.emissive.setScalar(lift);
  addPatch(material, "lift-vc", (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive * vColor.rgb;");
  });
}

export interface LampMaskInfo {
  texture: number;
  origin: [number, number];
  size: [number, number];
  layers: number;
}
export interface LampSlot {
  layer: number;
  channel: "r" | "g" | "b";
}

// Three numbers point lights per frame: the visible ones in scene order, shadow casters first (WebGLLights' stable
// sort). The shader loop only knows that index, so each frame maps index -> mask layer and channel; w = 1 is unmasked.
export function maskSlots(pointLights: readonly T[], slotOf: (light: T) => LampSlot | undefined): { sel: [number, number, number, number][]; layer: number[] } {
  const order = [...pointLights].sort((a, b) => (b.castShadow ? 1 : 0) - (a.castShadow ? 1 : 0));
  const sel: [number, number, number, number][] = [];
  const layer: number[] = [];
  for (let k = 0; k < MAX_MASKED; k++) {
    const m = order[k] ? slotOf(order[k]) : undefined;
    sel.push(m ? [m.channel === "r" ? 1 : 0, m.channel === "g" ? 1 : 0, m.channel === "b" ? 1 : 0, 0] : [0, 0, 0, 1]);
    layer.push(m ? m.layer : 0);
  }
  return { sel, layer };
}

const slotOfLight = (o: T): LampSlot | undefined => o?.userData?.forge?.lightMask;

// One per renderer, outliving sets: materials are patched once, and a set load only swaps the texture and rect.
// With no set every index reads unmasked, so the game's own lamp rig is untouched.
export class LampMask {
  private readonly blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  readonly uniforms = {
    lmTex: { value: this.blank as T },
    lmRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    lmLayers: { value: 1 },
    lmSel: { value: Array.from({ length: MAX_MASKED }, () => new THREE.Vector4(0, 0, 0, 1)) },
    lmLayer: { value: new Array(MAX_MASKED).fill(0) },
  };
  private on = false;
  // Dev comparison switch (window.__isoLampMask): false draws the lamps unmasked, as before the mask.
  enabled = true;
  // Masked point lights in the last update, for __isoStats.
  masked = 0;

  constructor() {
    this.blank.needsUpdate = true;
  }

  async load(gltf: T, info: LampMaskInfo | undefined): Promise<boolean> {
    if (!info) return (this.clear(), false);
    const tex = await gltf.parser.getDependency("texture", info.texture);
    tex.flipY = false;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    this.uniforms.lmTex.value = tex;
    this.uniforms.lmRect.value.set(info.origin[0], info.origin[1], info.size[0], info.size[1]);
    this.uniforms.lmLayers.value = info.layers;
    this.on = true;
    return true;
  }

  clear(): void {
    this.on = false;
    this.uniforms.lmTex.value = this.blank;
    for (const s of this.uniforms.lmSel.value) s.set(0, 0, 0, 1);
    this.masked = 0;
  }

  patch(material: T): void {
    if (!(material?.isMeshStandardMaterial || material?.isMeshLambertMaterial || material?.isMeshPhongMaterial)) return;
    const uniforms = this.uniforms;
    addPatch(material, "lamp-mask", (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <lights_pars_begin>",
          `#include <lights_pars_begin>
uniform sampler2D lmTex; uniform vec4 lmRect; uniform float lmLayers; uniform vec4 lmSel[ ${MAX_MASKED} ]; uniform float lmLayer[ ${MAX_MASKED} ];
float forgeLampMask( const in vec4 sel, const in float layer, const in vec3 world ) {
	if ( sel.w > 0.5 ) return 1.0;
	vec2 uv = ( world.xz - lmRect.xy ) / lmRect.zw;
	if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) return 1.0;
	uv.y = ( uv.y + layer ) / lmLayers;
	return dot( texture2D( lmTex, uv ).rgb, sel.rgb );
}`,
        )
        // Another patch (the night look) may have expanded the chunk already, so the edits target its lines.
        .replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin)
        .replace("vec3 geometryPosition = - vViewPosition;", "vec3 geometryPosition = - vViewPosition;\nvec3 lmWorld = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;")
        .replace(
          "getPointLightInfo( pointLight, geometryPosition, directLight );",
          `getPointLightInfo( pointLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < ${MAX_MASKED} )
		if ( directLight.visible ) directLight.color *= forgeLampMask( lmSel[ i ], lmLayer[ i ], lmWorld );
		#endif`,
        );
    });
  }

  patchTree(root: T): void {
    root.traverse((o: T) => {
      if (o.isMesh) for (const m of [o.material].flat()) this.patch(m);
    });
  }

  // `scene`: the object the renderer draws, so the light order matches Three's.
  update(scene: T): void {
    if (!this.on) return;
    const lights: T[] = [];
    scene.traverseVisible((o: T) => {
      if (o.isPointLight) lights.push(o);
    });
    const { sel, layer } = maskSlots(lights, (o) => (this.enabled ? slotOfLight(o) : undefined));
    let n = 0;
    sel.forEach((s, k) => {
      this.uniforms.lmSel.value[k]!.set(s[0], s[1], s[2], s[3]);
      if (s[3] === 0) n++;
    });
    this.uniforms.lmLayer.value.splice(0, MAX_MASKED, ...layer);
    this.masked = n;
  }
}
