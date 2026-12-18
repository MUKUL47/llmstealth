import * as THREE from "./vendor/three.module.js";
import { perfBill } from "./perf-probe.js";

// The set moon's shadow map, cached (perf critic loop 2, issue 2: it re-submitted about 155 static draws a frame on a
// CPU-bound frame). The set's own subtree is drawn into the map only when the static key changes; every other frame
// the cached depth is blitted back and only the casters outside the set (the characters) are drawn over it.

type T = any;

// Everything that changes the set's depth from the moon: the moon's fitted box and position, the focus room (the wall
// cut), and each bound node's place, turn, height, visibility and open state. Characters are not inputs: they are
// drawn every frame on top of the cache.
export interface MoonFit {
  left: number;
  right: number;
  top: number;
  bottom: number;
  px: number;
  py: number;
  pz: number;
}

export function moonKey(out: number[], moon: MoonFit, focus: string | null, nodes: readonly number[]): number[] {
  out.length = 0;
  out.push(moon.left, moon.right, moon.top, moon.bottom, moon.px, moon.py, moon.pz, hashStr(focus ?? ""));
  for (const v of nodes) out.push(v);
  return out;
}

export function keyChanged(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return true;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i]! - b[i]!) > 1e-4) return true;
  return false;
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

const noop = () => {};

export class MoonShadowCache {
  enabled = true;
  // The set's root: its subtree is the static part.
  root: T = null;
  stale = true;
  readonly counts = { static: 0, cached: 0 };
  private cache: T = null;
  private rest: T[] = [];
  private key: number[] = [];
  private next: number[] = [];

  constructor(private readonly gl: T) {
    const sm = gl.shadowMap;
    const orig = sm.render.bind(sm);
    sm.render = (lights: T[], scene: T, cam: T) => {
      const root = this.root;
      // The set post's mask pass turns the shadow update off; Three then draws nothing, and neither does the cache.
      const moon = this.enabled && root && (sm.autoUpdate || sm.needsUpdate) ? lights.find((l: T) => l.isDirectionalLight && l.castShadow && under(l, root)) : undefined;
      if (!moon) {
        // Switched off at run time: hand the moon back to Three's own per-frame update.
        if (!this.enabled && root) for (const l of lights) if (l.isDirectionalLight && under(l, root)) l.shadow.autoUpdate = true;
        return orig(lights, scene, cam);
      }
      this.rest.length = 0;
      for (const l of lights) if (l !== moon) this.rest.push(l);
      if (this.rest.length) orig(this.rest, scene, cam);
      this.renderMoon(moon, scene, cam, orig);
    };
  }

  // Called once a frame with the current static key; a change re-renders the set into the map.
  update(moon: MoonFit, focus: string | null, nodes: readonly number[]): void {
    moonKey(this.next, moon, focus, nodes);
    if (keyChanged(this.key, this.next)) {
      this.stale = true;
      [this.key, this.next] = [this.next, this.key];
    }
  }

  private renderMoon(moon: T, scene: T, cam: T, orig: (l: T[], s: T, c: T) => void): void {
    const sh = moon.shadow;
    sh.autoUpdate = false;
    const map = sh.map;
    const fresh = this.stale || !map || !this.cache || this.cache.width !== map.width || this.cache.height !== map.height;
    if (fresh) {
      sh.needsUpdate = true;
      orig([moon], this.root, cam);
      this.ensureCache(sh.map);
      perfBill("shadow:moon");
      blitDepth(this.gl, sh.map, this.cache);
      this.stale = false;
      this.counts.static++;
    } else {
      perfBill("shadow:moon");
      blitDepth(this.gl, this.cache, map);
      this.counts.cached++;
    }
    const vis = this.root.visible;
    const clear = this.gl.clear;
    this.root.visible = false;
    this.gl.clear = noop;
    sh.needsUpdate = true;
    try {
      orig([moon], scene, cam);
    } finally {
      this.gl.clear = clear;
      this.root.visible = vis;
    }
  }

  private ensureCache(map: T): void {
    if (this.cache && this.cache.width === map.width && this.cache.height === map.height) return;
    this.cache?.dispose();
    const dt = new THREE.DepthTexture(map.width, map.height, THREE.UnsignedIntType);
    this.cache = new THREE.WebGLRenderTarget(map.width, map.height, { depthBuffer: true, depthTexture: dt });
    this.gl.initRenderTarget(this.cache);
  }

  // A new set, or none: the next frame draws the map whole.
  reset(root: T): void {
    this.root = root;
    this.stale = true;
    this.key.length = 0;
    if (!root) {
      this.cache?.dispose();
      this.cache = null;
    }
  }

  dispose(): void {
    this.cache?.dispose();
    this.cache = null;
  }
}

function under(o: T, root: T): boolean {
  for (let p = o; p; p = p.parent) if (p === root) return true;
  return false;
}

// WebGL2 depth blit between two same-size DEPTH24 targets, through Three's state so its framebuffer cache stays right.
function blitDepth(gl: T, src: T, dst: T): void {
  const ctx = gl.getContext() as WebGL2RenderingContext;
  const st = gl.state;
  const a = gl.properties.get(src).__webglFramebuffer;
  const b = gl.properties.get(dst).__webglFramebuffer;
  if (!a || !b) return;
  st.bindFramebuffer(ctx.READ_FRAMEBUFFER, a);
  st.bindFramebuffer(ctx.DRAW_FRAMEBUFFER, b);
  ctx.blitFramebuffer(0, 0, src.width, src.height, 0, 0, dst.width, dst.height, ctx.DEPTH_BUFFER_BIT, ctx.NEAREST);
  st.bindFramebuffer(ctx.READ_FRAMEBUFFER, null);
  st.bindFramebuffer(ctx.DRAW_FRAMEBUFFER, null);
}
