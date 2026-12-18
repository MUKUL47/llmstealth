import type { EntityId } from "@llmstealth/core";
import { lightAtField, type LightField } from "@llmstealth/render-api";
import type { ArtPack, Frame } from "@llmstealth/render-canvas2d";
import * as THREE from "./vendor/three.module.js";
import { addPatch } from "./light-mask.js";
import { planLines, roomMask, visibleRooms, type PlanKind, type PlanRoom } from "./blueprint.js";

// The iso look (owner bold moves 2 and 3, critic 3D round 2 items 3 and 5), as a shader pass on the forge set's and the
// characters' own materials, so it costs no draws:
// - Two-value night: wherever the sim's light map is at or over its dark band the surface keeps its lamp light, graded
//   warm; under it, everything is one flat cool blue. The value comes from the sim's light field itself, so the floor
//   always agrees with the light meter.
// - Characters read their light on the body (Mark of the Ninja): lit, their own colours at a fixed value, so a strong
//   lamp never bleaches them grey; dark, a near-black body with a pale rim.
// - Rooms the player cannot see into right now drop out of the set and draw as a hatched plan with line walls, doors and
//   props (two extra draws in all: the paper and the lines).

type T = any;

// sRGB. The dark blue is flat on purpose: one value for "the guards' eyes reach you only up close".
export const LOOK = {
  // A low-saturation slate, not a blueprint navy (owner, 2026-12-18): night with form in it.
  blue: "#2b3a57",
  cope: "#56698e",
  // The lamp-lit colour after tone mapping is pulled most of the way to its own luminance in this hue, so a cool yard
  // lamp reads as warm as the desk lamp (lit = warm, one rule).
  warm: [1.0, 0.68, 0.27] as const,
  warmPull: 0.9,
  charDark: "#0a0e1a",
  // The pale fresnel on a dark body; off while the screen-space outline carries the shape (no inner rim).
  charRim: "#cfe4ff",
  // Linear albedo gain for a lit body. Loop 2 (art 2, forge note): 2.6 with a 0.12 floor lifted the dark hoodie to the
  // pool's own value (1.15:1); a dark body on a bright pool is what reads, so cloth stays darker than the floor it is on.
  charGain: 1.6,
  // A lit body's floor in linear luminance: only near-black cloth is lifted, so hood and hoodie keep their step.
  charMinLum: 0.06,
  // A warm fresnel edge on a lit body (#ffd9a0): "you are in light" on the figure itself, not only on the floor.
  charLitRim: "#ffd9a0",
  charLitRimK: 0.55,
  // A body in the meter's DARK band but close to its line (0.5-1x of it) shows a little of its lit colour, so a figure
  // touching a pool edge is never pure black; full colour only where the meter says LIT.
  charDim: 0.32,
  // The key on a lit body is the lamp's warmth (art critic loop 1, issues 3 and 9: toward #ffd9a0), luminance 1.
  charWarm: [1.12, 0.95, 0.72] as const,
  // Lit/dark switch band round the meter's dark line: a body walking along a pool edge does not flicker.
  charHyst: 0.012,
  // Lamp pools (art 5): a lit floor holds this amber out to the last `poolEdge` m, then eases to the edge, instead of the
  // lamp's own falloff turning most of the pool into brown mud.
  pool: "#e0a95a",
  poolEdge: 0.25,
  // Floor albedo luminance the pool colour is set for (the forge floors, 0.088-0.108); other albedos scale round it.
  poolAl: 0.1,
  // Dark grade: blue x (a + b * sqrt(albedo)). Loop 2 D11: 0.7 + 0.6 put every floor mark within 6 sRGB levels; this
  // spreads them (contact band -24%, paint +35%) at about the same mean, albedo capped so light props stay in the dark.
  darkA: 0.45,
  darkB: 1.6,
  darkAlCap: 0.3,
  paper: "#161e2e",
  hatch: "#1e2a40",
  wall: "#7088b4",
  door: "#c9a462",
  prop: "#3d5175",
};

