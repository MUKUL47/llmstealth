import * as THREE from "./vendor/three.module.js";
import type { SafeGrid } from "./crouch-safe.js";

// Cones you can trust (critic 3D round 2, fix 2; Shadow Tactics): one flat fill with hard edges, a hatched part where a
// crouched player is out of sight, and an alert fill that grows from the guard's eyes toward the player as his meter
// rises, all in the fill's own shader, so a cone stays one fill draw. The fill darkens what is under it as well as
// tinting it (premultiplied blend), so it holds on a warm lit floor as well as on the dark blue.

type T = any;

// Tiles from the eye the alert fill reaches: the meter's share of the way to the player, so a full meter touches him.
export function alertReach(meter: number, eye: { x: number; y: number }, player: { x: number; y: number } | undefined, range: number): number {
  if (!(meter > 0.02)) return 0;
  const d = player ? Math.hypot(player.x - eye.x, player.y - eye.y) : range;
  return Math.min(range, Math.max(0.35, Math.min(1, meter) * Math.min(d, range)));
}

const VERT = "varying vec2 vP;\nvoid main() { vec4 p = modelMatrix * vec4( position, 1.0 ); vP = p.xz; gl_Position = projectionMatrix * viewMatrix * p; }";
const FRAG = `varying vec2 vP;
uniform vec3 uCol; uniform float uTint; uniform float uDark;
uniform vec2 uEye; uniform float uRange; uniform float uAlertR; uniform vec3 uAlertCol;
uniform sampler2D uSafe; uniform vec4 uSafeRect; uniform float uSafeOn;
void main() {
	vec3 col = uCol;
	float d = distance( vP, uEye );
	// The base fill fades out over the cone's far half (loop 2, art 3); the hatch and the alert fill keep full weight.
	float far = 1.0 - 0.85 * smoothstep( 0.45 * uRange, uRange, d );
	float tint = uTint * far;
	float dk = uDark * far;
	if ( uSafeOn > 0.5 ) {
		float safe = smoothstep( 0.35, 0.65, texture2D( uSafe, ( vP - uSafeRect.xy ) / uSafeRect.zw ).r );
		// World-anchored stripes, so the hatch does not crawl as the guard turns.
		float h = ( vP.x - vP.y ) / 0.24;
		float fw = fwidth( h );
		float ln = 1.0 - smoothstep( 0.16 - fw, 0.16 + fw, abs( fract( h ) - 0.5 ) );
		tint = mix( tint, 0.9 * ln, safe );
		dk = mix( dk, mix( 0.1, 0.72, ln ), safe );
	}
	float fd = fwidth( d );
	float alert = uAlertR > 0.0 ? 1.0 - smoothstep( uAlertR - fd, uAlertR + fd, d ) : 0.0;
	col = mix( col, uAlertCol, alert );
	tint = mix( tint, 0.7, alert );
	dk = mix( dk, 0.72, alert );
	gl_FragColor = vec4( linearToOutputTexel( vec4( col, 1.0 ) ).rgb * tint, dk );
}`;

const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blank.needsUpdate = true;

export interface ConeLook {
  color: string;
  tint: number;
  dark: number;
  eye: { x: number; y: number };
  // Tiles: the cone's full reach.
  range: number;
  alertR: number;
  alertColor: string;
  safe?: { grid: SafeGrid; tex: T };
}

// One material per cone, kept across frames and only re-fed: a fresh ShaderMaterial each frame, disposed the next,
// drops its program to zero users, so Three would recompile the shader every frame.
export function setConeLook(m: T, c: ConeLook): void {
  const u = m.uniforms;
  u.uCol.value.set(c.color);
  u.uTint.value = c.tint;
  u.uDark.value = c.dark;
  u.uEye.value.set(c.eye.x, c.eye.y);
  u.uRange.value = c.range;
  u.uAlertR.value = c.alertR;
  u.uAlertCol.value.set(c.alertColor);
  u.uSafe.value = c.safe?.tex ?? blank;
  if (c.safe) u.uSafeRect.value.set(c.safe.grid.x0, c.safe.grid.y0, c.safe.grid.w * c.safe.grid.cell, c.safe.grid.h * c.safe.grid.cell);
  u.uSafeOn.value = c.safe ? 1 : 0;
}

export function coneMaterial(c: ConeLook): T {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uCol: { value: new THREE.Color(c.color) },
      uTint: { value: c.tint },
      uDark: { value: c.dark },
      uEye: { value: new THREE.Vector2(c.eye.x, c.eye.y) },
      uRange: { value: c.range },
      uAlertR: { value: c.alertR },
      uAlertCol: { value: new THREE.Color(c.alertColor) },
      uSafe: { value: c.safe?.tex ?? blank },
      uSafeRect: { value: c.safe ? new THREE.Vector4(c.safe.grid.x0, c.safe.grid.y0, c.safe.grid.w * c.safe.grid.cell, c.safe.grid.h * c.safe.grid.cell) : new THREE.Vector4(0, 0, 1, 1) },
      uSafeOn: { value: c.safe ? 1 : 0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquation: THREE.AddEquation,
  });
  return m;
}

// The safe grid as a texture: linear filtering turns the cell staircase into a smooth contour at 0.5.
export function safeTexture(g: SafeGrid): T {
  const data = new Uint8Array(g.w * g.h * 4);
  for (let i = 0; i < g.w * g.h; i++) {
    const v = g.data[i] ? 255 : 0;
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, g.w, g.h, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
