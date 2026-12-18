import type { EntityId } from "@llmstealth/core";
import * as THREE from "./vendor/three.module.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";

// A forge static set (`forge/scenes/<id>.set.glb`, see forge/critique/round4-tech-fixes.md TI4-3) read with Three's
// GLTFLoader, plus the runtime rules its extras.forge carries: walls-down cut and focus cut, the moon's shadow box
// fitted to the focus room, and a fixed pool of lit lamps. The rules follow forge/viewer/scene-player.js.

type T = any;

export interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}
export interface SetRoom {
  id: string;
  rects: Rect[];
}
interface Trs {
  translation?: number[];
  rotation?: number[];
  scale?: number[];
}
interface MatOverride {
  baseColor?: number[];
  emissive?: number[];
  metallic?: number;
  roughness?: number;
}
// The manifest fields a bound entity uses; looked up by the node's extras.forge.id.
export interface AssetStates {
  states?: Record<string, Record<string, Trs>>;
  materialStates?: Record<string, Record<string, MatOverride>>;
}

export const forgeOf = (o: T): Record<string, any> => o?.userData?.forge ?? {};
// Placement instances are the map id with '_' for '-' (exit-van -> exit_van); lamps carry only their instance.
export const instanceOf = (name: string) => name.replace(/-/g, "_");

export interface SetNodes {
  entities: Map<string, T>;
  // Lights by the placement instance they belong to (extras.forge.for).
  lights: Map<string, T[]>;
}

export function collectSetNodes(root: T): SetNodes {
  const entities = new Map<string, T>();
  const lights = new Map<string, T[]>();
  root.traverse((o: T) => {
    const f = forgeOf(o);
    if (typeof f.entityId === "string" && !entities.has(f.entityId)) entities.set(f.entityId, o);
    if (o.isLight && typeof f.for === "string") lights.set(f.for, [...(lights.get(f.for) ?? []), o]);
  });
  return { entities, lights };
}

export interface Bound {
  name: string;
  id: EntityId;
  // The placement root (extras.forge.entityId); absent for a lamp bound only through its light.
  node?: T;
  lights: T[];
}

export interface BindReport {
  bound: Map<string, Bound>;
  // Named game entities with no node and no light in the set: they stay as the game draws them.
  unbound: string[];
  // Set entity ids the game has no entity for.
  orphans: string[];
}

export function bindEntities(nodes: SetNodes, names: Iterable<readonly [EntityId, string]>): BindReport {
  const bound = new Map<string, Bound>();
  const unbound: string[] = [];
  for (const [id, name] of names) {
    const node = nodes.entities.get(name);
    const lights = nodes.lights.get(instanceOf(name)) ?? [];
    if (node || lights.length) bound.set(name, { name, id, node, lights });
    else unbound.push(name);
  }
  const orphans = [...nodes.entities.keys()].filter((n) => !bound.has(n));
  return { bound, unbound: unbound.sort(), orphans: orphans.sort() };
}

export async function parseSet(buf: ArrayBuffer): Promise<T> {
  return new GLTFLoader().parseAsync(buf, "");
}

// The nearest node up the tree that says whether it casts (a multi-primitive node's meshes are its children).
const castsShadow = (o: T): boolean => {
  for (let p = o; p; p = p.parent) {
    const f = forgeOf(p);
    if ("castShadow" in f) return f.castShadow;
  }
  return true;
};

interface Pivots {
  nodes: Map<string, T>;
  closed: Record<string, Trs>;
  open: Record<string, Trs>;
}
interface MatSlot {
  mat: T;
  base: { color: T; emissive: T; metalness: number; roughness: number };
}

const lin = (c: number[]) => new THREE.Color().setRGB(c[0]!, c[1]!, c[2]!, THREE.LinearSRGBColorSpace);

// Lamps every set fragment loops over (perf critic loop 1, issue 4b: 8 cost about 1 ms more at native). The 4 nearest
// the player cover the pools on screen at the default zoom; farther pools keep their warm grade from the sim field.
export const SET_LAMP_POOL = 4;
// Re-rank the pool once the player has moved this far (tiles) since the last ranking, not only on a room change.
export const LAMP_RERANK = 1.5;