// The sim's light bands (detection.json light.bands, permille): the meter says DARK under `dark`.
export const DEFAULT_DARK = 0.15;

export function isLit(f: LightField, x: number, y: number, dark: number): boolean {
  return lightAtField(f, x, y) >= dark;
}

// The field as an RGBA8 texture: row 0 is map y 0. With `up` 1, one texel per field cell, so a linear read at
// uv = p / size is the same bilinear between cell centres as lightAtField. With `up` > 1 (loop 2, art 5) each cell is
// split into up x up texels filled by Catmull-Rom between the cell centres: the sim's light is a disc per lamp, and the
// bilinear contour of a half-tile field drew it as an octagon; the smooth fill is closer to the sim's own circle.
export function packField(f: LightField, out?: Uint8Array, up = 1): { data: Uint8Array; w: number; h: number } {
  const n = f.sub ?? 1;
  const W = f.w * n;
  const H = f.h * n;
  const w = W * up;
  const h = H * up;
  const data = out && out.length === w * h * 4 ? out : new Uint8Array(w * h * 4);
  const at = (x: number, y: number) => f.values[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))] ?? 0;
  const cr = (p0: number, p1: number, p2: number, p3: number, t: number) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  for (let y = 0; y < h; y++) {
    // Texel centre in cell units, relative to cell centres.
    const fy = (y + 0.5) / up - 0.5;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      let v: number;
      if (up === 1) v = at(x, y);
      else {
        const fx = (x + 0.5) / up - 0.5;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const row = (yy: number) => cr(at(x0 - 1, yy), at(x0, yy), at(x0 + 1, yy), at(x0 + 2, yy), tx);
        v = cr(row(y0 - 1), row(y0), row(y0 + 1), row(y0 + 2), ty);
      }
      const o = (y * w + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = Math.round(Math.min(1, Math.max(0, v)) * 255);
      data[o + 3] = 255;
    }
  }
  return { data, w, h };
}

export const FIELD_UP = 4;

// Body light for the night look: 1 where the meter says LIT, a dim share of the lit colour in the upper half of the DARK
// band, 0 below. `lit` is the switch after hysteresis.
export function bodyLight(L: number, dark: number, lit: boolean, dim = LOOK.charDim): number {
  if (lit) return 1;
  const u = Math.min(1, Math.max(0, (L - dark * 0.5) / (dark * 0.5)));
  return dim * u * u * (3 - 2 * u);
}

const lin = (hex: string) => new THREE.Color(hex);

const VERT_DECL = "#include <common>\nvarying vec3 ngW;";
const VERT_BODY = `#include <project_vertex>
{
	vec4 ngP = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		ngP = instanceMatrix * ngP;
	#endif
	ngW = ( modelMatrix * ngP ).xyz;
}`;
const FRAG_DECL = `#include <common>
varying vec3 ngW;
uniform float ngOn; uniform float ngSetOn; uniform sampler2D ngField; uniform vec2 ngFieldSize; uniform float ngDark;
uniform vec3 ngBlue; uniform vec3 ngCope; uniform vec3 ngWarm; uniform float ngWarmPull;
uniform sampler2D ngVis; uniform vec2 ngVisSize; uniform float ngBpOn;
uniform vec3 ngPool; uniform float ngPoolEdge; uniform float ngPoolAl; uniform vec3 ngDarkK;
float ngLight( vec2 p ) { return texture2D( ngField, p / ngFieldSize ).r; }
float ngSeen( vec2 p ) {
	vec2 uv = p / ngVisSize;
	if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) return 0.0;
	return texture2D( ngVis, uv ).r;
}`;

