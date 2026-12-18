// The move marker's ring and dotted path as floor meshes in the 3D scene (loop 1, B11): the SVG layer drew them over
// everything, so a destination behind a shelf showed through it. Depth-tested, so tall props hide them.
import * as THREE from "./vendor/three.module.js";
import type { MarkerFloor } from "./move-marker.js";
import type { Pt } from "./click-path.js";

type T = any;

const MAX_DOTS = 256;
const DOT_SPACING = 0.3;
const Y = 0.025;

export class MarkerFloorMeshes implements MarkerFloor {
  readonly group = new THREE.Group();
  private readonly ringMat = new THREE.MeshBasicMaterial({ color: 0xd6f0e8, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private readonly fillMat = new THREE.MeshBasicMaterial({ color: 0xd6f0e8, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  private readonly dotMat = new THREE.MeshBasicMaterial({ color: 0xd6f0e8, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private readonly ring: T;
  private readonly fill: T;
  private readonly dots: T;
  private readonly m = new THREE.Matrix4();

  constructor() {
    this.group.name = "move-marker";
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), this.ringMat);
    this.fill = new THREE.Mesh(new THREE.CircleGeometry(0.86, 40), this.fillMat);
    for (const o of [this.ring, this.fill]) (o.rotation.x = -Math.PI / 2), (o.renderOrder = 4);
    const dot = new THREE.CircleGeometry(0.045, 10);
    dot.rotateX(-Math.PI / 2);
    this.dots = new THREE.InstancedMesh(dot, this.dotMat, MAX_DOTS);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 4;
    this.dots.count = 0;
    this.group.add(this.fill, this.ring, this.dots);
    this.hide();
  }

  materials(): T[] {
    return [this.ringMat, this.fillMat, this.dotMat];
  }

  show(at: Pt, r: number, color: string, path: readonly Pt[]): void {
    this.ringMat.color.set(color);
    for (const o of [this.ring, this.fill]) {
      o.visible = true;
      o.position.set(at.x, Y, at.y);
      o.scale.setScalar(r);
    }
    let n = 0;
    let carry = 0;
    for (let i = 1; i < path.length && n < MAX_DOTS; i++) {
      const a = path[i - 1]!;
      const b = path[i]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      let t = carry;
      for (; t < len && n < MAX_DOTS; t += DOT_SPACING) {
        const u = t / len;
        this.dots.setMatrixAt(n++, this.m.makeTranslation(a.x + (b.x - a.x) * u, Y, a.y + (b.y - a.y) * u));
      }
      carry = t - len;
    }
    this.dots.count = n;
    this.dots.visible = n > 0;
    this.dots.instanceMatrix.needsUpdate = true;
  }

  hide(): void {
    this.ring.visible = this.fill.visible = this.dots.visible = false;
  }
}
