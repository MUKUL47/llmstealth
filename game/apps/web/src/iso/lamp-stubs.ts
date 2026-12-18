import * as THREE from "./vendor/three.module.js";
import { addPatch } from "./light-mask.js";
import { forgeOf } from "./set-scene.js";

// Lamp stubs fade over characters (forge README "Scenes: Lamp stubs", B13 / art loop 2 issue 1). A stub hangs at
// 2.4 m, so at the 50 degree camera it always draws over the figure under it: each frame its screen disc is tested
// against every character's screen box, and the lamp's index ranges in the merged stub mesh ease toward 25% over
// about 0.15 s, back to full when clear. The alpha is one float per vertex, written only when a lamp's value moves.

type T = any;

export const STUB_FADED = 0.25;
// Exponential ease: 95% of the way in 0.15 s.
export const STUB_TAU = 0.05;

export interface Disc {
  x: number;
  y: number;
  r: number;
}
export interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

export function discHitsBox(d: Disc, b: Box): boolean {
  const cx = Math.min(Math.max(d.x, b.l), b.r);
  const cy = Math.min(Math.max(d.y, b.t), b.b);
  return (d.x - cx) ** 2 + (d.y - cy) ** 2 <= d.r * d.r;
}

export function stubTarget(d: Disc, boxes: readonly Box[]): number {
  return boxes.some((b) => discHitsBox(d, b)) ? STUB_FADED : 1;
}

export function stepFade(a: number, target: number, dt: number): number {
  const k = 1 - Math.exp(-Math.max(0, dt) / STUB_TAU);
  const v = a + (target - a) * k;
  return Math.abs(v - target) < 0.004 ? target : v;
}

interface Stub {
  lamp: string;
  node: T;
  radius: number;
  alpha: number;
  // Per stub mesh: the vertices of this lamp's ranges.
  parts: { attr: T; verts: Uint32Array }[];
}

const FADE_VERT_DECL = "#include <common>\nattribute float stubA;\nvarying float vStubA;";
const FADE_VERT = "#include <begin_vertex>\nvStubA = stubA;";
const FADE_FRAG_DECL = "#include <common>\nvarying float vStubA;";
const FADE_FRAG = "#include <dithering_fragment>\ngl_FragColor.a *= vStubA;";

export class LampStubs {
  private stubs: Stub[] = [];
  private v = new THREE.Vector3();
  private boxes: Box[] = [];
  // Read by the stills script and tests.
  last: Record<string, number> = {};

  // `patch`: the set's own material patches (lamp mask, night look), re-applied to the stub's material copy.
  bind(root: T, patch: (m: T) => void): number {
    this.stubs = [];
    const meshes = new Map<string, T>();
    const nodes: T[] = [];
    root.traverse((o: T) => {
      const f = forgeOf(o);
      if (f.role === "lamp.stub") nodes.push(o);
      if (f.role === "lamp.stubs") {
        const mesh = o.isMesh ? o : o.children.find((c: T) => c.isMesh);
        if (mesh) meshes.set(o.name, mesh);
      }
    });
    const ranges = new Map<T, Record<string, [number, number]>>();
    for (const [name, mesh] of meshes) {
      const holder = root.getObjectByName(name);
      ranges.set(mesh, forgeOf(holder).merged?.instances ?? forgeOf(mesh).merged?.instances ?? {});
      const g = mesh.geometry;
      if (!g.index) continue;
      if (!g.attributes.stubA) g.setAttribute("stubA", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      // Its own copy: the lens material is shared with the merged cells, which must not fade.
      const m = mesh.material.clone();
      m.transparent = true;
      patch(m);
      addPatch(m, "stub-fade", (sh) => {
        sh.vertexShader = sh.vertexShader.replace("#include <common>", FADE_VERT_DECL).replace("#include <begin_vertex>", FADE_VERT);
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", FADE_FRAG_DECL).replace("#include <dithering_fragment>", FADE_FRAG);
      });
      mesh.material = m;
      // Drawn after the opaque set, so a faded stub shows what is under it.
      mesh.renderOrder = 2;
    }
    for (const n of nodes) {
      const f = forgeOf(n);
      const lamp = String(f.lamp ?? "");
      const parts: Stub["parts"] = [];
      for (const [mesh, inst] of ranges) {
        const rg = inst[lamp];
        const g = mesh.geometry;
        if (!rg || !g.index || !g.attributes.stubA) continue;
        const set = new Set<number>();
        for (let i = rg[0]; i < rg[0] + rg[1]; i++) set.add(g.index.getX(i));
        parts.push({ attr: g.attributes.stubA, verts: Uint32Array.from(set) });
      }
      if (parts.length) this.stubs.push({ lamp, node: n, radius: Number(f.radius ?? 0.11), alpha: 1, parts });
    }
    return this.stubs.length;
  }

  clear(): void {
    this.stubs = [];
  }

  // `project`: world point to CSS px; `mpp`: floor metres per CSS px; `chars`: character nodes (feet at the origin).
  update(project: (p: T) => { x: number; y: number }, mpp: number, chars: Iterable<T>, dt: number): void {
    if (!this.stubs.length) return;
    const boxes = this.boxes;
    boxes.length = 0;
    const halfW = 0.32 / mpp;
    for (const c of chars) {
      if (!c.visible) continue;
      const feet = project(this.v.setFromMatrixPosition(c.matrixWorld));
      const head = project(this.v.setFromMatrixPosition(c.matrixWorld).setY(c.matrixWorld.elements[13] + 1.8));
      boxes.push({ l: Math.min(feet.x, head.x) - halfW, r: Math.max(feet.x, head.x) + halfW, t: Math.min(feet.y, head.y), b: Math.max(feet.y, head.y) });
    }
    for (const s of this.stubs) {
      const p = project(this.v.setFromMatrixPosition(s.node.matrixWorld));
      const want = stubTarget({ x: p.x, y: p.y, r: s.radius / mpp }, boxes);
      const a = stepFade(s.alpha, want, dt);
      if (a === s.alpha) continue;
      s.alpha = a;
      for (const part of s.parts) {
        const arr = part.attr.array as Float32Array;
        for (const v of part.verts) arr[v] = a;
        part.attr.needsUpdate = true;
      }
    }
    this.last = Object.fromEntries(this.stubs.map((s) => [s.lamp, Math.round(s.alpha * 100) / 100]));
  }
}