// Unseen-room test at the top of main() (perf critic loop 1, issue 4a), before any lighting is paid for. Faces sample the
// room on their own side (pushed along the face normal, from the position's screen derivatives since the shading normal
// does not exist yet), so a wall between a seen and an unseen room keeps its seen face; a top face (wall coping, a desk
// top) counts as seen if either side is.
const SET_EARLY = `#include <clipping_planes_fragment>
if ( ngSetOn > 0.5 && ngBpOn > 0.5 ) {
	vec3 ngGx = cross( dFdx( ngW ), dFdy( ngW ) );
	vec3 ngGN = dot( ngGx, ngGx ) > 1e-12 ? normalize( ngGx ) : vec3( 0.0, 1.0, 0.0 );
	vec2 q = ngW.xz + ngGN.xz * 0.12;
	float s = ngSeen( q );
	if ( ngGN.y > 0.7 && ngW.y > 0.3 ) s = max( s, max( max( ngSeen( q + vec2( 0.15, 0.0 ) ), ngSeen( q - vec2( 0.15, 0.0 ) ) ), max( ngSeen( q + vec2( 0.0, 0.15 ) ), ngSeen( q - vec2( 0.0, 0.15 ) ) ) ) );
	if ( s < 0.5 ) discard;
}`;

// Lamp light is skipped where the sim field is clearly dark (issue 4a): the grade throws it away there anyway, and dark
// floor is most of a night frame and spatially coherent, so whole GPU waves take the branch. The moon, the torches and
// the fill still light it, so the slate keeps its form.
const LAMP_GATE = "bool ngNoLamps = ngSetOn > 0.5 && ngLight( ngW.xz ) < ngDark - 0.03;\nif ( !ngNoLamps ) {\n";

export function gateLamps(frag: string): string {
  const src = frag.includes("#include <lights_fragment_begin>") ? frag.replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin) : frag;
  const a = src.indexOf("#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )");
  if (a < 0) return src;
  const b = src.indexOf("#pragma unroll_loop_end", a);
  const c = src.indexOf("#endif", b);
  if (b < 0 || c < 0) return src;
  const end = c + "#endif".length;
  // D10 (perf loop 2): a pixel outside a lamp's range skips that lamp's BRDF, so a lit pixel pays only for the lamps
  // that reach it (one, mostly) instead of all four in the pool.
  const loop = src.slice(a, end).replace("\t\tRE_Direct( directLight,", "\t\tif ( directLight.visible ) RE_Direct( directLight,");
  return src.slice(0, a) + LAMP_GATE + loop + "\n}" + src.slice(end);
}

const SET_FRAG = `#include <tonemapping_fragment>
if ( ngOn > 0.5 ) {
	vec3 ngN = inverseTransformDirection( normal, viewMatrix );
	float ngL = ngLight( ngW.xz );
	float ngAa = max( fwidth( ngL ), 1e-4 );
	float ngLit = smoothstep( ngDark - ngAa, ngDark + ngAa, ngL );
	float ngAl = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
	float ngTop = step( 0.7, ngN.y ) * step( 0.5, ngW.y );
	// Form inside the one hue: a fixed moon from the camera's left lights tops most, +x faces next, +z faces least,
	// and the forge's own shading (AO, moon) rides on top, so a van or a crate keeps its shape.
	float ngShade = 0.5 + 0.55 * clamp( dot( ngN, vec3( 0.55, 0.78, 0.3 ) ), 0.0, 1.0 );
	vec3 ngDk = ngBlue * ( ngDarkK.x + ngDarkK.y * sqrt( min( ngAl, ngDarkK.z ) ) ) * ngShade;
	ngDk += vec3( 0.55, 0.62, 0.8 ) * min( dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.25 ) * 0.6;
	ngDk = mix( ngDk, ngCope, ngTop * 0.85 );
	vec3 ngOut = ngDk;
	if ( ngLit > 0.0 ) {
		float ngLum = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
		vec3 ngWm = mix( gl_FragColor.rgb, ngLum * ngWarm, ngWarmPull ) * 1.3;
		ngWm = max( ngWm, diffuseColor.rgb * ngWarm * 0.3 );
		// The pool plateau on floor-facing surfaces: one amber, scaled by the albedo so marks and decals still read, up
		// to the last ngPoolEdge m, found from the field's slope (four taps, lit pixels only).
		float ngH = 0.12;
		vec2 ngGr = vec2( ngLight( ngW.xz + vec2( ngH, 0.0 ) ) - ngLight( ngW.xz - vec2( ngH, 0.0 ) ), ngLight( ngW.xz + vec2( 0.0, ngH ) ) - ngLight( ngW.xz - vec2( 0.0, ngH ) ) ) / ( 2.0 * ngH );
		float ngE = smoothstep( ngDark, ngDark + max( length( ngGr ) * ngPoolEdge, 1e-3 ), ngL );
		float ngUp = smoothstep( 0.6, 0.9, ngN.y );
		vec3 ngPl = ngPool * clamp( sqrt( ngAl / ngPoolAl ), 0.35, 1.8 );
		ngWm = max( ngWm, ngPl * ngUp );
		// A soft shoulder: lit tops keep their albedo instead of clipping to white.
		ngWm = mix( ngWm, 0.82 + 0.14 * ( 1.0 - exp( -( ngWm - 0.82 ) / 0.14 ) ), step( 0.82, ngWm ) );
		// The edge still steps (the meter's line), then eases in over the last ngPoolEdge m.
		ngOut = mix( ngDk, ngWm, ngLit * mix( 0.4, 1.0, ngE ) );
	}
	gl_FragColor.rgb = ngOut;
}`;

