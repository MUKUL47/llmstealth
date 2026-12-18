// Whether a tall occluder stands between the iso camera and a character, so the x-ray rim shows only when the body is
// really behind something (critic 3D round 1 B3, A4-8). A CPU ray test against the set's triangles: the rim's
// GreaterDepth test alone also fires behind the 0.9 m cut walls, desks and the floor lip.
import * as THREE from "./vendor/three.module.js";

type T = any;

export interface ProbeOptions {
  // Only surface at or above this height counts: a hit lower down is a desk or a cut wall, not a tall occluder.
  minY?: number;
  // Meshes left out entirely (VFX, overlays).
  skip?: (mesh: T) => boolean;
  // A clipped mesh only occludes below its clip height.
  clipY?: (mesh: T) => number;
  cell?: number;
}

interface Owner {
  mesh: T;
  clipY: number;
  // World matrix the triangles were baked with; a moved node (a door leaf, the van) is re-baked on the next test.
  baked: Float32Array;
  start: number;
  count: number;
}

const DEFAULT_MIN_Y = 1.2;
// Bucket triangles by a padded box, so sampling the ray every SAMPLE m never steps over one it crosses.
const PAD = 0.5;
const SAMPLE = 0.3;
const TOP = 3.2;

export class OcclusionProbe {
  private readonly minY: number;
  private readonly cell: number;
  private owners: Owner[] = [];
  // 9 floats per triangle, plus the owner index.
  private tri = new Float32Array(0);
  private triOwner = new Int32Array(0);
  private grid = new Map<number, number[]>();
  private dynamic: number[] = [];
  private stamp = new Uint32Array(0);
  private visit = 0;
  private visible = new Uint8Array(0);

  constructor(root: T, opts: ProbeOptions = {}) {
    this.minY = opts.minY ?? DEFAULT_MIN_Y;
    this.cell = opts.cell ?? 1;
    root.updateMatrixWorld(true);
    const meshes: T[] = [];
    root.traverse((o: T) => {
      if (o.isMesh && o.geometry?.attributes?.position && !o.isSkinnedMesh && !opts.skip?.(o)) meshes.push(o);
    });
    const tris: number[] = [];
    const owners: number[] = [];
    const v = new THREE.Vector3();
    for (const mesh of meshes) {
      const start = tris.length / 9;
      this.bakeInto(mesh, tris, v);
      const count = tris.length / 9 - start;
      const k = this.owners.length;
      for (let i = 0; i < count; i++) owners.push(k);
      this.owners.push({ mesh, clipY: opts.clipY?.(mesh) ?? Infinity, baked: Float32Array.from(mesh.matrixWorld.elements), start, count });
    }
    this.tri = Float32Array.from(tris);
    this.triOwner = Int32Array.from(owners);
    this.stamp = new Uint32Array(this.triOwner.length);
    this.visible = new Uint8Array(this.owners.length);
    this.rebucket();
    this.prepare();
  }

  get triangles(): number {
    return this.triOwner.length;
  }

  // Triangles of one mesh in world space; a mesh whose triangles all sit below minY adds none.
  private bakeInto(mesh: T, out: number[], v: T): void {
    const pos = mesh.geometry.attributes.position;
    const idx = mesh.geometry.index;
    const n = idx ? idx.count : pos.count;
    const m = mesh.matrixWorld;
    const p = new Float32Array(9);
    for (let i = 0; i + 2 < n; i += 3) {
      let top = -Infinity;
      for (let c = 0; c < 3; c++) {
        const k = idx ? idx.getX(i + c) : i + c;
        v.fromBufferAttribute(pos, k).applyMatrix4(m);
        p[c * 3] = v.x;
        p[c * 3 + 1] = v.y;
        p[c * 3 + 2] = v.z;
        top = Math.max(top, v.y);
      }
      if (top < this.minY) continue;
      for (let c = 0; c < 9; c++) out.push(p[c]!);
    }
  }

  private key(cx: number, cz: number): number {
    return (cx + 4096) * 8192 + (cz + 4096);
  }

