import * as THREE from "./vendor/three.module.js";

interface ForgeMap {
  defaults: { yScale: number; emissive: number; shadowProxyOver: number };
  assets: Record<string, ForgeEntry>;
}
// Glob rather than a JSON import: the app's tsconfig only lists TypeScript sources.
const MAP = Object.values(import.meta.glob("./forge-map.json", { eager: true, import: "default" }))[0] as ForgeMap;

type T = any;

export interface ForgeEntry {
  forge: string;
  rotY?: number;
  yScale?: number;
  emissive?: number;
  door?: { hinge: string; swingDeg: number };
  faceAwayFrom?: string[];
}

interface Socket {
  name: string;
  translation: [number, number, number];
  rotation: [number, number, number, number];
}

interface ManifestAsset {
  id: string;
  file: string;
  footprint: { w: number; d: number; h: number };
  bounds: { min: [number, number, number]; max: [number, number, number] };
  triangles: number;
  sockets: Socket[];
}

export interface ForgeModel {
  entry: ForgeEntry;
  asset: ManifestAsset;
  parts: { geo: T; mat: T }[];
  // Stand-in box that casts the shadow of a high-poly model, so lamp cube maps do not redraw 20k triangles six times.
  proxy: T | null;
  yScale: number;
  sockets: Map<string, Socket>;
}

// Layer that only shadow cameras see.
export const SHADOW_LAYER = 1;

const D = MAP.defaults;
const ENTRIES = MAP.assets;
const PROXY_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

// Core glTF only, as the forge writes it: one node with one mesh, a primitive per palette slot, socket child nodes.
function parseGlb(buf: ArrayBuffer): { prims: { pos: Float32Array; nrm: Float32Array; idx: Uint16Array | Uint32Array; mat: T }[] } {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("not a .glb");
  const jsonLen = dv.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const bin = 20 + jsonLen + 8;
  const C: Record<number, T> = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array };
  const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const acc = (i: number) => {
    const a = gltf.accessors[i];
    const v = gltf.bufferViews[a.bufferView];
    const K = C[a.componentType];
    const n = a.count * WIDTH[a.type]!;
    const start = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new K(buf.slice(start, start + n * K.BYTES_PER_ELEMENT));
  };
  const root = gltf.nodes[gltf.scenes[0].nodes[0]];
  const prims = gltf.meshes[root.mesh].primitives.map((p: T) => {
    const m = gltf.materials[p.material];
    const pbr = m.pbrMetallicRoughness ?? {};
    const bc = pbr.baseColorFactor ?? [1, 1, 1, 1];
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(bc[0], bc[1], bc[2], THREE.LinearSRGBColorSpace),
      metalness: pbr.metallicFactor ?? 0,
      roughness: pbr.roughnessFactor ?? 1,
    });
    if (bc[3] < 1) Object.assign(mat, { transparent: true, opacity: bc[3], depthWrite: false });
    if (m.emissiveFactor?.some((v: number) => v > 0)) mat.emissive = new THREE.Color().setRGB(m.emissiveFactor[0], m.emissiveFactor[1], m.emissiveFactor[2], THREE.LinearSRGBColorSpace);
    mat.name = m.name;
    return { pos: acc(p.attributes.POSITION), nrm: acc(p.attributes.NORMAL), idx: acc(p.indices), mat };
  });
  return { prims };
}

// Models load on first use; until one arrives the renderer draws the box and rebuilds when `version` moves.
export class ForgeLib {
  version = 0;
  private assets: Map<string, ManifestAsset> | undefined;
  private models = new Map<string, ForgeModel | null>();
  private pending = new Set<string>();

  constructor(private readonly base: string) {
    fetch(new URL("manifest.json", base))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`forge manifest ${r.status}`))))
      .then((m: { assets: ManifestAsset[] }) => {
        this.assets = new Map(m.assets.map((a) => [a.id, a]));
        this.version++;
      })
      .catch((e) => {
        this.assets = new Map();
        console.info("[iso] forge models off:", String(e));
      });
  }

  entry(sprite: string | undefined): ForgeEntry | undefined {
    if (!sprite || !this.assets) return undefined;
    const e = ENTRIES[sprite];
    return e && this.assets.has(e.forge) ? e : undefined;
  }

  get(sprite: string | undefined): ForgeModel | undefined {
    const e = this.entry(sprite);
    if (!e) return undefined;
    const m = this.models.get(e.forge);
    if (m !== undefined) return m ?? undefined;
    if (!this.pending.has(e.forge)) this.load(e);
    return undefined;
  }

  private load(e: ForgeEntry): void {
    const asset = this.assets!.get(e.forge)!;
    this.pending.add(e.forge);
    fetch(new URL(asset.file, this.base))
      .then((r) => (r.ok ? r : Promise.reject(new Error(`${asset.file} ${r.status}`))))
      // Hosts that refuse .glb (the hub) serve each model as base64 inside JSON.
      .then(async (r) =>
        asset.file.endsWith(".json")
          ? Uint8Array.from(atob(((await r.json()) as { glbBase64: string }).glbBase64), (c) => c.charCodeAt(0)).buffer
          : r.arrayBuffer(),
      )
      .then((buf) => {
        const glow = e.emissive ?? D.emissive;
        const parts = parseGlb(buf).prims.map((p) => {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute("position", new THREE.BufferAttribute(p.pos, 3));
          // The forge's normals carry its flat/smooth crease choice; never recompute them.
          geo.setAttribute("normal", new THREE.BufferAttribute(p.nrm, 3));
          geo.setIndex(new THREE.BufferAttribute(p.idx, 1));
          geo.computeBoundingSphere();
          if (p.mat.emissive && (p.mat.emissive.r > 0 || p.mat.emissive.g > 0 || p.mat.emissive.b > 0)) p.mat.emissiveIntensity = glow;
          return { geo, mat: p.mat };
        });
        let proxy: T = null;
        if (asset.triangles > D.shadowProxyOver) {
          const [x0, y0, z0] = asset.bounds.min;
          const [x1, y1, z1] = asset.bounds.max;
          proxy = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
          proxy.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        }
        this.models.set(e.forge, { entry: e, asset, parts, proxy, yScale: e.yScale ?? D.yScale, sockets: new Map(asset.sockets.map((s) => [s.name, s])) });
      })
      .catch((err) => {
        this.models.set(e.forge, null);
        console.info("[iso] forge model failed, keeping the box:", String(err));
      })
      .finally(() => {
        this.pending.delete(e.forge);
        this.version++;
      });
  }

  // Unscaled model in its own frame (+Z front, origin at the floor centre); materials are shared between instances.
  build(m: ForgeModel): T {
    const g = new THREE.Group();
    for (const p of m.parts) {
      const mesh = new THREE.Mesh(p.geo, p.mat);
      mesh.castShadow = !m.proxy;
      mesh.receiveShadow = true;
      mesh.userData.shared = true;
      g.add(mesh);
    }
    if (m.proxy) {
      const s = new THREE.Mesh(m.proxy, PROXY_MAT);
      s.layers.set(SHADOW_LAYER);
      s.castShadow = true;
      s.userData.shared = true;
      g.add(s);
    }
    return g;
  }
}