// Characters: per-material ngLitC (0 dark .. 1 lit), set each frame from the sim light where the character stands. The
// camera is orthographic, so the view direction is +z in view space and the rim is 1 - |n.z|.
const CHAR_FRAG = `#include <tonemapping_fragment>
if ( ngOn > 0.5 ) {
	vec3 ngN = inverseTransformDirection( normal, viewMatrix );
	float ngKey = 0.7 + 0.42 * clamp( dot( ngN, normalize( vec3( -0.35, 0.85, 0.4 ) ) ), 0.0, 1.0 );
	vec3 ngLt = diffuseColor.rgb * ngCharGain;
	float ngLtL = dot( ngLt, vec3( 0.2126, 0.7152, 0.0722 ) );
	ngLt *= clamp( ngCharMinLum / max( ngLtL, 1e-4 ), 1.0, 3.0 ) * ngKey * ngCharWarm;
	float ngRimV = smoothstep( 0.6, 0.9, 1.0 - abs( normalize( normal ).z ) );
	ngLt += ngCharLitRim * smoothstep( 0.5, 0.85, 1.0 - abs( normalize( normal ).z ) ) * smoothstep( 0.5, 1.0, ngLitC );
	vec3 ngDk = ngCharDark + ngCharRim * ngRimV;
	gl_FragColor.rgb = mix( ngDk, ngLt, ngLitC );
}`;

// Lamp floor pools (forge vfx): only where the sim says lit, and never in an unseen room.
const POOL_FRAG = `#include <tonemapping_fragment>
if ( ngSetOn > 0.5 ) {
	float ngK = ngOn > 0.5 ? step( ngDark, ngLight( ngW.xz ) ) : 1.0;
	if ( ngBpOn > 0.5 ) ngK *= step( 0.5, ngSeen( ngW.xz ) );
	gl_FragColor *= ngK;
}`;

const vert = (sh: T) => {
  sh.vertexShader = sh.vertexShader.replace("#include <common>", VERT_DECL).replace("#include <project_vertex>", VERT_BODY);
};

