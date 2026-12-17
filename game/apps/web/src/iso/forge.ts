import * as THREE from "./vendor/three.module.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import type { AssetStates } from "./set-scene.js";

interface ForgeMap {
  defaults: { yScale: number; emissive: number; shadowProxyOver: number };
  assets: Record<string, ForgeEntry>;
  // Level id to its forge static set, served from public/forge/.
  sets?: Record<string, string>;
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

interface ManifestAsset extends AssetStates {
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
  // The parsed glTF scene; instances are clones that share its geometry and materials.
  template: T;
  // Stand-in box that casts the shadow of a high-poly model, so lamp cube maps do not redraw 20k triangles six times.
  proxy: T | null;
  yScale: number;
  sockets: Map<string, Socket>;
}

// Layer that only shadow cameras see.
export const SHADOW_LAYER = 1;

export const setFor = (level: string | undefined): string | undefined => (level ? MAP.sets?.[level] : undefined);

const D = MAP.defaults;
const ENTRIES = MAP.assets;
const PROXY_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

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

  asset(id: string | undefined): ManifestAsset | undefined {
    return id ? this.assets?.get(id) : undefined;
  }

  get ready(): boolean {
    return this.assets !== undefined;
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
      .then((buf) => new GLTFLoader().parseAsync(buf, ""))
      .then((gltf) => {
        const glow = e.emissive ?? D.emissive;
        const template = gltf.scene;
        template.traverse((o: T) => {
          const m = o.material;
          if (!o.isMesh || !m || m.userData.glow) return;
          m.userData.glow = true;
          if (m.emissive && (m.emissive.r > 0 || m.emissive.g > 0 || m.emissive.b > 0)) m.emissiveIntensity = glow;
        });
        let proxy: T = null;
        if (asset.triangles > D.shadowProxyOver) {
          const [x0, y0, z0] = asset.bounds.min;
          const [x1, y1, z1] = asset.bounds.max;
          proxy = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
          proxy.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        }
        this.models.set(e.forge, { entry: e, asset, template, proxy, yScale: e.yScale ?? D.yScale, sockets: new Map(asset.sockets.map((s) => [s.name, s])) });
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
    const g = m.template.clone();
    g.traverse((o: T) => {
      if (!o.isMesh) return;
      o.castShadow = !m.proxy;
      o.receiveShadow = true;
      o.userData.shared = true;
    });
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