export class ForgeSet {
  readonly root: T;
  readonly extras: Record<string, any>;
  readonly rooms: SetRoom[];
  readonly lights: T[] = [];
  private readonly cuttable: T[] = [];
  private readonly pool: T[];
  private readonly poolSize: number;
  private readonly baseIntensity = new Map<T, number>();
  private readonly margin: number;
  private focus: string | null = null;
  private cutMode: string;
  private pivots = new Map<string, Pivots | null>();
  private matSlots = new Map<string, Map<string, MatSlot>>();
  // Called with each material copy made after load (material states), so shader patches reach the copy too.
  onMaterial: ((material: T) => void) | undefined;

  constructor(gltf: T) {
    const root = gltf.scene;
    this.root = root;
    this.extras = forgeOf(root);
    this.rooms = this.extras.rooms ?? [];
    this.cutMode = this.extras.cutPolicy?.default ?? "walls-down";
    this.margin = this.extras.shadowFit?.margin ?? 4;
    // Core glTF has no ambient light; the forge sends its hemisphere fill in extras.
    const amb = this.extras.lighting?.ambient;
    if (amb) root.add(new THREE.HemisphereLight(new THREE.Color(amb.sky), new THREE.Color(amb.ground), amb.illuminance));
    root.traverse((o: T) => {
      if (forgeOf(o).cutFor) this.cuttable.push(o);
      if (o.isMesh) {
        const vfx = o.material?.userData?.forge?.vfx;
        if (vfx) {
          if (vfx.blend === "additive") o.material.blending = THREE.AdditiveBlending;
          o.material.depthWrite = vfx.depthWrite ?? !o.material.transparent;
          o.castShadow = o.receiveShadow = false;
        } else {
          o.castShadow = castsShadow(o);
          o.receiveShadow = true;
        }
      }
      if (o.isPointLight || o.isSpotLight || o.isDirectionalLight) this.lights.push(o);
    });
    for (const o of this.lights) {
      this.baseIntensity.set(o, o.intensity);
      o.castShadow = Boolean(forgeOf(o).shadow);
      if (!o.castShadow) continue;
      o.shadow.bias = -0.002;
      o.shadow.normalBias = 0.03;
      o.shadow.mapSize.set(o.isDirectionalLight ? 2048 : 512, o.isDirectionalLight ? 2048 : 512);
    }
    this.poolSize = Math.min(this.extras.lightPool?.size ?? SET_LAMP_POOL, SET_LAMP_POOL);
    this.pool = this.lights.filter((o) => !o.castShadow && !o.isDirectionalLight);
    root.updateMatrixWorld(true);
    this.setFocus(this.extras.focus ?? null, undefined);
  }

  get shadowLights(): T[] {
    return this.lights.filter((o) => o.castShadow);
  }

  roomAt(x: number, z: number): string | undefined {
    return this.rooms.find((r) => r.rects.some((q) => x >= q.x && x < q.x + q.w && z >= q.z && z < q.z + q.d))?.id;
  }

  get focusRoom(): string | null {
    return this.focus;
  }

  // Re-runs the cut, the shadow fit and the lamp ranking only when the focus room changes.
  setFocus(id: string | null, at: { x: number; z: number } | undefined): boolean {
    if (id === this.focus && at) return false;
    this.focus = id;
    const down = this.cutMode === "walls-down";
    for (const o of this.cuttable) {
      const f = forgeOf(o);
      o.visible = !((id && f.cutFor.includes(id)) || (down && f.cutBand === "low"));
    }
    this.fitPlayArea(at);
    return true;
  }

  setCutMode(mode: "walls-down" | "walls-up"): void {
    this.cutMode = mode;
    const f = this.focus;
    this.focus = "\0";
    this.setFocus(f, undefined);
  }