export class NightLook {
  private readonly blankField = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  private readonly blankVis = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  readonly uniforms = {
    // The grade (look.enabled) and, apart from it, "a set is bound": the unseen-room early-out (with ngBpOn) and the
    // dark-field lamp gate are savings, not looks, so ?look=0 keeps them and measures the grade alone (perf loop 2, D8).
    ngOn: { value: 0 },
    ngSetOn: { value: 0 },
    ngField: { value: this.blankField as T },
    ngFieldSize: { value: new THREE.Vector2(1, 1) },
    ngDark: { value: DEFAULT_DARK },
    ngBlue: { value: lin(LOOK.blue) },
    ngCope: { value: lin(LOOK.cope) },
    // Normalised to luminance 1, so the pull keeps the lamp's brightness.
    ngWarm: { value: new THREE.Vector3(...LOOK.warm).multiplyScalar(1 / (0.2126 * LOOK.warm[0] + 0.7152 * LOOK.warm[1] + 0.0722 * LOOK.warm[2])) },
    ngWarmPull: { value: LOOK.warmPull },
    ngVis: { value: this.blankVis as T },
    ngVisSize: { value: new THREE.Vector2(1, 1) },
    ngBpOn: { value: 0 },
    ngPool: { value: lin(LOOK.pool) },
    ngPoolEdge: { value: LOOK.poolEdge },
    ngPoolAl: { value: LOOK.poolAl },
    ngDarkK: { value: new THREE.Vector3(LOOK.darkA, LOOK.darkB, LOOK.darkAlCap) },
  };
  private readonly charShared = {
    ngCharGain: { value: LOOK.charGain },
    ngCharDark: { value: lin(LOOK.charDark) },
    ngCharRim: { value: lin(LOOK.charRim) },
    ngCharMinLum: { value: LOOK.charMinLum },
    ngCharWarm: { value: new THREE.Vector3(...LOOK.charWarm) },
    ngCharLitRim: { value: lin(LOOK.charLitRim).multiplyScalar(LOOK.charLitRimK) },
  };
  // Per character: the last lit/dark choice, for the switch band.
  private litState = new Map<EntityId, number>();
  private readonly charLit = new WeakMap<T, { value: number }>();
  private fieldTex: T;
  private fieldOf: LightField | undefined;
  private visTex: T;
  private visData: Uint8Array | undefined;
  private roomTex: T;
  private rooms: PlanRoom[] = [];
  private mapOf: object | undefined;
  private size = { w: 0, h: 0 };
  private sight: (() => ((x: number, y: number) => boolean) | undefined) | undefined;
  private nextSight = 0;
  private lastAt = { x: NaN, y: NaN };
  private seen = new Set<string>();
  private paper: T;
  private lines: T;
  readonly group: T = new THREE.Group();
  // Dev comparison switch (window.__isoLook): false draws the set as the forge lit it.
  enabled = true;
  // Unseen rooms as a plan; false keeps every room drawn.
  blueprint = true;
  // Read by the shot script and tests: the last frame's state.
  last: { seen: string[]; player?: { light: number; lit: boolean }; chars: Record<string, number> } = { seen: [], chars: {} };

  constructor(enabled = true, blueprint = true) {
    this.enabled = enabled;
    this.blueprint = blueprint;
    this.blankField.needsUpdate = true;
    this.blankVis.needsUpdate = true;
    this.group.name = "night-look";
    this.group.visible = false;
  }

  setDark(dark: number): void {
    this.uniforms.ngDark.value = dark;
  }

  // The pale rim on dark bodies: off when the screen-space outline is on, so a body has one edge, not two.
  setCharRim(on: boolean): void {
    this.charShared.ngCharRim.value = on ? lin(LOOK.charRim) : new THREE.Color(0, 0, 0);
  }

  // A fresh test per update (the player moves): his line of sight into a floor point.
  setSight(fn: () => ((x: number, y: number) => boolean) | undefined): void {
    this.sight = fn;
  }

  // ---------- material patches ----------

  patchSet(material: T): void {
    const vfx = material?.userData?.forge?.vfx;
    // Only the lamp pools: objective markers and exit glows are knowledge, not light.
    if (vfx) {
      if (!/^pool_light/.test(material.name ?? "")) return;
      const u = this.uniforms;
      addPatch(material, "night-pool", (sh) => {
        Object.assign(sh.uniforms, u);
        vert(sh);
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", FRAG_DECL).replace("#include <tonemapping_fragment>", POOL_FRAG);
      });
      return;
    }
    if (material?.isMeshStandardMaterial || material?.isMeshLambertMaterial || material?.isMeshPhongMaterial) {
      const u = this.uniforms;
      addPatch(material, "night-set", (sh) => {
        Object.assign(sh.uniforms, u);
        vert(sh);
        sh.fragmentShader = gateLamps(sh.fragmentShader.replace("#include <common>", FRAG_DECL).replace("#include <clipping_planes_fragment>", SET_EARLY).replace("#include <tonemapping_fragment>", SET_FRAG));
      });
    }
  }

