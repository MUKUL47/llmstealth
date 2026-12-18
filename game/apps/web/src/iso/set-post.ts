import * as THREE from "./vendor/three.module.js";
import { perfPass } from "./perf-probe.js";

// The forge set's frame (loop 1, perf critic 3 and art critic 2): the scene goes to a full-size 8-bit target, then
//   1. a mask pass draws the outlined meshes (characters, near interactables) in their darkened role colour, kept only
//      where the scene's own depth shows them, so a wall in front cuts the outline like it cuts the body;
//   2. an edge pass, drawn only inside each outlined mesh's screen box, adds a constant-width line outside the mask;
//   3. FXAA writes the result to the canvas.
// The set's materials tone-map and sRGB-encode in their own shaders (the night look runs after the tone map), so the
// target is flagged as an XR target: Three then compiles the same program variant as for the canvas, and the target
// holds exactly the bytes the canvas used to get. Its internal format is forced to plain RGBA8 so the GPU does not
// encode a second time.

type T = any;

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// FXAA 3.11 in its compact PC form (Lottes): 5 taps for the edge test, 4 along the edge. Input is sRGB, which is what
// its luma weights expect.
const FXAA_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 texel;
varying vec2 vUv;
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec3 rgbM = texture2D(tSrc, vUv).rgb;
  float lNW = lum(texture2D(tSrc, vUv + vec2(-1.0, -1.0) * texel).rgb);
  float lNE = lum(texture2D(tSrc, vUv + vec2(1.0, -1.0) * texel).rgb);
  float lSW = lum(texture2D(tSrc, vUv + vec2(-1.0, 1.0) * texel).rgb);
  float lSE = lum(texture2D(tSrc, vUv + vec2(1.0, 1.0) * texel).rgb);
  float lM = lum(rgbM);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  // Flat areas (most of a night frame) skip the edge walk.
  if (lMax - lMin < max(0.0312, lMax * 0.125)) { gl_FragColor = vec4(rgbM, 1.0); return; }
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float reduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
  float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
  dir = clamp(dir * rcpMin, vec2(-8.0), vec2(8.0)) * texel;
  vec3 a = 0.5 * (texture2D(tSrc, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tSrc, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tSrc, vUv - dir * 0.5).rgb + texture2D(tSrc, vUv + dir * 0.5).rgb);
  float lB = lum(b);
  gl_FragColor = vec4((lB < lMin || lB > lMax) ? a : b, 1.0);
}`;

// Outside the mask, within `radius` px of it: the nearest mask colour. Inside: nothing, so there is no inner rim. Three
// rings of taps (radius, 0.62 radius turned half a step, and 1 px) find the edge in 20 reads instead of a full disc;
// FXAA then smooths the line's outer step.
const EDGE_FRAG = /* glsl */ `
uniform sampler2D tMask;
uniform vec2 texel;
uniform float radius;
varying vec2 vScreen;
const vec2 DIRS[8] = vec2[8](vec2(1.0, 0.0), vec2(0.7071, 0.7071), vec2(0.0, 1.0), vec2(-0.7071, 0.7071), vec2(-1.0, 0.0), vec2(-0.7071, -0.7071), vec2(0.0, -1.0), vec2(0.7071, -0.7071));
const vec2 HALF[8] = vec2[8](vec2(0.9239, 0.3827), vec2(0.3827, 0.9239), vec2(-0.3827, 0.9239), vec2(-0.9239, 0.3827), vec2(-0.9239, -0.3827), vec2(-0.3827, -0.9239), vec2(0.3827, -0.9239), vec2(0.9239, -0.3827));
void main() {
  if (texture2D(tMask, vScreen).a > 0.5) discard;
  vec4 hit = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 m = texture2D(tMask, vScreen + DIRS[i * 2] * texel);
    if (m.a > 0.5) hit = m;
  }
  if (hit.a < 0.5) for (int i = 0; i < 8; i++) {
    vec4 m = texture2D(tMask, vScreen + HALF[i] * radius * 0.62 * texel);
    if (m.a > 0.5) hit = m;
  }
  if (hit.a < 0.5) for (int i = 0; i < 8; i++) {
    vec4 m = texture2D(tMask, vScreen + DIRS[i] * radius * texel);
    if (m.a > 0.5) hit = m;
  }
  if (hit.a < 0.5) discard;
  gl_FragColor = vec4(hit.rgb, 1.0);
}`;

const EDGE_VERT = /* glsl */ `
varying vec2 vScreen;
void main() {
  vScreen = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Keeps a mask fragment only where the scene's depth at that pixel is this surface (orthographic depth is linear).
const MASK_DEPTH = /* glsl */ `
uniform sampler2D tSceneDepth;
uniform vec2 maskRes;
`;
const MASK_TEST = /* glsl */ `
if ( gl_FragCoord.z > texture2D( tSceneDepth, gl_FragCoord.xy / maskRes ).x + 0.0004 ) discard;
`;

// One edge quad per outlined mesh, a few hundred at most on screen.
const MAX_BOXES = 64;

// Rects [x0, y0, x1, y1] merged until none overlap.
export function mergeRects(rects: readonly number[][]): number[][] {
  const out = rects.map((r) => [...r]);
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < out.length && !again; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i]!;
        const b = out[j]!;
        if (a[0]! > b[2]! || b[0]! > a[2]! || a[1]! > b[3]! || b[1]! > a[3]!) continue;
        out[i] = [Math.min(a[0]!, b[0]!), Math.min(a[1]!, b[1]!), Math.max(a[2]!, b[2]!), Math.max(a[3]!, b[3]!)];
        out.splice(j, 1);
        again = true;
        break;
      }
    }
  }
  return out;
}

