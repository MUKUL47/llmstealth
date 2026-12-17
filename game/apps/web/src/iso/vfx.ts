import * as THREE from "./vendor/three.module.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";

type T = any;

// The forge's stealth VFX (forge/out/vfx, copied to public/forge/vfx by game/tools/forge-sync.mjs). Each is a small
// glb of flat layers with an emissive colour and a base opacity; instances get their own materials so each can fade.
export const STEALTH_VFX = ["ring.sound.pulse", "decal.footprints.guard", "ghost.guard.hidden", "marker.last_seen", "glow.exit", "light.door_crack"] as const;
export type VfxId = (typeof STEALTH_VFX)[number];

export class VfxLib {
  private tpl = new Map<string, T>();

  constructor(private readonly base: string) {}

  // Missing files are skipped: the caller falls back to its own plain shapes.
  async load(ids: readonly string[]): Promise<string[]> {
    const loader = new GLTFLoader();
    const missing: string[] = [];
    await Promise.all(
      ids.map(async (id) => {
        try {
          const res = await fetch(new URL(`vfx/${id}.glb`, this.base));
          if (!res.ok) throw new Error(String(res.status));
          const g = await loader.parseAsync(await res.arrayBuffer(), "");
          g.scene.traverse((o: T) => {
            if (!o.isMesh) return;
            const v = o.material.userData?.forge?.vfx ?? {};
            if (v.blend === "additive") o.material.blending = THREE.AdditiveBlending;
            o.material.depthWrite = false;
            o.material.transparent = true;
            // Overlays read at their authored colour whatever the level's exposure.
            o.material.toneMapped = false;
            o.material.userData.baseOpacity = o.material.opacity;
            o.castShadow = o.receiveShadow = false;
            o.renderOrder = 4;
          });
          this.tpl.set(id, g.scene);
        } catch {
          missing.push(id);
        }
      }),
    );
    return missing;
  }

  has(id: string): boolean {
    return this.tpl.has(id);
  }

  make(id: string): T | undefined {
    const t = this.tpl.get(id);
    if (!t) return undefined;
    const o = t.clone(true);
    const mats: T[] = [];
    o.traverse((n: T) => {
      if (!n.isMesh) return;
      n.material = n.material.clone();
      n.frustumCulled = false;
      mats.push(n.material);
    });
    o.userData.mats = mats;
    return o;
  }
}

// Fades every material of a VFX instance (or a plain mesh built the same way) to `a` of its authored opacity.
export function fade(o: T, a: number): void {
  for (const m of (o.userData.mats as T[] | undefined) ?? []) m.opacity = (m.userData.baseOpacity ?? 1) * a;
}

// A reusable set of instances of one look: begin(), next() per item drawn this frame, end() hides the rest.
export class Pool {
  private items: T[] = [];
  private used = 0;

  constructor(
    private readonly parent: T,
    private readonly make: () => T,
  ) {}

  begin(): void {
    this.used = 0;
  }

  next(): T {
    let o = this.items[this.used];
    if (!o) {
      o = this.make();
      this.items.push(o);
      this.parent.add(o);
    }
    this.used++;
    o.visible = true;
    return o;
  }

  end(): void {
    for (let i = this.used; i < this.items.length; i++) this.items[i].visible = false;
  }

  dispose(): void {
    for (const o of this.items) {
      this.parent.remove(o);
      o.traverse((n: T) => n.isMesh && n.material?.dispose());
    }
    this.items = [];
  }
}

// A flat plain-colour stand-in for a missing VFX: a floor ring, or a soft figure for the ghost.
export function plainVfx(kind: "ring" | "figure" | "disc", color: string, opacity: number): T {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  mat.userData.baseOpacity = opacity;
  let m: T;
  if (kind === "figure") {
    m = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.1, 3, 8), mat);
    m.position.y = 0.75;
  } else {
    m = new THREE.Mesh(kind === "ring" ? new THREE.RingGeometry(0.86, 1, 40) : new THREE.CircleGeometry(1, 24), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.02;
  }
  m.renderOrder = 4;
  m.frustumCulled = false;
  const g = new THREE.Group();
  g.add(m);
  g.userData.mats = [mat];
  return g;
}