  patchTree(root: T): void {
    root.traverse((o: T) => {
      if (o.isMesh) for (const m of [o.material].flat()) this.patchSet(m);
    });
  }

  patchChar(material: T): void {
    if (!this.enabled) return;
    if (!(material?.isMeshStandardMaterial || material?.isMeshLambertMaterial || material?.isMeshPhongMaterial)) return;
    let lit = this.charLit.get(material);
    if (!lit) this.charLit.set(material, (lit = { value: 1 }));
    const own = lit;
    const u = this.uniforms;
    const c = this.charShared;
    addPatch(material, "night-char", (sh) => {
      Object.assign(sh.uniforms, u, c, { ngLitC: own });
      vert(sh);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", FRAG_DECL + "\nuniform float ngLitC; uniform float ngCharGain; uniform vec3 ngCharDark; uniform vec3 ngCharRim; uniform float ngCharMinLum; uniform vec3 ngCharWarm; uniform vec3 ngCharLitRim;")
        .replace("#include <tonemapping_fragment>", CHAR_FRAG);
    });
  }

  // ---------- set binding ----------

  bind(scene: T, rooms: readonly PlanRoom[]): void {
    this.rooms = [...rooms];
    this.uniforms.ngOn.value = this.enabled ? 1 : 0;
    this.uniforms.ngSetOn.value = 1;
    this.mapOf = undefined;
    if (!this.group.parent) scene.add(this.group);
  }

  unbind(): void {
    this.uniforms.ngOn.value = 0;
    this.uniforms.ngSetOn.value = 0;
    this.uniforms.ngBpOn.value = 0;
    this.group.visible = false;
    this.rooms = [];
    this.mapOf = undefined;
  }

