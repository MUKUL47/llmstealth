import * as THREE from "./vendor/three.module.js";

type T = any;

export type Quality = "high" | "low";

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Normal-oriented SSAO from depth alone: the camera is orthographic, so view positions come straight from the depth
// buffer and no normal pass is needed.
const AO_FRAG = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 proj;
uniform mat4 projInv;
uniform vec2 texel;
uniform float radius;
uniform vec3 kernel[KERNEL];
varying vec2 vUv;

vec3 viewPos(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  vec4 p = projInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}

void main() {
  float d0 = texture2D(tDepth, vUv).x;
  if (d0 >= 0.9999) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv);
  // The neighbour on the flatter side, so silhouettes do not smear the normal across a depth step.
  vec3 l = viewPos(vUv - vec2(texel.x, 0.0));
  vec3 r = viewPos(vUv + vec2(texel.x, 0.0));
  vec3 b = viewPos(vUv - vec2(0.0, texel.y));
  vec3 t = viewPos(vUv + vec2(0.0, texel.y));
  vec3 dx = abs(r.z - P.z) < abs(P.z - l.z) ? r - P : P - l;
  vec3 dy = abs(t.z - P.z) < abs(P.z - b.z) ? t - P : P - b;
  vec3 N = normalize(cross(dx, dy));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 rv = normalize(vec3(cos(n * 6.2831853), sin(n * 6.2831853), 0.0));
  vec3 Tg = normalize(rv - N * dot(rv, N));
  mat3 tbn = mat3(Tg, cross(N, Tg), N);
  float occ = 0.0;
  for (int i = 0; i < KERNEL; i++) {
    vec3 S = P + tbn * kernel[i] * radius;
    vec4 c = proj * vec4(S, 1.0);
    vec2 suv = c.xy / c.w * 0.5 + 0.5;
    float sz = viewPos(suv).z;
    float range = smoothstep(0.0, 1.0, radius / max(abs(P.z - sz), 1e-4));
    occ += (sz >= S.z + 0.02 ? 1.0 : 0.0) * range;
  }
  gl_FragColor = vec4(vec3(1.0 - occ / float(KERNEL)), 1.0);
}`;

const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 texel;
uniform float threshold;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv + texel * vec2(-0.5, -0.5)).rgb
         + texture2D(tSrc, vUv + texel * vec2( 0.5, -0.5)).rgb
         + texture2D(tSrc, vUv + texel * vec2(-0.5,  0.5)).rgb
         + texture2D(tSrc, vUv + texel * vec2( 0.5,  0.5)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  // Soft knee: lamps and LEDs bloom, lit floor and walls stay clean.
  float k = clamp(l - threshold + 0.35, 0.0, 0.7);
  float w = max(k * k / 2.8, l - threshold) / max(l, 1e-4);
  gl_FragColor = vec4(min(c * w, vec3(24.0)), 1.0);
}`;

// Dual-filter (Kawase) down and up samples: few taps per level for a wide blur.
const DOWN_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 texel;
varying vec2 vUv;
void main() {
  vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
  s += texture2D(tSrc, vUv - texel).rgb;
  s += texture2D(tSrc, vUv + texel).rgb;
  s += texture2D(tSrc, vUv + vec2(texel.x, -texel.y)).rgb;
  s += texture2D(tSrc, vUv - vec2(texel.x, -texel.y)).rgb;
  gl_FragColor = vec4(s / 8.0, 1.0);
}`;

const UP_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 texel;
varying vec2 vUv;
void main() {
  vec3 s = texture2D(tSrc, vUv + vec2(-texel.x * 2.0, 0.0)).rgb;
  s += texture2D(tSrc, vUv + vec2(-texel.x, texel.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(0.0, texel.y * 2.0)).rgb;
  s += texture2D(tSrc, vUv + vec2(texel.x, texel.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(texel.x * 2.0, 0.0)).rgb;
  s += texture2D(tSrc, vUv + vec2(texel.x, -texel.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(0.0, -texel.y * 2.0)).rgb;
  s += texture2D(tSrc, vUv + vec2(-texel.x, -texel.y)).rgb * 2.0;
  gl_FragColor = vec4(s / 12.0, 1.0);
}`;

const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform sampler2D tAO;
uniform sampler2D tBloom;
uniform vec2 zLin;
uniform vec2 texel;
uniform vec2 aoTexel;
uniform float focusDist;
uniform vec3 fogColor;
uniform float exposure;
uniform float bloomStrength;
uniform float aspect;
varying vec2 vUv;