  private fitPlayArea(at: { x: number; z: number } | undefined): void {
    const r = this.rooms.find((q) => q.id === this.focus);
    const win = this.extras.window;
    const rects: Rect[] = r ? r.rects : win ? [{ x: win.x, z: win.z, w: win.w, d: win.d }] : [];
    if (!rects.length) return;
    const m = r ? this.margin : 0;
    const x0 = Math.min(...rects.map((q) => q.x)) - m;
    const x1 = Math.max(...rects.map((q) => q.x + q.w)) + m;
    const z0 = Math.min(...rects.map((q) => q.z)) - m;
    const z1 = Math.max(...rects.map((q) => q.z + q.d)) + m;
    const mid = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const w = new THREE.Vector3();
    for (const o of this.lights) {
      if (!o.isDirectionalLight || !o.castShadow) continue;
      const dir = new THREE.Vector3().subVectors(o.target.getWorldPosition(w.clone()), o.getWorldPosition(w.clone())).normalize();
      o.position.copy(mid).addScaledVector(dir, -40);
      if (o.parent) o.parent.worldToLocal(o.position);
      o.updateMatrixWorld(true);
      const pos = o.getWorldPosition(new THREE.Vector3());
      // The shadow camera looks down `dir` with +Y up: its right and up axes bound the area's corners, floor to wall top.
      const zAx = dir.clone().negate();
      const xAx = new THREE.Vector3(0, 1, 0).cross(zAx).normalize();
      const yAx = zAx.clone().cross(xAx);
      let l = Infinity;
      let rr = -Infinity;
      let b = Infinity;
      let t = -Infinity;
      for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const) {
        for (const y of [0, 3]) {
          const p = new THREE.Vector3(x, y, z).sub(pos);
          l = Math.min(l, p.dot(xAx));
          rr = Math.max(rr, p.dot(xAx));
          b = Math.min(b, p.dot(yAx));
          t = Math.max(t, p.dot(yAx));
        }
      }
      Object.assign(o.shadow.camera, { left: l, right: rr, top: t, bottom: b, near: 1, far: 80 });
      o.shadow.camera.updateProjectionMatrix();
    }
    this.rankLamps(at ?? mid);
  }

  private rankedAt: { x: number; z: number } | undefined;
  // A fixed number of visible lamps, so Three never recompiles a shader when the focus moves.
  rankLamps(c: { x: number; z: number }, force = true): void {
    if (!force && this.rankedAt && Math.hypot(c.x - this.rankedAt.x, c.z - this.rankedAt.z) < LAMP_RERANK) return;
    this.rankedAt = { x: c.x, z: c.z };
    const w = new THREE.Vector3();
    const ranked = this.pool.map((o) => [o, o.getWorldPosition(w).setY(0).distanceTo(new THREE.Vector3(c.x, 0, c.z))] as const).sort((p, q) => p[1] - q[1]);
    ranked.forEach(([o], k) => (o.visible = k < this.poolSize));
  }

  // Fits a set lamp to its sim light (critic 3D round 1 B6): the forge authored range reached about twice the sim
  // radius, so floor the sim scores DARK was visibly lit. Three's punctual window reaches zero at `distance`, the sim's
  // falloff at `radius` tiles on the floor, so the range is the slant distance to that floor ring. Intensity is scaled
  // so the floor right under the lamp keeps the forge's brightness.
  fitLight(light: T, radiusTiles: number): void {
    if (!light.isPointLight && !light.isSpotLight) return;
    if (!(radiusTiles > 0) || !(light.distance > 0)) return;
    const h = Math.max(0.1, light.getWorldPosition(new THREE.Vector3()).y);
    const range = Math.hypot(radiusTiles, h);
    const win = (d: number, r: number) => Math.max(0, 1 - (d / r) ** 4) ** 2;
    const k = win(h, light.distance) / Math.max(1e-3, win(h, range));
    light.distance = range;
    const base = (this.baseIntensity.get(light) ?? light.intensity) * k;
    this.baseIntensity.set(light, base);
    if (light.intensity > 0) light.intensity = base;
  }

  // A lamp the sim switched off keeps its pool slot at zero, so the lit count never changes.
  setLightOn(light: T, on: boolean): void {
    light.intensity = on ? (this.baseIntensity.get(light) ?? light.intensity) : 0;
  }

  // Lit lamps in the pool; the shadow-casting moon is counted apart.
  litCount(): number {
    return this.pool.filter((o) => o.visible && o.intensity > 0).length;
  }

  private pivotsOf(b: Bound, asset: AssetStates | undefined): Pivots | null {
    let p = this.pivots.get(b.name);
    if (p !== undefined) return p;
    const st = asset?.states;
    p = null;
    if (b.node && st?.closed && st.open) {
      const nodes = new Map<string, T>();
      b.node.traverse((o: T) => {
        const name = forgeOf(o).pivot;
        if (typeof name === "string" && (st.closed![name] || st.open![name])) nodes.set(name, o);
      });
      if (nodes.size) p = { nodes, closed: st.closed, open: st.open };
    }
    this.pivots.set(b.name, p);
    return p;
  }

  // u 0 is the asset's closed pose, 1 its open pose (manifest states), blended per pivot.
  setOpen(b: Bound, asset: AssetStates | undefined, u: number): void {
    const p = this.pivotsOf(b, asset);
    if (!p) return;
    const qa = new THREE.Quaternion();
    const qb = new THREE.Quaternion();
    for (const [name, o] of p.nodes) {
      const a = p.closed[name] ?? {};
      const z = p.open[name] ?? a;
      const ta = a.translation ?? [0, 0, 0];
      const tb = z.translation ?? ta;
      o.position.set(ta[0]! + (tb[0]! - ta[0]!) * u, ta[1]! + (tb[1]! - ta[1]!) * u, ta[2]! + (tb[2]! - ta[2]!) * u);
      qa.fromArray(a.rotation ?? [0, 0, 0, 1]);
      qb.fromArray(z.rotation ?? a.rotation ?? [0, 0, 0, 1]);
      o.quaternion.copy(qa).slerp(qb, u);
      const sa = a.scale ?? [1, 1, 1];
      const sb = z.scale ?? [1, 1, 1];
      o.scale.set(sa[0]! + (sb[0]! - sa[0]!) * u, sa[1]! + (sb[1]! - sa[1]!) * u, sa[2]! + (sb[2]! - sa[2]!) * u);
    }
  }

  // Material states (locked, unlocked, open) override named slot materials; the set's own materials are the base.
  setMaterialState(b: Bound, asset: AssetStates | undefined, key: string | undefined): void {
    const ms = asset?.materialStates;
    if (!ms || !b.node) return;
    let slots = this.matSlots.get(b.name);
    if (!slots) {
      const names = new Set(Object.values(ms).flatMap((o) => Object.keys(o)));
      slots = new Map();
      b.node.traverse((o: T) => {
        if (!o.isMesh || !names.has(o.material?.name)) return;
        // Set materials are shared by every instance; this entity gets its own copy.
        let s = slots!.get(o.material.name);
        if (!s) {
          const mat = o.material.clone();
          this.onMaterial?.(mat);
          s = { mat, base: { color: mat.color.clone(), emissive: mat.emissive.clone(), metalness: mat.metalness, roughness: mat.roughness } };
          slots!.set(o.material.name, s);
        }
        o.material = s.mat;
      });
      this.matSlots.set(b.name, slots);
    }
    const over = key ? ms[key] : undefined;
    for (const [name, s] of slots) {
      const v = over?.[name];
      s.mat.color.copy(v?.baseColor ? lin(v.baseColor) : s.base.color);
      s.mat.emissive.copy(v?.emissive ? lin(v.emissive) : s.base.emissive);
      s.mat.metalness = v?.metallic ?? s.base.metalness;
      s.mat.roughness = v?.roughness ?? s.base.roughness;
    }
  }

  // Lamp stand-ins (the floor light pool vfx) under a lamp's placement node, hidden while the sim has it off.
  standIns(instance: string): T[] {
    const n = this.root.getObjectByName(instance);
    const out: T[] = [];
    n?.traverse((o: T) => {
      if (o.isMesh && o.material?.userData?.forge?.vfx) out.push(o);
    });
    return out;
  }

  dispose(): void {
    this.root.traverse((o: T) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat()) m?.dispose();
      o.shadow?.map?.dispose();
    });
  }
}