  private buildPlan(frame: Frame, art: ArtPack): void {
    const { w, h } = frame.view.map.size;
    this.size = { w, h };
    for (const m of [this.paper, this.lines]) if (m) (this.group.remove(m), m.geometry.dispose(), m.material.dispose());
    const sub = 2;
    this.visData = new Uint8Array(w * sub * h * sub).fill(255);
    this.visTex?.dispose();
    this.visTex = new THREE.DataTexture(this.visData, w * sub, h * sub, THREE.RedFormat);
    this.visTex.magFilter = this.visTex.minFilter = THREE.NearestFilter;
    this.visTex.needsUpdate = true;
    this.uniforms.ngVis.value = this.visTex;
    this.uniforms.ngVisSize.value.set(w, h);
    const u = this.uniforms;
    const planMat = (frag: string, extra: Record<string, unknown> = {}) =>
      new THREE.ShaderMaterial({
        uniforms: { ngVis: u.ngVis, ngVisSize: u.ngVisSize, ngBpOn: u.ngBpOn, ...extra },
        vertexShader: "varying vec3 ngW;\nattribute vec3 color;\nvarying vec3 vC;\nvoid main() { vC = color; vec4 p = modelMatrix * vec4( position, 1.0 ); ngW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
        fragmentShader: `varying vec3 ngW;\nvarying vec3 vC;\nuniform sampler2D ngVis; uniform vec2 ngVisSize; uniform float ngBpOn;\nfloat ngSeen( vec2 p ) { vec2 uv = p / ngVisSize; if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) return 0.0; return texture2D( ngVis, uv ).r; }\n${frag}`,
      });
    // Inside any room (not the void round the level), for the hatch: one texel per half tile.
    const inRoom = new Uint8Array(w * sub * h * sub);
    for (const r of this.rooms)
      for (const q of r.rects)
        for (let y = Math.max(0, q.z * sub); y < Math.min(h * sub, (q.z + q.d) * sub); y++) for (let x = Math.max(0, q.x * sub); x < Math.min(w * sub, (q.x + q.w) * sub); x++) inRoom[y * w * sub + x] = 255;
    this.roomTex?.dispose();
    this.roomTex = new THREE.DataTexture(inRoom, w * sub, h * sub, THREE.RedFormat);
    this.roomTex.magFilter = this.roomTex.minFilter = THREE.NearestFilter;
    this.roomTex.needsUpdate = true;
    // The paper: under the whole level and its margin, shown only where the set dropped out (and off the map).
    const pg = new THREE.PlaneGeometry(w + 80, h + 80).rotateX(-Math.PI / 2);
    pg.setAttribute("color", new THREE.Float32BufferAttribute(new Array(pg.attributes.position.count * 3).fill(0), 3));
    this.paper = new THREE.Mesh(
      pg,
      planMat(
        `uniform vec3 uPaper; uniform vec3 uHatch; uniform sampler2D uRoom;
float inRoom( vec2 p ) { vec2 uv = p / ngVisSize; if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) return 0.0; return texture2D( uRoom, uv ).r; }
void main() {
	if ( ngBpOn > 0.5 && ngSeen( ngW.xz ) > 0.5 ) discard;
	// A calm hatch (art loop 2, issue 7: long diagonals over the void read as rain): only inside rooms, 0.4 m in from
	// their walls, widely spaced and low contrast, fading out toward seen floor.
	float room = min( min( inRoom( ngW.xz + vec2( 0.4, 0.0 ) ), inRoom( ngW.xz - vec2( 0.4, 0.0 ) ) ), min( inRoom( ngW.xz + vec2( 0.0, 0.4 ) ), inRoom( ngW.xz - vec2( 0.0, 0.4 ) ) ) );
	float near = 0.0;
	for ( int i = 0; i < 4; i++ ) {
		vec2 o = vec2( i == 0 ? 1.2 : i == 1 ? -1.2 : 0.0, i == 2 ? 1.2 : i == 3 ? -1.2 : 0.0 );
		near = max( near, ngSeen( ngW.xz + o ) );
	}
	float h = ngW.x / 1.6;
	float fw = fwidth( h );
	float ln = ( 1.0 - smoothstep( 0.02 - fw, 0.02 + fw, abs( fract( h ) - 0.5 ) ) ) * room * ( 1.0 - 0.7 * near );
	gl_FragColor = vec4( mix( uPaper, uHatch, ln ), 1.0 );
	#include <colorspace_fragment>
}`,
        { uPaper: { value: lin(LOOK.paper) }, uHatch: { value: lin(LOOK.hatch) }, uRoom: { value: this.roomTex } },
      ),
    );
    this.paper.position.set(w / 2, -0.03, h / 2);
    this.paper.renderOrder = -1;
    // The lines: walls, doors and prop outlines as flat bands just over the floor, shown only in unseen rooms.
    const col: Record<PlanKind, T> = { wall: lin(LOOK.wall), door: lin(LOOK.door), prop: lin(LOOK.prop) };
    const width: Record<PlanKind, number> = { wall: 0.07, door: 0.06, prop: 0.035 };
    const pos: number[] = [];
    const cs: number[] = [];
    for (const [x1, y1, x2, y2, kind] of planLines(frame.view, art)) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1e-6) continue;
      const hw = width[kind] / 2;
      const ux = (x2 - x1) / len;
      const uy = (y2 - y1) / len;
      const nx = -uy * hw;
      const ny = ux * hw;
      const sx = x1 - ux * hw;
      const sy = y1 - uy * hw;
      const ex = x2 + ux * hw;
      const ey = y2 + uy * hw;
      const y = kind === "prop" ? 0.012 : 0.016;
      pos.push(sx + nx, y, sy + ny, ex + nx, y, ey + ny, ex - nx, y, ey - ny, sx + nx, y, sy + ny, ex - nx, y, ey - ny, sx - nx, y, sy - ny);
      const c = col[kind];
      for (let k = 0; k < 6; k++) cs.push(c.r, c.g, c.b);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    lg.setAttribute("color", new THREE.Float32BufferAttribute(cs, 3));
    const lm = planMat(
      `void main() {
	if ( ngBpOn < 0.5 || ngSeen( ngW.xz ) > 0.5 ) discard;
	gl_FragColor = vec4( vC, 1.0 );
	#include <colorspace_fragment>
}`,
    );
    lm.side = THREE.DoubleSide;
    this.lines = new THREE.Mesh(lg, lm);
    this.lines.frustumCulled = false;
    this.group.add(this.paper, this.lines);
  }

  // ---------- per frame ----------

  // `nodes`: the character nodes; `playerLight`: the sim's light at the player (the meter's own value).
  update(frame: Frame, art: ArtPack, nodes: ReadonlyMap<EntityId, T>, dt: number, now: number): void {
    const bound = this.rooms.length > 0;
    this.uniforms.ngOn.value = this.enabled && bound ? 1 : 0;
    this.uniforms.ngSetOn.value = bound ? 1 : 0;
    this.group.visible = bound && this.blueprint;
    if (!bound) return;
    const view = frame.view;
    if (this.mapOf !== view.map) {
      this.mapOf = view.map;
      this.buildPlan(frame, art);
      this.nextSight = 0;
    }
    const f = view.detect?.lightField;
    if (f && f !== this.fieldOf) {
      this.fieldOf = f;
      const p = packField(f, this.fieldTex?.image?.data, FIELD_UP);
      if (!this.fieldTex || this.fieldTex.image.width !== p.w || this.fieldTex.image.height !== p.h) {
        this.fieldTex?.dispose();
        this.fieldTex = new THREE.DataTexture(p.data, p.w, p.h, THREE.RGBAFormat);
        this.fieldTex.magFilter = this.fieldTex.minFilter = THREE.LinearFilter;
      }
      this.fieldTex.needsUpdate = true;
      this.uniforms.ngField.value = this.fieldTex;
      this.uniforms.ngFieldSize.value.set(f.w, f.h);
    }
    const dark = this.uniforms.ngDark.value;
    const player = view.entities.find((e) => e.id === -1);
    // Rooms seen now: a few times a second, or at once after a step of half a tile.
    this.uniforms.ngBpOn.value = this.blueprint ? 1 : 0;
    if (this.blueprint && player && (now >= this.nextSight || Math.hypot(player.x - this.lastAt.x, player.y - this.lastAt.y) > 0.5)) {
      this.nextSight = now + 0.25;
      this.lastAt = { x: player.x, y: player.y };
      this.seen = visibleRooms(this.rooms, player, this.sight?.());
      const m = roomMask(this.rooms, this.seen, this.size.w, this.size.h, 2);
      if (this.visData && m.length === this.visData.length) {
        this.visData.set(m);
        this.visTex.needsUpdate = true;
      }
    }
    // Lit or dark per body, from the field at the drawn feet (the interpolated node, so it moves smoothly), with a
    // switch band round the dark line so a pool edge does not flicker the body.
    const hudLight = view.detect?.hud?.light;
    const chars: Record<string, number> = {};
    const k = Math.min(1, dt * 12);
    const hy = LOOK.charHyst;
    for (const [id, node] of nodes) {
      // The player's body takes the meter's own value (art loop 2, issue 6: a body drawn black over a pool edge); the
      // others read the field at their drawn feet.
      const L = id === -1 && hudLight !== undefined ? hudLight : f ? lightAtField(f, node.position.x, node.position.z) : 1;
      const was = this.litState.get(id);
      const lit = L >= dark + hy ? 1 : L < dark - hy ? 0 : (was ?? (L >= dark ? 1 : 0));
      this.litState.set(id, lit);
      const want = bodyLight(L, dark, lit === 1);
      node.traverse((o: T) => {
        if (!o.isMesh) return;
        for (const m of [o.material].flat()) {
          const u = this.charLit.get(m);
          if (u) u.value = frame.reducedMotion ? want : u.value + (want - u.value) * k;
        }
      });
      chars[id] = lit;
    }
    this.last = { seen: [...this.seen], player: hudLight !== undefined ? { light: hudLight, lit: hudLight >= dark } : undefined, chars };
  }
}