// Orthographic depth is linear in view z, so one multiply-add replaces the inverse projection.
float viewZ(vec2 uv) {
  return texture2D(tDepth, uv).x * zLin.x + zLin.y;
}

vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
// Three.js's own ACES fit, so the look matches the earlier direct render.
vec3 aces(vec3 c) {
  const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c *= exposure / 0.6;
  return clamp(OUT * RRTAndODTFit(IN * c), 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}

void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  float d = texture2D(tDepth, vUv).x;
  float z = viewZ(vUv);
#ifdef USE_AO
  // Depth-aware 3x3 blur of the half-res AO, so it does not bleed over wall tops.
  float ao = 0.0;
  float wsum = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j)) * aoTexel;
      float w = 1.0 / (1.0 + abs(viewZ(vUv + o) - z) * 40.0);
      ao += texture2D(tAO, vUv + o).r * w;
      wsum += w;
    }
  }
  ao /= wsum;
  col *= mix(1.0, ao, 0.9);
#endif
#ifdef USE_EDGES
  float zl = viewZ(vUv - vec2(texel.x, 0.0));
  float zr = viewZ(vUv + vec2(texel.x, 0.0));
  float zb = viewZ(vUv - vec2(0.0, texel.y));
  float zt = viewZ(vUv + vec2(0.0, texel.y));
  // Only the nearer side of a step darkens, so the line hugs the object and not the floor behind it.
  float step = max(max(z - zl, z - zr), max(z - zb, z - zt));
  col *= 1.0 - 0.45 * smoothstep(0.06, 0.25, step);
#endif
  col += texture2D(tBloom, vUv).rgb * bloomStrength;
  // Depth fog past the player, so rooms further up the screen sit back.
  float fog = d >= 0.9999 ? 1.0 : smoothstep(4.0, 30.0, -z - focusDist) * 0.45;
  col = mix(col, fogColor, fog);
  col = aces(col);
  vec2 q = (vUv - 0.5) * vec2(aspect, 1.0);
  col *= mix(0.62, 1.0, smoothstep(0.95, 0.35, length(q)));
  col = toSRGB(clamp(col, 0.0, 1.0));
  // Lift / gamma / gain in display space after the tone map (the LDR grading order Unity's post stack uses): cool
  // shadows, warm highlights, a touch more saturation.
  vec3 lift = vec3(-0.004, 0.0, 0.018);
  vec3 gain = vec3(1.03, 1.0, 0.96);
  col = pow(max(gain * (col + lift * (1.0 - col)), 0.0), vec3(1.0 / 1.04));
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = clamp(mix(vec3(l), col, 1.1), 0.0, 1.0);
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

// A fixed hemisphere kernel, denser near the centre.
function kernel(n: number): T[] {
  const out: T[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.399963;
    const z = 0.15 + 0.85 * ((i + 0.5) / n);
    const r = Math.sqrt(1 - z * z);
    const s = 0.1 + 0.9 * Math.pow((i + 1) / n, 2);
    out.push(new THREE.Vector3(Math.cos(a) * r * s, Math.sin(a) * r * s, z * s));
  }
  return out;
}

const target = (w: number, h: number, o: Record<string, unknown> = {}) =>
  new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: THREE.HalfFloatType, depthBuffer: false, ...o });

// Scene to an HDR target, then AO, bloom and one composite pass (fog, ACES, grade, vignette) to the screen.
export class Post {
  readonly quality: Quality;
  private rt: T;
  private ao: T | null = null;
  private mips: T[] = [];
  private quad: T;
  private qScene: T = new THREE.Scene();
  private qCam: T = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private aoMat: T;
  private brightMat: T;
  private downMat: T;
  private upMat: T;
  private compMat: T;
  private w = 0;
  private h = 0;