  private rebucket(): void {
    this.grid.clear();
    const t = this.tri;
    for (let i = 0; i < this.triOwner.length; i++) {
      const o = i * 9;
      const x0 = Math.floor((Math.min(t[o]!, t[o + 3]!, t[o + 6]!) - PAD) / this.cell);
      const x1 = Math.floor((Math.max(t[o]!, t[o + 3]!, t[o + 6]!) + PAD) / this.cell);
      const z0 = Math.floor((Math.min(t[o + 2]!, t[o + 5]!, t[o + 8]!) - PAD) / this.cell);
      const z1 = Math.floor((Math.max(t[o + 2]!, t[o + 5]!, t[o + 8]!) + PAD) / this.cell);
      // A huge triangle (a ground plane under minY never gets here) would flood the grid; test it on every ray instead.
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 64) {
        this.dynamic.push(i);
        continue;
      }
      for (let cx = x0; cx <= x1; cx++)
        for (let cz = z0; cz <= z1; cz++) {
          const k = this.key(cx, cz);
          let b = this.grid.get(k);
          if (!b) this.grid.set(k, (b = []));
          b.push(i);
        }
    }
  }

  // Re-bakes owners whose node moved since the last bake; the triangle count of a mesh never changes, so it is in place.
  private refresh(): void {
    let moved = false;
    const v = new THREE.Vector3();
    for (const o of this.owners) {
      const e = o.mesh.matrixWorld.elements;
      let same = true;
      for (let i = 0; i < 16; i++) if (Math.abs(e[i] - o.baked[i]!) > 1e-5) (same = false), (i = 16);
      if (same) continue;
      const tris: number[] = [];
      // Same filter as the first bake, so a moved mesh keeps its slot only when its kept count matches.
      this.bakeInto(o.mesh, tris, v);
      if (tris.length / 9 === o.count) this.tri.set(tris, o.start * 9);
      o.baked.set(e);
      moved = true;
    }
    if (moved) {
      this.dynamic = [];
      this.rebucket();
    }
  }

  private visibleChain(o: T): boolean {
    for (let n = o; n; n = n.parent) if (!n.visible) return false;
    return true;
  }

  // Once per frame before occluded(): picks up moved nodes and the cut's visibility.
  prepare(): void {
    this.refresh();
    for (let k = 0; k < this.owners.length; k++) this.visible[k] = this.visibleChain(this.owners[k]!.mesh) ? 1 : 0;
  }

  // True if a ray from any sample point on a body at (x, z) toward the camera (`back`, unit, pointing at the eye)
  // crosses visible surface at or above minY before it climbs past the tallest wall.
  occluded(x: number, z: number, back: { x: number; y: number; z: number }, heights: readonly number[] = [0.35, 0.9, 1.45], side = 0.18): boolean {
    if (back.y <= 1e-6 || !this.triOwner.length) return false;
    this.visit++;
    if (this.visit === 0xffffffff) (this.stamp.fill(0), (this.visit = 1));
    // Right on the floor, across the view: back x (0, 1, 0).
    const rl = Math.hypot(back.z, back.x) || 1;
    const rx = back.z / rl;
    const rz = -back.x / rl;
    for (const h of heights) {
      for (const s of [0, -side, side]) {
        if (this.ray(x + rx * s, h, z + rz * s, back)) return true;
      }
    }
    return false;
  }

  private ray(ox: number, oy: number, oz: number, d: { x: number; y: number; z: number }): boolean {
    const tMax = (TOP - oy) / d.y;
    if (tMax <= 0) return false;
    const horiz = Math.hypot(d.x, d.z) * tMax;
    const steps = Math.max(1, Math.ceil(horiz / SAMPLE));
    const tests = (i: number) => this.hit(i, ox, oy, oz, d, tMax);
    for (const i of this.dynamic) if (tests(i)) return true;
    let lastKey = NaN;
    for (let s = 0; s <= steps; s++) {
      const t = (tMax * s) / steps;
      const k = this.key(Math.floor((ox + d.x * t) / this.cell), Math.floor((oz + d.z * t) / this.cell));
      if (k === lastKey) continue;
      lastKey = k;
      const b = this.grid.get(k);
      if (!b) continue;
      for (const i of b) if (tests(i)) return true;
    }
    return false;
  }

  // Möller-Trumbore, both faces; counts only a hit at or above minY and under the owner's clip height.
  private hit(i: number, ox: number, oy: number, oz: number, d: { x: number; y: number; z: number }, tMax: number): boolean {
    if (this.stamp[i] === this.visit) return false;
    this.stamp[i] = this.visit;
    const owner = this.triOwner[i]!;
    if (!this.visible[owner]) return false;
    const t = this.tri;
    const o = i * 9;
    const ax = t[o]!, ay = t[o + 1]!, az = t[o + 2]!;
    const e1x = t[o + 3]! - ax, e1y = t[o + 4]! - ay, e1z = t[o + 5]! - az;
    const e2x = t[o + 6]! - ax, e2y = t[o + 7]! - ay, e2z = t[o + 8]! - az;
    const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-9) return false;
    const inv = 1 / det;
    const sx = ox - ax, sy = oy - ay, sz = oz - az;
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) return false;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (d.x * qx + d.y * qy + d.z * qz) * inv;
    if (v < 0 || u + v > 1) return false;
    const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (tt < 1e-3 || tt > tMax) return false;
    const hy = oy + d.y * tt;
    return hy >= this.minY && hy <= this.owners[owner]!.clipY;
  }
}
