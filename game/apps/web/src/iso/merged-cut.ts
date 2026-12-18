// One placement inside the forge's merged static cells (forge README "Static merge"): its triangles are baked to world
// space into shared cell meshes, so its own node holds only sockets and moving or cutting it means editing its vertex
// range. Used for the van, which must drop to a stub when the player is behind it and must drive off when it leaves.
import { forgeOf } from "./set-scene.js";

type T = any;

interface Part {
  mesh: T;
  verts: Uint32Array;
  // World-space positions as merged, per vertex in `verts`.
  base: Float32Array;
}

export class MergedInstance {
  private parts: Part[] = [];
  private applied = { k: 1, dx: 0, dz: 0 };
  // Highest vertex as merged, m.
  readonly top: number;

  private constructor(root: T, instance: string) {
    let top = 0;
    root.traverse((o: T) => {
      const range = forgeOf(o).merged?.instances?.[instance] as [number, number] | undefined;
      const idx = o.geometry?.index;
      const pos = o.geometry?.attributes?.position;
      if (!range || !idx || !pos) return;
      const set = new Set<number>();
      for (let i = range[0]; i < range[0] + range[1]; i++) set.add(idx.getX(i));
      const verts = Uint32Array.from(set);
      const base = new Float32Array(verts.length * 3);
      verts.forEach((v, i) => {
        base[i * 3] = pos.getX(v);
        base[i * 3 + 1] = pos.getY(v);
        base[i * 3 + 2] = pos.getZ(v);
        top = Math.max(top, pos.getY(v));
      });
      this.parts.push({ mesh: o, verts, base });
    });
    this.top = top;
  }

  static find(root: T, instance: string): MergedInstance | undefined {
    const m = new MergedInstance(root, instance);
    return m.parts.length ? m : undefined;
  }

  // Height scale about the floor and a floor shift (tiles) from where it was merged.
  set(k: number, dx: number, dz: number): void {
    const a = this.applied;
    if (Math.abs(a.k - k) < 1e-3 && Math.abs(a.dx - dx) < 1e-4 && Math.abs(a.dz - dz) < 1e-4) return;
    const moved = a.dx !== dx || a.dz !== dz;
    this.applied = { k, dx, dz };
    for (const p of this.parts) {
      const pos = p.mesh.geometry.attributes.position;
      p.verts.forEach((v, i) => pos.setXYZ(v, p.base[i * 3]! + dx, p.base[i * 3 + 1]! * k, p.base[i * 3 + 2]! + dz));
      pos.needsUpdate = true;
      // The cell is frustum-culled as a whole: a van driving off must not vanish with its old cell's bounds.
      if (moved) p.mesh.geometry.computeBoundingSphere();
    }
  }
}