  constructor(
    private readonly gl: T,
    quality: Quality,
  ) {
    this.quality = quality;
    const high = quality === "high";
    this.rt = target(1, 1, { depthBuffer: true, samples: high ? 2 : 0, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    if (high) this.ao = target(1, 1, { type: THREE.UnsignedByteType });
    const mat = (frag: string, uniforms: Record<string, unknown>, defines: Record<string, unknown> = {}) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    const K = 10;
    this.aoMat = mat(AO_FRAG, { tDepth: { value: null }, proj: { value: new THREE.Matrix4() }, projInv: { value: new THREE.Matrix4() }, texel: { value: new THREE.Vector2() }, radius: { value: 0.5 }, kernel: { value: kernel(K) } }, { KERNEL: K });
    this.brightMat = mat(BRIGHT_FRAG, { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 1.0 } });
    this.downMat = mat(DOWN_FRAG, { tSrc: { value: null }, texel: { value: new THREE.Vector2() } });
    this.upMat = mat(UP_FRAG, { tSrc: { value: null }, texel: { value: new THREE.Vector2() } });
    this.upMat.blending = THREE.AdditiveBlending;
    this.compMat = mat(
      COMPOSITE_FRAG,
      {
        tScene: { value: null },
        tDepth: { value: null },
        tAO: { value: null },
        tBloom: { value: null },
        zLin: { value: new THREE.Vector2() },
        texel: { value: new THREE.Vector2() },
        aoTexel: { value: new THREE.Vector2() },
        focusDist: { value: 60 },
        fogColor: { value: new THREE.Color("#0d121b") },
        exposure: { value: 1.2 },
        bloomStrength: { value: 0.9 },
        aspect: { value: 1 },
      },
      high ? { USE_AO: 1, USE_EDGES: 1 } : {},
    );
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compMat);
    this.quad.frustumCulled = false;
    this.qScene.add(this.quad);
  }

  setFog(c: string): void {
    this.compMat.uniforms.fogColor.value.set(c);
  }

  // Device pixels.
  setSize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.rt.setSize(w, h);
    const high = this.quality === "high";
    this.ao?.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    for (const m of this.mips) m.dispose();
    this.mips = [];
    // Bloom starts at half res on high, a quarter on low; each level halves again.
    let mw = Math.ceil(w / (high ? 2 : 4));
    let mh = Math.ceil(h / (high ? 2 : 4));
    for (let i = 0; i < (high ? 5 : 4); i++) {
      const t = target(mw, mh);
      t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
      this.mips.push(t);
      mw = Math.max(1, Math.ceil(mw / 2));
      mh = Math.max(1, Math.ceil(mh / 2));
    }
  }

  private pass(m: T, to: T | null): void {
    this.quad.material = m;
    this.gl.setRenderTarget(to);
    // The up passes add onto the level below, so nothing may clear it first.
    const clear = this.gl.autoClear;
    this.gl.autoClear = false;
    this.gl.render(this.qScene, this.qCam);
    this.gl.autoClear = clear;
  }

  // focusDist: the camera's view distance to the player, where the fog starts.
  render(scene: T, cam: T, focusDist: number): void {
    const gl = this.gl;
    gl.setRenderTarget(this.rt);
    gl.render(scene, cam);
    const depth = this.rt.depthTexture;
    if (this.ao) {
      const u = this.aoMat.uniforms;
      u.tDepth.value = depth;
      u.proj.value.copy(cam.projectionMatrix);
      u.projInv.value.copy(cam.projectionMatrixInverse);
      u.texel.value.set(1 / this.w, 1 / this.h);
      this.pass(this.aoMat, this.ao);
    }
    const b = this.brightMat.uniforms;
    b.tSrc.value = this.rt.texture;
    b.texel.value.set(1 / this.w, 1 / this.h);
    this.pass(this.brightMat, this.mips[0]);
    for (let i = 1; i < this.mips.length; i++) {
      const src = this.mips[i - 1];
      this.downMat.uniforms.tSrc.value = src.texture;
      this.downMat.uniforms.texel.value.set(0.5 / src.width, 0.5 / src.height);
      this.pass(this.downMat, this.mips[i]);
    }
    for (let i = this.mips.length - 1; i > 0; i--) {
      const src = this.mips[i];
      this.upMat.uniforms.tSrc.value = src.texture;
      this.upMat.uniforms.texel.value.set(0.5 / src.width, 0.5 / src.height);
      this.pass(this.upMat, this.mips[i - 1]);
    }
    const c = this.compMat.uniforms;
    c.tScene.value = this.rt.texture;
    c.tDepth.value = depth;
    c.tAO.value = this.ao?.texture ?? null;
    c.tBloom.value = this.mips[0].texture;
    // Orthographic: depth 0 is the near plane, 1 the far one.
    c.zLin.value.set(-(cam.far - cam.near), -cam.near);
    c.texel.value.set(1 / this.w, 1 / this.h);
    if (this.ao) c.aoTexel.value.set(1 / this.ao.width, 1 / this.ao.height);
    c.focusDist.value = focusDist;
    c.aspect.value = this.w / this.h;
    this.pass(this.compMat, null);
  }

  dispose(): void {
    this.rt.dispose();
    this.ao?.dispose();
    for (const m of this.mips) m.dispose();
    for (const m of [this.aoMat, this.brightMat, this.downMat, this.upMat, this.compMat]) m.dispose();
    this.quad.geometry.dispose();
  }
}
