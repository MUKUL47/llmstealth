import * as THREE from "./vendor/three.module.js";

type T = any;

// A geometry rewritten in place every frame (cones, bands, arcs): the buffers grow by doubling and are otherwise
// reused, so a moving guard costs no new GPU buffers and no garbage (perf critic loop 1, issue 6).
export class DynGeo {
  readonly geo: T = new THREE.BufferGeometry();
  pos: Float32Array = new Float32Array(0);
  col: Float32Array | null = null;
  idx: Uint32Array | null = null;
  private verts = 0;
  private indices = 0;

  constructor(
    private readonly color: boolean,
    private readonly indexed: boolean,
  ) {}

  // Room for `verts` vertices and `indices` indices; returns the arrays to write into.
  reserve(verts: number, indices = 0): this {
    if (verts > this.verts || (this.indexed && indices > this.indices)) {
      const v = Math.max(64, verts * 2, this.verts);
      const n = this.indexed ? Math.max(192, indices * 2, this.indices) : 0;
      // The old GPU buffers go with the old attributes.
      this.geo.dispose();
      this.pos = new Float32Array(v * 3);
      this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      if (this.color) {
        this.col = new Float32Array(v * 3);
        this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
      }
      if (this.indexed) {
        this.idx = new Uint32Array(n);
        this.geo.setIndex(new THREE.BufferAttribute(this.idx, 1).setUsage(THREE.DynamicDrawUsage));
      }
      this.verts = v;
      this.indices = n;
    }
    return this;
  }

  // `count`: indices when indexed, else vertices.
  commit(count: number, verts: number): void {
    this.geo.setDrawRange(0, count);
    const p = this.geo.attributes.position;
    p.clearUpdateRanges();
    p.addUpdateRange(0, verts * 3);
    p.needsUpdate = true;
    if (this.col) {
      const c = this.geo.attributes.color;
      c.clearUpdateRanges();
      c.addUpdateRange(0, verts * 3);
      c.needsUpdate = true;
    }
    if (this.indexed) {
      const i = this.geo.index;
      i.clearUpdateRanges();
      i.addUpdateRange(0, count);
      i.needsUpdate = true;
    }
  }

  dispose(): void {
    this.geo.dispose();
  }
}