export interface OutlineItem {
  src: T;
  // sRGB hex of the line.
  color: string;
}

interface Proxy {
  mesh: T;
  src: T;
}

export class SetPost {
  readonly sceneRT: T;
  private maskRT: T;
  private quadScene: T = new THREE.Scene();
  private quadCam: T = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: T;
  private fxaa: T;
  private maskScene: T = new THREE.Scene();
  private proxies = new Map<T, Proxy>();
  private maskMats = new Map<string, T>();
  private edgeScene: T = new THREE.Scene();
  private edgeGeo: T;
  private edgeMat: T;
  private edgeMesh: T;
  private boxPos: Float32Array;
  private w = 1;
  private h = 1;
  // Width in device px (quality.ts outlinePx).
  radius = 3;
  private readonly sharedUniforms: Record<string, T>;
  private readonly box = new THREE.Box3();
  private readonly v = new THREE.Vector3();

  constructor(private readonly gl: T) {
    const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: true, depthTexture, samples: 0, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.sceneRT.isXRRenderTarget = true;
    this.sceneRT.texture.colorSpace = THREE.SRGBColorSpace;
    this.sceneRT.texture.internalFormat = "RGBA8";
    this.maskRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.sharedUniforms = { tSceneDepth: { value: depthTexture }, maskRes: { value: new THREE.Vector2(1, 1) } };
    this.fxaa = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: FXAA_FRAG, uniforms: { tSrc: { value: this.sceneRT.texture }, texel: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fxaa);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.boxPos = new Float32Array(MAX_BOXES * 6 * 3);
    this.edgeGeo = new THREE.BufferGeometry();
    this.edgeGeo.setAttribute("position", new THREE.BufferAttribute(this.boxPos, 3));
    this.edgeGeo.setDrawRange(0, 0);
    this.edgeMat = new THREE.ShaderMaterial({
      vertexShader: EDGE_VERT,
      fragmentShader: EDGE_FRAG,
      uniforms: { tMask: { value: this.maskRT.texture }, texel: { value: new THREE.Vector2() }, radius: { value: 3 } },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.edgeMesh = new THREE.Mesh(this.edgeGeo, this.edgeMat);
    this.edgeMesh.frustumCulled = false;
    this.edgeScene.add(this.edgeMesh);
  }

  // Device px.
  setSize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.sceneRT.setSize(w, h);
    this.maskRT.setSize(w, h);
    this.fxaa.uniforms.texel.value.set(1 / w, 1 / h);
    this.edgeMat.uniforms.texel.value.set(1 / w, 1 / h);
    this.sharedUniforms.maskRes.value.set(w, h);
  }

  // A flat colour that keeps skinning and instancing, depth-tested against the scene by hand.
  maskMaterial(color: string): T {
    let m = this.maskMats.get(color);
    if (m) return m;
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), toneMapped: false });
    const u = this.sharedUniforms;
    m.onBeforeCompile = (sh: T) => {
      Object.assign(sh.uniforms, u);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + MASK_DEPTH).replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n" + MASK_TEST);
    };
    // One program for every colour: the colour is a uniform.
    m.customProgramCacheKey = () => "set-post-mask";
    this.maskMats.set(color, m);
    return m;
  }

  private proxyOf(src: T): Proxy {
    let p = this.proxies.get(src);
    if (p) return p;
    let mesh: T;
    if (src.isSkinnedMesh) {
      mesh = new THREE.SkinnedMesh(src.geometry, this.maskMaterial("#000000"));
      mesh.bind(src.skeleton, src.bindMatrix);
    } else mesh = new THREE.Mesh(src.geometry, this.maskMaterial("#000000"));
    // The proxy copies its source's world matrix each frame; its own parentless transform must not overwrite it.
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.frustumCulled = false;
    this.maskScene.add(mesh);
    p = { mesh, src };
    this.proxies.set(src, p);
    return p;
  }

  // Warm-up: every program this pass can use (the mask on a skinned and a plain mesh, the edge, FXAA), compiled
  // against the scenes they render in, so the first outline never compiles mid-play.
  warm(skinned: T | undefined, cam: T): Promise<unknown>[] {
    const g = new THREE.Group();
    const mat = this.maskMaterial("#000000");
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat));
    if (skinned) {
      const s = new THREE.SkinnedMesh(skinned.geometry, mat);
      s.bind(skinned.skeleton, skinned.bindMatrix);
      g.add(s);
    }
    this.warmKeep = g;
    return [this.gl.compileAsync(g, cam, this.maskScene), this.gl.compileAsync(this.edgeScene, this.quadCam), this.gl.compileAsync(this.quadScene, this.quadCam)];
  }
  // Holds the warm-up meshes: a disposed material would drop its program again.
  private warmKeep: T;

  // `items`: this frame's outlined meshes. Proxies of meshes not listed stay hidden.
  render(scene: T, cam: T, items: readonly OutlineItem[]): void {
    const gl = this.gl;
    const prevTarget = gl.getRenderTarget();
    gl.setRenderTarget(this.sceneRT);
    gl.render(scene, cam);

    const shown = new Set<T>();
    const rects: number[][] = [];
    for (const it of items) {
      const src = it.src;
      if (!src.geometry) continue;
      const p = this.proxyOf(src);
      p.mesh.material = this.maskMaterial(it.color);
      p.mesh.matrixWorld.copy(src.matrixWorld);
      p.mesh.visible = true;
      shown.add(p.mesh);
      const r = this.screenRect(src, cam);
      if (r) rects.push(r);
    }
    // Overlapping boxes (a body and the torch in its hand) merge, so no pixel runs the edge search twice.
    const merged = mergeRects(rects);
    let boxes = 0;
    for (const r of merged) {
      if (boxes >= MAX_BOXES) break;
      const [x0, y0, x1, y1] = r as [number, number, number, number];
      this.boxPos.set([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0], boxes * 18);
      boxes++;
    }
    for (const p of this.proxies.values()) {
      if (!shown.has(p.mesh)) p.mesh.visible = false;
      // A mesh that left the scene (a dropped character) takes its proxy with it.
      if (!p.src.parent) (this.maskScene.remove(p.mesh), this.proxies.delete(p.src));
    }

    if (boxes > 0) {
      perfPass("mask");
      const clear = new THREE.Color();
      gl.getClearColor(clear);
      const alpha = gl.getClearAlpha();
      const autoUpdate = gl.shadowMap.autoUpdate;
      gl.shadowMap.autoUpdate = false;
      gl.setClearColor(0x000000, 0);
      gl.setRenderTarget(this.maskRT);
      gl.clear(true, false, false);
      gl.render(this.maskScene, cam);
      gl.setClearColor(clear, alpha);
      gl.shadowMap.autoUpdate = autoUpdate;
      perfPass("outline");
      this.edgeGeo.attributes.position.needsUpdate = true;
      this.edgeGeo.setDrawRange(0, boxes * 6);
      this.edgeMat.uniforms.radius.value = this.radius;
      gl.setRenderTarget(this.sceneRT);
      const ac = gl.autoClear;
      gl.autoClear = false;
      gl.render(this.edgeScene, this.quadCam);
      gl.autoClear = ac;
    }
    perfPass("post");
    gl.setRenderTarget(prevTarget);
    gl.render(this.quadScene, this.quadCam);
    perfPass(null);
  }

  // The mesh's reach on screen in NDC, grown by the line width: a skinned body by its bones' current world positions (a
  // lying guard is far off his bind box), anything else by its geometry box.
  private screenRect(src: T, cam: T): number[] | undefined {
    const b = this.box.makeEmpty();
    const bones: T[] | undefined = src.isSkinnedMesh ? src.skeleton?.bones : undefined;
    if (bones?.length) {
      for (const bone of bones) b.expandByPoint(this.v.setFromMatrixPosition(bone.matrixWorld));
      b.expandByVector(this.pad);
    } else {
      const g = src.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      b.copy(g.boundingBox).applyMatrix4(src.matrixWorld);
    }
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < 8; k++) {
      this.v.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).project(cam);
      x0 = Math.min(x0, this.v.x);
      y0 = Math.min(y0, this.v.y);
      x1 = Math.max(x1, this.v.x);
      y1 = Math.max(y1, this.v.y);
    }
    const px = ((this.radius + 2) * 2) / this.w;
    const py = ((this.radius + 2) * 2) / this.h;
    x0 = Math.max(-1, x0 - px);
    y0 = Math.max(-1, y0 - py);
    x1 = Math.min(1, x1 + px);
    y1 = Math.min(1, y1 + py);
    return x0 < x1 && y0 < y1 ? [x0, y0, x1, y1] : undefined;
  }
  // Bones mark joints, not the skin round them: the head top, hands and feet reach past them.
  private readonly pad = new THREE.Vector3(0.28, 0.3, 0.28);

  dispose(): void {
    this.sceneRT.dispose();
    this.maskRT.dispose();
    this.fxaa.dispose();
    this.edgeMat.dispose();
    this.edgeGeo.dispose();
    this.quad.geometry.dispose();
    for (const m of this.maskMats.values()) m.dispose();
  }
}
