import type { EntityId } from "@llmstealth/core";
import * as THREE from "./vendor/three.module.js";
import { ForgeLib, SHADOW_LAYER, setFor, type ForgeModel } from "./forge.js";
import { ForgeSet, bindEntities, collectSetNodes, forgeOf, instanceOf, parseSet, type BindReport, type Bound } from "./set-scene.js";
import { Post, type Quality } from "./post.js";
import { FollowCamera } from "./follow-camera.js";
import { pickFloor, type FloorPick, type IsoCam } from "./pick.js";
import {
  buildFloorGeometry,
  conePolygon,
  drawHud,
  interactClass,
  sightSegments,
  type ArtPack,
  type Camera,
  type EntityView,
  type FloorGeometry,
  type Frame,
  type LightField,
  type Viewport,
  type WorldView,
} from "@llmstealth/render-canvas2d";

// Fixed isometric-style camera: 35 degrees down, 45 degrees around. Tile x is world x, tile y is world z, up is y.
const ELEV = (35 * Math.PI) / 180;
// Keep in step with view.ts, which rotates input without loading Three.js.
const YAW = (45 * Math.PI) / 180;
const CAM_DIST = 60;
// Ground direction pointing away from the camera (screen up), in tile x, y.
const FWD = { x: -Math.sin(YAW), y: -Math.cos(YAW) };

const TALL = 1.35;
const CUT = 0.28;
const WALL_T = 0.14;
// A little wider than the 2D zoom: the tilt hides some floor behind walls, so more context helps.
const ZOOM = 0.85;
const LAMP_POOL = 8;
const TORCH_POOL = 4;
// Shadow-casting slots at the head of each pool: a point-light shadow redraws the scene six times.
const LAMP_SHADOWS = 1;
const TORCH_SHADOWS = 2;
const PLAYER_ID = -1;
const FIXTURE_MAX = 96;
const QUALITY_KEY = "llmstealth.iso.quality";

// Floor pattern per room kind; anything unlisted reads as bare concrete.
const FLOOR_KIND: Record<string, number> = { office: 1, lobby: 1, corridor: 2, server: 3, vault: 3, storage: 3, stacks: 3, yard: 4, restroom: 5, lounge: 5 };

const FLOOR_GLSL = /* glsl */ `
varying vec2 vWp;
varying float vKind;
float fh21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fh21(i), fh21(i + vec2(1.0, 0.0)), f.x), mix(fh21(i + vec2(0.0, 1.0)), fh21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fgrid(vec2 p, float cell, float w) {
  vec2 g = abs(fract(p / cell - 0.5) - 0.5) * cell;
  vec2 fw = fwidth(p);
  vec2 l = 1.0 - smoothstep(vec2(w) - fw, vec2(w) + fw, g);
  return max(l.x, l.y);
}
float floorPattern(vec2 p, float k) {
  float n = fnoise(p * 3.0) * 0.5 + fnoise(p * 11.0) * 0.5;
  if (k < 0.5) return 0.9 + 0.14 * n;
  if (k < 1.5) {
    vec2 c = floor(p * 2.0);
    return (0.94 + 0.07 * mod(c.x + c.y, 2.0) + 0.06 * (fnoise(p * 40.0) - 0.5)) * (1.0 - 0.28 * fgrid(p, 0.5, 0.01));
  }
  if (k < 2.5) return (0.95 + 0.08 * n) * (1.0 - 0.4 * fgrid(p, 1.0, 0.014));
  if (k < 3.5) return (1.0 + 0.05 * n) * (1.0 - 0.45 * fgrid(p, 0.6, 0.016)) * (1.0 + 0.15 * fgrid(p + 0.03, 0.6, 0.008));
  if (k < 4.5) return 0.8 + 0.35 * fnoise(p * 6.0) * fnoise(p * 23.0);
  return (0.97 + 0.05 * n) * (1.0 - 0.32 * fgrid(p, 0.25, 0.007));
}
`;

type T = any;

const smooth = (a: number, b: number, v: number) => {
  const u = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

interface WallPiece {
  x: number;
  y: number;
  len: number;
  ang: number;
}

interface StaticScene {
  map: object;
  floor: number;
  group: T;
  walls: WallPiece[];
  wallMesh: T;
  capMesh: T;
  capFull: T;
  capCut: T;
  areas: { rect: [number, number, number, number]; kind: string }[];
  massTiles: { x: number; y: number }[];
  massMesh: T;
  fieldTex: T;
  fieldData: Uint8Array;
  fieldW: number;
  fieldH: number;
  floorMat: T;
  lastField?: LightField;
}

// What the renderer needs from the running game that the frame does not carry.
export interface IsoSim {
  level(): string | undefined;
  nameOf(id: EntityId): string | undefined;
}

// Called once per drawn frame, after entities and lights are placed and before the scene renders.
export type IsoUpdater = (u: { dt: number; time: number; frame: Frame; renderer: IsoRenderer }) => void;

interface SetState {
  file: string;
  fs: ForgeSet;
  // Bound to this map object; a new map (restart, rewind, another level) binds again.
  map?: object;
  report?: BindReport;
  byId: Map<EntityId, Bound>;
  // Non-character entities that existed when the set bound: the set already draws them.
  statics: Set<EntityId>;
  base: Map<string, { x: number; y: number; rot: number; pos: T; quat: T }>;
  open: Map<string, number>;
  matKey: Map<string, string | undefined>;
  standIns: Map<string, T[]>;
  rings: Map<string, T>;
  seen: Set<string>;
}

// Two shadow casters in all with a set: the moon and the nearest guard's torch.
const SET_TORCHES = 2;
const SET_TORCH_SHADOWS = 1;
const UP = new THREE.Vector3(0, 1, 0);
const STATS_ON = import.meta.env.DEV || new URLSearchParams(location.search).has("isostats");

interface Dyn {
  obj: T;
  kind: string;
  seen: boolean;
  open?: number;
  faded?: boolean;
  mats: T[];
  // Built from this forge model; undefined is the box look, rebuilt once a model for the sprite arrives.
  model?: ForgeModel;
  forgeVersion: number;
}

export class IsoRenderer {
  readonly id = "iso3d";
  private el: HTMLElement | null = null;
  private wrap: HTMLDivElement | null = null;
  private gl: T = null;
  private hud: HTMLCanvasElement | null = null;
  private hudCtx: CanvasRenderingContext2D | null = null;
  private art: ArtPack | null = null;
  private scene: T = new THREE.Scene();
  private cam: T = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  private key: T;
  private hemi: T;
  private sim: IsoSim | undefined;
  private set: SetState | null = null;
  private setLoading: string | undefined;
  private updaters = new Set<IsoUpdater>();
  private statsEl: HTMLDivElement | null = null;
  private renderMs = 0;
  private st: StaticScene | null = null;
  private dyn = new Map<string, Dyn>();
  private cones: T = new THREE.Group();
  private fx: T = new THREE.Group();
  private lamps: T[] = [];
  private torches: T[] = [];
  private fixtures: T = null;
  private post: Post | null = null;
  private quality: Quality = "high";
  // URL or saved choice: no automatic drop.
  private qualityPinned = false;
  private perf = { since: 0, frames: 0, slow: 0, last: 0, fps: 0 };
  // ?isocam=x,y holds the view on a map point, for screenshots of a spot away from the player.
  private pin = (() => {
    const v = new URLSearchParams(location.search).get("isocam")?.split(",").map(Number);
    return v?.length === 2 && v.every(Number.isFinite) ? { x: v[0]!, y: v[1]! } : undefined;
  })();
  private forge = new ForgeLib(new URL("forge/", document.baseURI).href);
  private lastPlayer = { x: NaN, y: NaN };
  private lastTime = 0;
  private follow: { x: number; y: number } | undefined;
  // Walk-mode follow (lag, look-ahead, wheel zoom); the camera of the last frame, for picking.
  readonly followCam = new FollowCamera();
  private camAt: IsoCam | undefined;
  // False once the stealth view (stealth-view.ts) draws cones, ghosts and pulses instead.
  private ownOverlays = true;
  private drawn = false;
  private vp: Viewport = { w: 0, h: 0, dpr: 1 };
  private colorCache = new Map<string, string>();
  on = false;

  mount(el: HTMLElement, art: ArtPack): void {
    this.el = el;
    this.art = art;
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:absolute;inset:0;z-index:1;display:none";
    // Antialiasing comes from the multisampled scene target, not the canvas.
    const gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    // Tone mapping and the sRGB encode happen in the post composite.
    gl.toneMapping = THREE.NoToneMapping;
    gl.domElement.style.cssText = "position:absolute;inset:0;display:block;width:100%;height:100%";
    const hud = document.createElement("canvas");
    hud.style.cssText = "position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none";
    wrap.append(gl.domElement, hud);
    if (STATS_ON) {
      const st = document.createElement("div");
      st.style.cssText = "position:absolute;right:6px;bottom:6px;font:11px/1.35 ui-monospace,monospace;color:#cfe3c9;background:rgba(8,10,14,.72);padding:3px 6px;border-radius:3px;pointer-events:none;white-space:pre;z-index:2";
      wrap.append(st);
      this.statsEl = st;
    }
    el.appendChild(wrap);
    this.wrap = wrap;
    this.gl = gl;
    this.hud = hud;
    this.hudCtx = hud.getContext("2d");
    this.setArt(art);

    const C = art.tokens.colors;
    this.scene.background = new THREE.Color(C.bg ?? "#0b0e14");
    this.hemi = new THREE.HemisphereLight(0xa9bbdc, 0x262c3a, 2.0);
    this.scene.add(this.hemi);
    const key = new THREE.DirectionalLight(0xd6def0, 1.2);
    key.castShadow = true;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 });
    this.scene.add(key, key.target);
    this.key = key;
    for (let i = 0; i < LAMP_POOL; i++) {
      // A fixed pool: changing the light count recompiles every shader.
      const p = new THREE.PointLight(0xffffff, 0, 6, 1.4);
      p.shadow.bias = -0.002;
      p.shadow.normalBias = 0.03;
      p.shadow.camera.near = 0.1;
      this.lamps.push(p);
      this.scene.add(p);
    }
    for (let i = 0; i < TORCH_POOL; i++) {
      const s = new THREE.SpotLight(new THREE.Color(C.torch ?? "#fff3d6"), 0, 9, 0.5, 0.5, 1);
      s.shadow.bias = -0.0015;
      s.shadow.normalBias = 0.03;
      s.shadow.camera.near = 0.1;
      this.torches.push(s);
      this.scene.add(s, s.target);
    }
    for (const l of [key, ...this.lamps, ...this.torches]) l.shadow.camera.layers.enable(SHADOW_LAYER);
    // Ceiling fittings over each lit lamp: bright enough to bloom.
    this.fixtures = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.04, 0.34), new THREE.MeshBasicMaterial({ color: 0xffffff }), FIXTURE_MAX);
    this.fixtures.count = 0;
    this.fixtures.frustumCulled = false;
    this.scene.add(this.cones, this.fx, this.fixtures);

    const q = new URLSearchParams(location.search).get("isoq");
    const saved = (() => {
      try {
        return localStorage.getItem(QUALITY_KEY);
      } catch {
        return null;
      }
    })();
    const pick = q ?? saved;
    this.qualityPinned = pick === "high" || pick === "low";
    this.setQuality(pick === "low" ? "low" : "high");
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.post?.dispose();
    this.post = this.gl ? new Post(this.gl, q) : null;
    this.post?.setFog(this.color("bg", "#0b0e14"));
    const high = q === "high";
    this.key.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024);
    this.key.shadow.map?.dispose();
    this.key.shadow.map = null;
    this.lamps.forEach((p, i) => {
      p.castShadow = high && i < LAMP_SHADOWS;
      p.shadow.mapSize.set(512, 512);
    });
    this.torches.forEach((s, i) => {
      s.castShadow = high && i < (this.set?.report ? SET_TORCH_SHADOWS : TORCH_SHADOWS);
      s.shadow.mapSize.set(512, 512);
    });
    this.vp = { w: 0, h: 0, dpr: 0 };
    this.perf = { since: 0, frames: 0, slow: 0, last: 0, fps: 0 };
  }

  // Shift+F3: high, low, and back; the choice is kept for the next visit.
  cycleQuality(): Quality {
    const next: Quality = this.quality === "high" ? "low" : "high";
    this.qualityPinned = true;
    try {
      localStorage.setItem(QUALITY_KEY, next);
    } catch {
      /* private mode: the choice lasts this visit only */
    }
    this.setQuality(next);
    return next;
  }

  // One automatic drop to low when high cannot hold close to 60 fps for four seconds running.
  private trackPerf(): void {
    const now = performance.now();
    const p = this.perf;
    if (!p.since) p.since = now;
    const dt = p.last ? now - p.last : 0;
    p.last = now;
    p.frames++;
    if (now - p.since >= 1000) {
      p.fps = (p.frames * 1000) / (now - p.since);
      p.since = now;
      p.frames = 0;
      this.publishStats(p.fps);
      // The set path renders direct and has no quality tiers to drop to.
      if (!this.set?.report && !this.qualityPinned && this.quality === "high" && dt < 250) {
        p.slow = p.fps < 55 ? p.slow + 1 : 0;
        if (p.slow >= 4) {
          console.info("[iso] holding under 55 fps, dropping to low quality (Shift+F3 to change)");
          this.setQuality("low");
        }
      }
    }
  }

  setArt(art: ArtPack): void {
    this.art = art;
    this.colorCache.clear();
  }

  setActive(on: boolean): void {
    this.on = on;
    if (this.wrap) this.wrap.style.display = on ? "block" : "none";
  }

  viewport(): Viewport {
    return { w: this.el?.clientWidth ?? 0, h: this.el?.clientHeight ?? 0, dpr: window.devicePixelRatio || 1 };
  }

  // CSS px of a tile point, lifted `h` tiles so cards sit over heads rather than at the feet.
  project(p: { x: number; y: number }, h = 0.9): { x: number; y: number } {
    if (!this.drawn) return { x: NaN, y: NaN };
    const v = new THREE.Vector3(p.x, h, p.y).project(this.cam);
    return { x: ((v.x + 1) / 2) * this.vp.w, y: ((1 - v.y) / 2) * this.vp.h };
  }

  // The floor point (and its tile) under a CSS px position: the pick ray of the last frame's camera.
  unproject(sx: number, sy: number): FloorPick | undefined {
    if (!this.drawn || !this.vp.w || !this.camAt) return undefined;
    return pickFloor(this.camAt, sx, sy, this.vp.w, this.vp.h);
  }

  private color(key: string | undefined, fallback = "#ff00ff"): string {
    if (!key) return fallback;
    return this.art?.tokens.colors[key] ?? fallback;
  }

  // The icon's first filled prim is its body colour, so a prop keeps the 2D pack's material.
  private iconColor(sprite: string | undefined): string {
    if (!sprite) return this.color("mat.metal", "#556");
    let c = this.colorCache.get(sprite);
    if (c) return c;
    const icon = this.art?.icons.get(sprite);
    const prims = (icon?.prims ?? []) as { fill?: string }[];
    const fill = prims.find((p) => typeof p.fill === "string" && this.art!.tokens.colors[p.fill])?.fill;
    // Lifted a little: the 2D pack's fills are tuned for a flat top view and read near black once lit from the side.
    c = "#" + new THREE.Color(this.color(fill ?? "mat.metal", "#5a6374")).multiplyScalar(1.5).getHexString();
    this.colorCache.set(sprite, c);
    return c;
  }

  private buildStatic(view: WorldView): StaticScene | null {
    const art = this.art!;
    const floor = view.map.floors.find((f) => f.id === (view.floor ?? view.map.floors[0]?.id));
    if (!floor) return null;
    const geo: FloorGeometry = buildFloorGeometry(view.map, floor, art.tokens);
    const C = art.tokens.colors;
    const group = new THREE.Group();
    const { w: W, h: H } = view.map.size;

    const base = new THREE.Mesh(new THREE.PlaneGeometry(W + 40, H + 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.bg ?? "#0b0e14") }));
    base.rotation.x = -Math.PI / 2;
    base.position.set(W / 2, -0.02, H / 2);
    group.add(base);

    // Every floor area in one mesh; the sim's light field rides on it as an emissive map so lit and dark read as they
    // do in 2D and to the guards.
    const pos: number[] = [];
    const col: number[] = [];
    const uv: number[] = [];
    const kinds: number[] = [];
    const idx: number[] = [];
    for (const a of geo.areas) {
      const [x, y, w, h] = a.rect;
      const c = new THREE.Color(a.tint).multiplyScalar(1.7);
      const n = pos.length / 3;
      const k = FLOOR_KIND[a.kind] ?? 0;
      for (const [px, py] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as const) {
        pos.push(px, 0, py);
        col.push(c.r, c.g, c.b);
        uv.push(px / W, 1 - py / H);
        kinds.push(k);
      }
      idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    fg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    fg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    fg.setAttribute("kindId", new THREE.Float32BufferAttribute(kinds, 1));
    fg.setIndex(idx);
    fg.computeVertexNormals();
    const field = view.detect?.lightField;
    const sub = field?.sub ?? 1;
    const fw = field ? field.w * sub : 1;
    const fh = field ? field.h * sub : 1;
    const fieldData = new Uint8Array(fw * fh * 4).fill(255);
    const fieldTex = new THREE.DataTexture(fieldData, fw, fh, THREE.RGBAFormat);
    fieldTex.magFilter = THREE.LinearFilter;
    fieldTex.minFilter = THREE.LinearFilter;
    fieldTex.needsUpdate = true;
    const floorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, emissive: new THREE.Color("#b9b3a2"), emissiveMap: fieldTex, emissiveIntensity: field ? 0.55 : 0 });
    floorMat.onBeforeCompile = (sh: T) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float kindId;\nvarying vec2 vWp;\nvarying float vKind;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = position.xz;\nvKind = kindId;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + FLOOR_GLSL)
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat fpat = floorPattern(vWp, vKind);\ndiffuseColor.rgb *= fpat;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= fpat;");
    };
    const fm = new THREE.Mesh(fg, floorMat);
    fm.receiveShadow = true;
    group.add(fm);

    // Walls in pieces of at most a tile, so each piece can be cut on its own as the player moves.
    const walls: WallPiece[] = [];
    const glassMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(C.glass ?? "#7f97ad"), transparent: true, opacity: 0.3, roughness: 0.1, metalness: 0.2, depthWrite: false });
    const pushRun = (x1: number, y1: number, x2: number, y2: number) => {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const n = Math.max(1, Math.ceil(len - 1e-6));
      const ang = Math.atan2(y2 - y1, x2 - x1);
      for (let i = 0; i < n; i++) {
        const a = i / n;
        const b = (i + 1) / n;
        walls.push({ x: x1 + (x2 - x1) * ((a + b) / 2), y: y1 + (y2 - y1) * ((a + b) / 2), len: len / n + 0.02, ang });
      }
    };
    for (const e of geo.edgeBands) {
      const [x, y, w, h] = e.rect;
      if (e.blocks === "move") {
        const g = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, h), glassMat);
        g.position.set(x + w / 2, 0.5, y + h / 2);
        group.add(g);
        continue;
      }
      if (e.axis === "h") pushRun(x, y + h / 2, x + w, y + h / 2);
      else pushRun(x + w / 2, y, x + w / 2, y + h);
    }
    // Block rims are the wall band around solid mass in 2D; here they are its walls.
    for (const [x, y, w, h] of geo.rims) {
      if (w >= h) pushRun(x, y + h / 2, x + w, y + h / 2);
      else pushRun(x + w / 2, y, x + w / 2, y + h);
    }
    for (const ch of geo.walls) {
      for (let i = 0; i + 3 < ch.pts.length; i += 2) {
        if (ch.blocks === "move") continue;
        pushRun(ch.pts[i]!, ch.pts[i + 1]!, ch.pts[i + 2]!, ch.pts[i + 3]!);
      }
    }
    const wallMat = new THREE.MeshStandardMaterial({ color: new THREE.Color("#46526a"), roughness: 0.85 });
    // Darker toward the floor, so wall faces read as height and not flat paint.
    wallMat.onBeforeCompile = (sh: T) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying float vLy;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLy = position.y + 0.5;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vLy;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(0.62, 1.1, smoothstep(0.0, 1.0, vLy));");
    };
    const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wallMat, Math.max(1, walls.length));
    const capMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), capMat, Math.max(1, walls.length));
    // Skirting both sides of every wall piece; it never changes height, so it is placed once.
    const skirt = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color("#1a1f2a"), roughness: 0.7 }), Math.max(1, walls.length));
    wallMesh.count = capMesh.count = skirt.count = walls.length;
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    skirt.receiveShadow = true;
    {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      walls.forEach((w, i) => {
        q.setFromAxisAngle(up, -w.ang);
        m.compose(new THREE.Vector3(w.x, 0.04, w.y), q, new THREE.Vector3(w.len, 0.08, WALL_T + 0.035));
        skirt.setMatrixAt(i, m);
        capMesh.setColorAt(i, new THREE.Color(1, 1, 1));
      });
    }
    group.add(wallMesh, capMesh, skirt);

    const massTiles: { x: number; y: number }[] = [];
    for (const [x, y, w, h] of geo.blocks) for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) massTiles.push({ x: tx + 0.5, y: ty + 0.5 });
    const massMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color(C["wall.fill"] ?? "#202733"), roughness: 0.95 }), Math.max(1, massTiles.length));
    massMesh.count = massTiles.length;
    massMesh.castShadow = true;
    group.add(massMesh);

    // Cut walls show a warm section colour on top, full-height walls the 2D band colour.
    const capFull = new THREE.Color(C["wall.band"] ?? "#a9b1be");
    const capCut = new THREE.Color("#8a6a58");
    return { map: view.map, floor: floor.id, group, walls, wallMesh, capMesh, capFull, capCut, areas: geo.areas.map((a) => ({ rect: a.rect as [number, number, number, number], kind: a.kind })), massTiles, massMesh, fieldTex, fieldData, fieldW: fw, fieldH: fh, floorMat };
  }

  // Walls on the camera side of the player, and right around him, drop to a stub so rooms stay readable.
  private wallHeight(x: number, y: number, p: { x: number; y: number }): number {
    const dx = x - p.x;
    const dy = y - p.y;
    const along = dx * FWD.x + dy * FWD.y;
    const t = smooth(0.6, 2.2, along) * smooth(1.2, 2.4, Math.hypot(dx, dy));
    return CUT + (TALL - CUT) * t;
  }

  // Props only need cutting right in front of the player; a far rack row keeps its height.
  private propHeight(x: number, y: number, p: { x: number; y: number }): number {
    const dx = x - p.x;
    const dy = y - p.y;
    const along = dx * FWD.x + dy * FWD.y;
    return CUT + (TALL - CUT) * Math.max(smooth(-0.2, 1.2, along), smooth(2.5, 4, Math.hypot(dx, dy)));
  }

  private cutWalls(st: StaticScene, p: { x: number; y: number }): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const tmp = new THREE.Color();
    st.walls.forEach((w, i) => {
      const h = this.wallHeight(w.x, w.y, p);
      q.setFromAxisAngle(up, -w.ang);
      m.compose(new THREE.Vector3(w.x, h / 2, w.y), q, new THREE.Vector3(w.len, h, WALL_T));
      st.wallMesh.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(w.x, h + 0.012, w.y), q, new THREE.Vector3(w.len + 0.005, 0.024, WALL_T + 0.01));
      st.capMesh.setMatrixAt(i, m);
      st.capMesh.setColorAt(i, tmp.copy(st.capCut).lerp(st.capFull, (h - CUT) / (TALL - CUT)));
    });
    st.wallMesh.instanceMatrix.needsUpdate = true;
    st.capMesh.instanceMatrix.needsUpdate = true;
    st.capMesh.instanceColor.needsUpdate = true;
    st.massTiles.forEach((t, i) => {
      // Two heights only: a smooth ramp shows every mass tile as a step.
      const h = (this.wallHeight(t.x, t.y, p) > (TALL + CUT) / 2 ? TALL : CUT) - 0.01;
      m.compose(new THREE.Vector3(t.x, h / 2, t.y), q.identity(), new THREE.Vector3(1, h, 1));
      st.massMesh.setMatrixAt(i, m);
    });
    st.massMesh.instanceMatrix.needsUpdate = true;
  }

  private updateField(st: StaticScene, f: LightField | undefined): void {
    if (!f || f === st.lastField) return;
    st.lastField = f;
    const n = f.sub ?? 1;
    const W = f.w * n;
    const H = f.h * n;
    if (W !== st.fieldW || H !== st.fieldH) return;
    // DataTexture row 0 is v = 0, the far (tile y = H) edge of the floor's uv.
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = Math.round(Math.min(1, Math.max(0, f.values[(H - 1 - y) * W + x] ?? 0)) * 255);
        const o = (y * W + x) * 4;
        st.fieldData[o] = st.fieldData[o + 1] = st.fieldData[o + 2] = v;
      }
    }
    st.fieldTex.needsUpdate = true;
  }

  draw(frame: Frame): void {
    const { gl, art } = this;
    if (!gl || !art || !this.on) return;
    const vp = this.viewport();
    if (vp.w === 0 || vp.h === 0) return;
    if (vp.w !== this.vp.w || vp.h !== this.vp.h || vp.dpr !== this.vp.dpr) {
      // Low caps the backing store at 1x: on a HiDPI laptop that alone is most of the saving.
      gl.setPixelRatio(Math.min(vp.dpr, this.quality === "high" ? 2 : 1));
      gl.setSize(vp.w, vp.h, false);
      const db = gl.getDrawingBufferSize(new THREE.Vector2());
      this.post?.setSize(db.x, db.y);
      if (this.hud) {
        this.hud.width = Math.round(vp.w * vp.dpr);
        this.hud.height = Math.round(vp.h * vp.dpr);
      }
    }
    this.vp = vp;
    const view = frame.view;
    const floorId = view.floor ?? view.map.floors[0]?.id;
    if (!this.st || this.st.map !== view.map || this.st.floor !== floorId) {
      if (this.st) this.scene.remove(this.st.group);
      this.st = this.buildStatic(view);
      if (this.st) this.scene.add(this.st.group);
      this.lastPlayer = { x: NaN, y: NaN };
    }
    const st = this.st;
    if (!st) return;
    this.ensureSet(view);
    const S = this.set?.report ? this.set : null;
    const dt = Math.min(0.1, Math.max(0, frame.time - this.lastTime));
    this.lastTime = frame.time;

    const player = view.entities.find((e) => e.id === PLAYER_ID);
    const focus = this.pin ?? player ?? { x: frame.camera.x, y: frame.camera.y };
    if (S) {
      const room = S.fs.roomAt(focus.x, focus.y) ?? S.fs.focusRoom;
      S.fs.setFocus(room, { x: focus.x, z: focus.y });
    } else if (Math.hypot(focus.x - this.lastPlayer.x, focus.y - this.lastPlayer.y) > 0.04 || Number.isNaN(this.lastPlayer.x)) {
      this.cutWalls(st, focus);
      this.lastPlayer = { x: focus.x, y: focus.y };
    }
    this.updateField(st, view.detect?.lightField);

    // The 2D rig clamps to the map's flat edges, which mean nothing at this angle, so the view follows the player
    // itself; photo mode keeps the rig's free camera.
    let zoom = 1;
    if (this.pin) this.follow = this.pin;
    else if (frame.photo || !player) this.follow = { x: frame.camera.x, y: frame.camera.y };
    else {
      const f = this.followCam.update(player, dt, frame.reducedMotion);
      this.follow = { x: f.x, y: f.y };
      zoom = f.zoom;
    }
    this.placeCamera({ ...frame.camera, ...this.follow, zoom: frame.camera.zoom * zoom }, vp);
    this.updateEntities(view, frame, dt, focus);
    this.updateLights(view, focus);
    if (this.ownOverlays) this.updateCones(view);
    this.updateFx(view);
    for (const u of this.updaters) u({ dt, time: frame.time, frame, renderer: this });

    const fp = new THREE.Vector3(focus.x, 0.5, focus.y).applyMatrix4(this.cam.matrixWorldInverse);
    const t0 = performance.now();
    // The set carries its own baked AO and grade, as the forge viewer shows it: no post chain over it.
    if (this.post && !S) this.post.render(this.scene, this.cam, -fp.z);
    else gl.render(this.scene, this.cam);
    this.renderMs = performance.now() - t0;
    this.drawn = true;
    this.trackPerf();
    this.drawHud(frame, vp);
  }

  private placeCamera(c: Camera, vp: Viewport): void {
    // Same tiles across the screen as the 2D zoom; the tilt then shows a little more depth.
    const halfW = vp.w / 2 / c.zoom / ZOOM;
    const halfH = vp.h / 2 / c.zoom / ZOOM;
    Object.assign(this.cam, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
    this.camAt = { x: c.x, y: c.y, halfW, halfH };
    this.cam.updateProjectionMatrix();
    const tx = c.x;
    const tz = c.y;
    this.cam.position.set(tx + CAM_DIST * Math.cos(ELEV) * Math.sin(YAW), CAM_DIST * Math.sin(ELEV), tz + CAM_DIST * Math.cos(ELEV) * Math.cos(YAW));
    this.cam.lookAt(tx, 0, tz);
    this.cam.updateMatrixWorld();
    this.key.position.set(tx - 10, 22, tz + 14);
    this.key.target.position.set(tx, 0, tz);
  }

  private std(color: string, o: Record<string, unknown> = {}): T {
    return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.8, metalness: 0.05, ...o });
  }

  private roomKindAt(x: number, y: number): string | undefined {
    return this.st?.areas.find((a) => x >= a.rect[0] && x < a.rect[0] + a.rect[2] && y >= a.rect[1] && y < a.rect[1] + a.rect[3])?.kind;
  }

  private stripMat(): T {
    const c = this.color("interactive.use");
    return new THREE.MeshStandardMaterial({ color: new THREE.Color(c), emissive: new THREE.Color(c), emissiveIntensity: 1.2 });
  }

  // A door model swings about its hinge socket and stretches along the edge; the front faces away from the listed room
  // kinds (a vault's dial belongs on the anteroom side).
  private makeForgeDoor(e: Readonly<EntityView>, model: ForgeModel): Dyn {
    const ed = e.edge!;
    const fp = model.asset.footprint;
    const sx = ed.len / fp.w;
    const hinge = model.sockets.get(model.entry.door?.hinge ?? "hinge");
    const hx = (hinge?.translation[0] ?? -fp.w / 2) * sx;
    const hz = hinge?.translation[2] ?? 0;
    const inner = this.forge.build(model);
    inner.scale.set(sx, model.yScale, 1);
    inner.position.set(-hx, 0, -hz);
    const pivot = new THREE.Group();
    pivot.position.set(hx, 0, hz);
    pivot.add(inner);
    const g = new THREE.Group();
    g.add(pivot);
    const h = model.asset.bounds.max[1] * model.yScale;
    const stripMat = this.stripMat();
    const strip = new THREE.Mesh(new THREE.BoxGeometry(ed.len, 0.03, 0.12), stripMat);
    strip.position.y = h + 0.02;
    g.add(strip);
    const mx = ed.axis === "h" ? ed.x + ed.len / 2 : ed.x;
    const my = ed.axis === "h" ? ed.y : ed.y + ed.len / 2;
    g.position.set(mx, 0, my);
    // Model +Z faces map +y on a horizontal edge and map -x on a vertical one.
    const front = ed.axis === "h" ? { x: 0, y: 1 } : { x: -1, y: 0 };
    const away = model.entry.faceAwayFrom ?? [];
    const flip = away.includes(this.roomKindAt(mx + front.x * 0.5, my + front.y * 0.5) ?? "");
    g.rotation.y = (ed.axis === "h" ? 0 : -Math.PI / 2) + (flip ? Math.PI : 0);
    g.userData = { pivot, stripMat, h, swing: ((model.entry.door?.swingDeg ?? -90) * Math.PI) / 180, model: true };
    this.scene.add(g);
    return { obj: g, kind: "door", seen: true, mats: [stripMat], open: e.active === false ? 1 : 0, model, forgeVersion: this.forge.version };
  }

  private makeForgeProp(e: Readonly<EntityView>, model: ForgeModel): Dyn {
    const g = new THREE.Group();
    const inner = this.forge.build(model);
    inner.scale.y = model.yScale;
    g.add(inner);
    // Objective marker: a pulsing ring on the floor, since the model's own materials are shared.
    const fp = model.asset.footprint;
    const r = Math.max(fp.w, fp.d) / 2 + 0.12;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.86, r, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    ring.visible = false;
    g.add(ring);
    g.userData = { h: model.asset.bounds.max[1] * model.yScale, inner, ring, ringMat, rotY: ((model.entry.rotY ?? 0) * Math.PI) / 180 };
    this.scene.add(g);
    return { obj: g, kind: "prop", seen: true, mats: [ringMat], model, forgeVersion: this.forge.version };
  }

  private makeObj(e: Readonly<EntityView>, kind: string): Dyn {
    const art = this.art!;
    const entry = e.sprite ? art.entries.get(e.sprite) : undefined;
    const tags = entry?.tags ?? [];
    const model = kind === "door" || kind === "prop" ? this.forge.get(e.sprite) : undefined;
    if (model && kind === "door" && e.edge) return this.makeForgeDoor(e, model);
    if (model && kind === "prop") return this.makeForgeProp(e, model);
    const g = new THREE.Group();
    const mats: T[] = [];
    const add = (geo: T, mat: T, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      mats.push(mat);
      g.add(m);
      return m;
    };
    if (kind === "char") {
      const role = ["player", "guard", "captain", "civilian", "vip", "operator", "drone"].find((r) => tags.includes(r) || e.sprite?.startsWith(r)) ?? "guard";
      const c = this.color(`role.${role}`, "#d9677a");
      const body = new THREE.Group();
      const mat = this.std(c, { roughness: 0.5, emissive: new THREE.Color(c), emissiveIntensity: 0.18 });
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.45, 4, 12), mat);
      torso.position.y = 0.43;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), mat);
      head.position.y = 0.9;
      // A visor on the facing side, so the heading reads without the 2D icon.
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.16), new THREE.MeshBasicMaterial({ color: new THREE.Color("#10141c") }));
      visor.position.set(0.11, 0.92, 0);
      for (const m of [torso, head]) (m.castShadow = true), (m.receiveShadow = true);
      body.add(torso, head, visor);
      g.add(body);
      mats.push(mat, visor.material);
      g.userData = { body, role };
    } else if (kind === "door") {
      const ed = e.edge!;
      const len = ed.len - 0.08;
      const pivot = new THREE.Group();
      const leafMat = this.std(this.color("door.fill", "#3a3226"));
      const stripMat = this.stripMat();
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(len, 1, 0.08), leafMat);
      leaf.position.set(len / 2, 0.5, 0);
      leaf.castShadow = true;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.03, 0.1), stripMat);
      strip.position.set(len / 2, 1, 0);
      pivot.add(leaf, strip);
      g.add(pivot);
      // Jambs either side of the opening, cut with the wall like the leaf.
      const frame = new THREE.Group();
      const frameMat = this.std("#5f6b80", { roughness: 0.55, metalness: 0.2 });
      for (const fx of [-0.04, len + 0.04]) {
        const j = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1, WALL_T + 0.07), frameMat);
        j.position.set(fx, 0.5, 0);
        j.castShadow = true;
        frame.add(j);
      }
      g.add(frame);
      mats.push(leafMat, stripMat, frameMat);
      g.userData = { pivot, leaf, strip, stripMat, frame, shutter: tags.includes("shutter") || tags.includes("gate") };
      if (ed.axis === "h") g.position.set(ed.x + 0.04, 0, ed.y);
      else (g.position.set(ed.x, 0, ed.y + 0.04), (g.rotation.y = -Math.PI / 2));
    } else if (kind === "partition") {
      const ed = e.edge!;
      const glass = tags.includes("mesh");
      const mat = glass ? this.std(this.color("glass"), { transparent: true, opacity: 0.35, depthWrite: false }) : this.std(this.iconColor(e.sprite));
      const h = glass ? 1.0 : 0.85;
      const m = add(new THREE.BoxGeometry(ed.len, h, 0.1), mat, ed.len / 2, h / 2, 0);
      m.castShadow = !glass;
      if (ed.axis === "h") g.position.set(ed.x, 0, ed.y);
      else (g.position.set(ed.x, 0, ed.y), (g.rotation.y = -Math.PI / 2));
    } else {
      const flat = tags.includes("flat") || entry?.category === "item" || entry?.category === "structure";
      const box = entry?.body?.box ?? entry?.size ?? [0.5, 0.5];
      const h = flat ? 0.04 : tags.includes("blocks-sight") ? (e.sprite === "vehicle.van" ? 1.4 : 1.1) : tags.includes("low") || tags.includes("cover") ? 0.45 : entry?.category === "device" ? 0.55 : 0.6;
      const c = this.iconColor(e.sprite);
      const mat = this.std(c, entry?.category === "item" ? { emissive: new THREE.Color(c), emissiveIntensity: 0.35 } : {});
      add(new THREE.BoxGeometry(box[0], h, box[1]), mat, 0, h / 2, 0);
      if (tags.includes("screen") || e.sprite === "terminal.basic" || e.sprite === "console.override") {
        const sc = this.color("interactive.tech");
        add(new THREE.BoxGeometry(0.5, 0.28, 0.06), new THREE.MeshStandardMaterial({ color: new THREE.Color("#1a2030"), emissive: new THREE.Color(sc), emissiveIntensity: 1.8 }), 0, h + 0.14, 0);
      }
      g.userData = { h };
    }
    this.scene.add(g);
    return { obj: g, kind, seen: true, mats, open: e.active === false ? 1 : 0, forgeVersion: this.forge.version };
  }

  private updateEntities(view: WorldView, frame: Frame, dt: number, focus: { x: number; y: number }): void {
    const art = this.art!;
    for (const d of this.dyn.values()) d.seen = false;
    const current = new Set(view.mission?.current ?? []);
    const pulse = 0.5 + 0.5 * Math.sin(frame.time * 4);
    const S = this.set?.report ? this.set : null;
    S?.seen.clear();
    for (const e of view.entities) {
      if (e.floor !== this.st!.floor) continue;
      const entry = e.sprite ? art.entries.get(e.sprite) : undefined;
      if (S) {
        const b = S.byId.get(e.id);
        if (b) {
          this.driveBound(S, b, e, frame, dt, current, pulse);
          continue;
        }
      }
      if (entry?.tags.includes("editor-only")) continue;
      const kind = e.edge ? (entry?.category === "structure" ? "door" : "partition") : entry?.category === "character" ? "char" : "prop";
      if (S && kind !== "char" && S.statics.has(e.id)) continue;
      const k = `${kind}:${e.id}:${e.sprite ?? ""}`;
      let d = this.dyn.get(k);
      if (d && !d.model && d.forgeVersion !== this.forge.version) {
        if (kind !== "char" && this.forge.get(e.sprite)) {
          this.drop(d);
          d = undefined;
        } else d.forgeVersion = this.forge.version;
      }
      if (!d) this.dyn.set(k, (d = this.makeObj(e, kind)));
      d.seen = true;
      const o = d.obj;
      const alpha = e.alpha ?? 1;
      if (alpha < 0.999 && d.model && !o.userData.ownMats) {
        // Model materials are shared; a fading instance gets its own copies first.
        o.userData.ownMats = true;
        o.traverse((n: T) => {
          if (!n.isMesh || n.layers.mask !== 1 || n === o.userData.ring) return;
          n.material = n.material.clone();
          d!.mats.push(n.material);
        });
      }
      if (alpha < 0.999 || d.faded) {
        for (const m of d.mats) (m.transparent = alpha < 0.999 || m.depthWrite === false), (m.opacity = alpha < 0.999 ? alpha : m.depthWrite === false ? m.opacity : 1);
        d.faded = alpha < 0.999;
      }
      if (kind === "char") {
        const body = o.userData.body;
        o.position.set(e.x, 0, e.y);
        o.rotation.y = (-e.rot * Math.PI) / 180;
        const down = e.state === "ko" || e.state === "dead";
        const crouch = e.state === "crouch" || e.state === "hiddenCrouch";
        body.rotation.z = down ? -Math.PI / 2 : 0;
        body.position.y = down ? 0.2 : 0;
        body.scale.y = crouch ? 0.62 : 1;
        if (e.id === PLAYER_ID) {
          const hidden = e.state === "hidden" || e.state === "hiddenCrouch";
          const c = this.color(hidden ? "role.player.hidden" : crouch ? "role.player.crouch" : "role.player");
          d.mats[0].color.set(c);
          d.mats[0].emissive.set(c);
          d.mats[0].emissiveIntensity = hidden ? 0.05 : 0.4;
        } else d.mats[0].emissiveIntensity = down ? 0.02 : 0.18;
      } else if (kind === "door") {
        const u = o.userData;
        const want = e.active === false ? 1 : 0;
        d.open = frame.reducedMotion ? want : d.open! + (want - d.open!) * Math.min(1, dt * 10);
        // Doors match the wall cut at their middle, so a stub wall never has a full-height door in it.
        const ed = e.edge!;
        const mx = ed.axis === "h" ? ed.x + ed.len / 2 : ed.x;
        const my = ed.axis === "h" ? ed.y : ed.y + ed.len / 2;
        const h = Math.max(0.2, this.wallHeight(mx, my, focus) - 0.04);
        if (u.model) {
          u.pivot.rotation.y = d.open! * u.swing;
          o.scale.y = Math.min(1, h / u.h);
        } else if (u.shutter) {
          u.pivot.rotation.y = 0;
          u.pivot.scale.y = h * (1 - 0.95 * d.open!);
        } else {
          u.pivot.rotation.y = (d.open! * Math.PI) / 2;
          u.pivot.scale.y = h;
        }
        u.frame?.scale.set(1, h + 0.02, 1);
        const strip = e.locked ? "interactive.locked" : current.has(e.id) ? "interactive.objective" : "interactive.use";
        u.stripMat.color.set(this.color(strip));
        u.stripMat.emissive.set(this.color(strip));
      } else if (kind === "prop") {
        o.position.set(e.x, 0, e.y);
        o.rotation.y = (o.userData.rotY ?? 0) - (e.rot * Math.PI) / 180;
        // Tall props on the camera side are cut like walls, or a van hides the player behind it.
        const ph = o.userData.h as number;
        o.scale.y = ph > 0.6 ? Math.min(1, this.propHeight(e.x, e.y, focus) / ph) : 1;
        const mat = d.mats[0];
        if (d.model) {
          const on = current.has(e.id);
          o.userData.ring.visible = on;
          if (on) {
            mat.color.set(this.color(interactClass(art, entry, e.id, view.mission)?.color ?? "interactive.objective", "#fbf8f0")).multiplyScalar(2.2);
            mat.opacity = 0.45 + 0.45 * pulse;
          }
        } else if (current.has(e.id)) {
          mat.emissive.set(this.color(interactClass(art, entry, e.id, view.mission)?.color ?? "interactive.objective", "#fbf8f0"));
          mat.emissiveIntensity = 0.25 + 0.35 * pulse;
        } else if (entry?.category !== "item") mat.emissiveIntensity = 0;
      }
    }
    for (const [k, d] of this.dyn) {
      if (d.seen) continue;
      this.drop(d);
      this.dyn.delete(k);
    }
    // A bound entity the view no longer lists (a pickup taken) leaves the set too.
    if (S) {
      for (const b of S.byId.values()) {
        if (S.seen.has(b.name)) continue;
        if (b.node) b.node.visible = false;
        const r = S.rings.get(b.name);
        if (r) r.visible = false;
      }
    }
  }

  private drop(d: Dyn): void {
    this.scene.remove(d.obj);
    d.obj.traverse((n: T) => {
      if (!n.userData.shared) n.geometry?.dispose();
    });
    for (const m of d.mats) m.dispose();
  }

  private updateLights(view: WorldView, c: { x: number; y: number }): void {
    const art = this.art!;
    const floor = this.st!.floor;
    const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y);
    const setOn = !!this.set?.report;
    const lamps = setOn ? [] : view.entities.filter((e) => e.light?.on && e.floor === floor && e.id !== PLAYER_ID && e.light.intensity > 0).sort(near);
    // Nearest first, so the shadow-casting slots go to the lamps around the player.
    this.lamps.forEach((p, i) => {
      const e = lamps[i];
      p.shadow.autoUpdate = !!e;
      if (!e) return void (p.intensity = 0);
      p.position.set(e.x, 1.45, e.y);
      p.color.set(this.color(e.light!.color, "#ffe9c4"));
      p.intensity = 4 * e.light!.intensity;
      p.distance = Math.max(2, e.light!.radius * 1.4);
    });
    const fx = this.fixtures;
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    let n = 0;
    for (const e of view.entities) {
      if (setOn || n >= FIXTURE_MAX || e.floor !== floor || !e.light || !e.sprite) continue;
      // Only lamps the 2D view never draws as a prop of their own (ceiling lights).
      if (!art.entries.get(e.sprite)?.tags.includes("editor-only")) continue;
      m.makeTranslation(e.x, TALL + 0.12, e.y);
      fx.setMatrixAt(n, m);
      if (e.light.on && e.light.intensity > 0) col.set(this.color(e.light.color, "#ffe9c4")).multiplyScalar(4);
      else col.set("#2a2f3a");
      fx.setColorAt(n, col);
      n++;
    }
    fx.count = n;
    fx.instanceMatrix.needsUpdate = true;
    if (fx.instanceColor) fx.instanceColor.needsUpdate = true;
    // Torches only on guards the player can see: the view already dropped the rest.
    const guards = view.entities.filter((e) => e.sprite && art.entries.get(e.sprite)?.tags.includes("guard") && e.state !== "ko" && e.state !== "dead" && e.floor === floor).sort(near);
    this.torches.forEach((s, i) => {
      const g = setOn && i >= SET_TORCHES ? undefined : guards[i];
      s.shadow.autoUpdate = !!g;
      if (!g) return void (s.intensity = 0);
      const a = (g.rot * Math.PI) / 180;
      s.position.set(g.x + Math.cos(a) * 0.25, 0.85, g.y + Math.sin(a) * 0.25);
      s.target.position.set(g.x + Math.cos(a) * 5, 0, g.y + Math.sin(a) * 5);
      s.target.updateMatrixWorld();
      s.intensity = 9;
    });
  }

  private updateCones(view: WorldView): void {
    for (const ch of [...this.cones.children]) {
      this.cones.remove(ch);
      ch.geometry.dispose();
      ch.material.dispose();
    }
    const obs = (view.detect?.observers ?? []).filter((o) => o.floor === this.st!.floor && o.active && !o.down);
    if (!obs.length) return;
    const floor = view.map.floors.find((f) => f.id === this.st!.floor)!;
    const segs = sightSegments(view.map, floor, view.entities, this.art!);
    for (const o of obs) {
      const poly = conePolygon(o, segs, view.detect?.lightField);
      if (poly.length < 6) continue;
      const pos: number[] = [];
      const colr: number[] = [];
      const n = poly.length / 2;
      for (let i = 0; i < n; i++) {
        pos.push(poly[i * 2]!, 0.03, poly[i * 2 + 1]!);
        // Brightest at the eye, fading to the edge of reach.
        const k = i === 0 ? 1 : 0.25;
        colr.push(k, k, k);
      }
      const idx: number[] = [];
      for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(colr, 3));
      geo.setIndex(idx);
      const key = o.inSight || o.meter > 0.5 ? "cone.alert" : `cone.${o.kind}`;
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.color(key, this.color("cone.guard"))), vertexColors: true, transparent: true, opacity: 0.55 + 0.3 * o.meter, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      this.cones.add(new THREE.Mesh(geo, mat));
    }
  }

  private updateFx(view: WorldView): void {
    for (const ch of [...this.fx.children]) {
      this.fx.remove(ch);
      ch.geometry.dispose();
      ch.material.dispose();
    }
    const floor = this.st!.floor;
    // Last-seen ghosts: a faint figure where the player last saw a guard.
    for (const gh of this.ownOverlays ? (view.ghosts ?? []) : []) {
      if (gh.floor !== floor) continue;
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.45, 3, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.color("role.guard")), transparent: true, opacity: 0.25 * gh.fade, depthWrite: false }));
      m.position.set(gh.x, 0.43, gh.y);
      this.fx.add(m);
    }
    for (const h of this.ownOverlays ? (view.heard ?? []) : []) {
      if (h.floor !== floor) continue;
      const u = Math.min(1, h.age / 1.6);
      const r = 0.3 + u * (h.run ? 1.6 : 1.0);
      const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.85, r, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.color("role.guard")), transparent: true, opacity: 0.6 * (1 - u), depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(h.x, 0.04, h.y);
      this.fx.add(m);
    }
    for (const t of view.throws ?? []) {
      if (t.floor !== floor) continue;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.color("interactive.lure")) }));
      m.position.set(t.x0 + (t.x1 - t.x0) * t.u, 0.1 + Math.sin(t.u * Math.PI) * 1.2, t.y0 + (t.y1 - t.y0) * t.u);
      this.fx.add(m);
    }
  }

  private drawHud(frame: Frame, vp: Viewport): void {
    const ctx = this.hudCtx;
    if (!ctx || !this.hud) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.hud.width, this.hud.height);
    const detect = frame.view.detect;
    if (frame.photo || !detect?.hud) return;
    ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
    // The light meter is the 2D renderer's own screen-space drawer, so both views show the same HUD.
    drawHud({ ctx, art: this.art!, frame, vp, px: 1 }, detect);
  }

  // ---------- forge static set ----------

  setSim(sim: IsoSim): void {
    this.sim = sim;
  }

  private ensureSet(view: WorldView): void {
    const file = setFor(this.sim?.level());
    if (this.set && this.set.file !== file) this.dropSet();
    if (file && !this.set && this.setLoading !== file) {
      this.setLoading = file;
      fetch(new URL(`forge/${file}`, document.baseURI))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${file} ${r.status}`))))
        .then(parseSet)
        .then((gltf) => {
          if (this.setLoading !== file) return;
          const fs = new ForgeSet(gltf);
          this.set = { file, fs, byId: new Map(), statics: new Set(), base: new Map(), open: new Map(), matKey: new Map(), standIns: new Map(), rings: new Map(), seen: new Set() };
          this.scene.add(fs.root);
        })
        .catch((e) => console.info("[iso] forge set off, keeping the map-built level:", String(e)))
        .finally(() => {
          if (this.setLoading === file) this.setLoading = undefined;
        });
    }
    const S = this.set;
    // Door states come from the manifest, so binding waits for it.
    if (S && S.map !== view.map && this.forge.ready) this.bindSet(S, view);
  }

  private bindSet(S: SetState, view: WorldView): void {
    const art = this.art!;
    const names: [EntityId, string][] = [];
    S.statics.clear();
    for (const e of view.entities) {
      const n = this.sim?.nameOf(e.id);
      if (n) names.push([e.id, n]);
      const cat = e.sprite ? art.entries.get(e.sprite)?.category : undefined;
      if (cat !== "character") S.statics.add(e.id);
    }
    const report = bindEntities(collectSetNodes(S.fs.root), names);
    S.report = report;
    S.map = view.map;
    S.byId = new Map([...report.bound.values()].map((b) => [b.id, b]));
    S.open.clear();
    S.matKey.clear();
    for (const b of report.bound.values()) {
      if (!b.lights.length) continue;
      S.standIns.set(b.name, S.fs.standIns(instanceOf(b.name)));
    }
    this.applyMode(true);
    const chars = view.entities.filter((e) => e.sprite && art.entries.get(e.sprite)?.category === "character").length;
    console.info(`[iso] set ${S.file}: ${report.bound.size} game entities bound, ${report.unbound.length} named unbound (${chars} characters drawn by the game), ${report.orphans.length} set ids with no game entity`);
    (window as unknown as { __isoSet?: object }).__isoSet = { file: S.file, bound: [...report.bound.keys()], unbound: report.unbound, orphans: report.orphans };
  }

  private dropSet(): void {
    const S = this.set;
    this.setLoading = undefined;
    if (!S) return;
    this.scene.remove(S.fs.root);
    for (const r of S.rings.values()) (this.scene.remove(r), r.geometry.dispose(), r.material.dispose());
    S.fs.dispose();
    this.set = null;
    this.applyMode(false);
  }

  // The map-built level and the old lamp rig step aside while a set draws; the set brings its own lights and grade.
  private applyMode(setOn: boolean): void {
    const gl = this.gl;
    if (this.st) this.st.group.visible = !setOn;
    this.key.visible = this.hemi.visible = this.fixtures.visible = !setOn;
    for (const p of this.lamps) p.visible = !setOn;
    this.torches.forEach((s, i) => {
      s.visible = !setOn || i < SET_TORCHES;
      s.castShadow = this.quality === "high" && i < (setOn ? SET_TORCH_SHADOWS : TORCH_SHADOWS);
    });
    const lighting = this.set?.fs.extras.lighting ?? {};
    if (gl) {
      gl.toneMapping = setOn ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
      gl.toneMappingExposure = setOn ? (lighting.exposure ?? 1) : 1;
    }
    this.scene.background = new THREE.Color(setOn ? (lighting.background ?? "#0b0e14") : this.color("bg", "#0b0e14"));
  }

  private driveBound(S: SetState, b: Bound, e: Readonly<EntityView>, frame: Frame, dt: number, current: Set<EntityId>, pulse: number): void {
    S.seen.add(b.name);
    for (const l of b.lights) S.fs.setLightOn(l, !!e.light?.on && e.light.intensity > 0);
    const lit = !b.lights.length || b.lights.some((l) => l.intensity > 0);
    for (const m of S.standIns.get(b.name) ?? []) m.visible = lit;
    const node = b.node;
    if (!node) return;
    node.visible = (e.alpha ?? 1) > 0.02;
    let base = S.base.get(b.name);
    if (!base) S.base.set(b.name, (base = { x: e.x, y: e.y, rot: e.rot, pos: node.position.clone(), quat: node.quaternion.clone() }));
    // The set placed the node at the entity's start; a sim move (the van leaving) shifts it by the same amount.
    node.position.set(base.pos.x + e.x - base.x, base.pos.y, base.pos.z + e.y - base.y);
    node.quaternion.setFromAxisAngle(UP, (-(e.rot - base.rot) * Math.PI) / 180).multiply(base.quat);
    const asset = this.forge.asset(forgeOf(node).id);
    if (e.edge) {
      const want = e.active === false ? 1 : 0;
      const was = S.open.get(b.name) ?? want;
      const u = frame.reducedMotion ? want : was + (want - was) * Math.min(1, dt * 10);
      S.open.set(b.name, u);
      S.fs.setOpen(b, asset, u);
    }
    const open = (S.open.get(b.name) ?? 0) > 0.5;
    const key = open ? "open" : e.locked ? "locked" : "unlocked";
    if (S.matKey.get(b.name) !== key || !S.matKey.has(b.name)) {
      S.matKey.set(b.name, key);
      S.fs.setMaterialState(b, asset, key);
    }
    let ring = S.rings.get(b.name);
    if (current.has(e.id)) {
      if (!ring) {
        const fp = forgeOf(node).footprint ?? { w: 1, d: 1 };
        const r = Math.max(fp.w, fp.d) / 2 + 0.12;
        ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.86, r, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
        ring.rotation.x = -Math.PI / 2;
        S.rings.set(b.name, ring);
        this.scene.add(ring);
      }
      ring.visible = true;
      ring.position.set(node.position.x, 0.03, node.position.z);
      ring.material.color.set(this.color("interactive.objective", "#fbf8f0"));
      ring.material.opacity = 0.45 + 0.45 * pulse;
    } else if (ring) ring.visible = false;
  }

  private publishStats(fps: number): void {
    const info = this.gl?.info.render ?? { calls: 0, triangles: 0 };
    const S = this.set?.report ? this.set : null;
    const shadows = S ? S.fs.shadowLights.length + this.torches.filter((t: T) => t.visible && t.castShadow && t.intensity > 0).length : undefined;
    const stats = {
      quality: S ? "set" : this.quality,
      fps: Math.round(fps),
      draws: info.calls,
      triangles: info.triangles,
      renderMs: Math.round(this.renderMs * 100) / 100,
      lit: S ? S.fs.litCount() : undefined,
      shadowLights: shadows,
      bound: S?.report?.bound.size,
      unbound: S?.report?.unbound.length,
      focus: S?.fs.focusRoom ?? undefined,
    };
    (window as unknown as { __isoStats?: object }).__isoStats = stats;
    if (!this.statsEl) return;
    // CPU time of the render call; on a real GPU the frame cost shows in fps, with 11.5 ms the render budget.
    this.statsEl.textContent =
      `${stats.fps} fps  ${stats.draws} draws  ${(stats.triangles / 1000).toFixed(0)}k tris  render ${stats.renderMs.toFixed(1)} ms cpu` +
      (S ? `\nset ${S.file.replace(/^.*\//, "")}  lit ${stats.lit}/8  shadow ${shadows}/2  bound ${stats.bound}  unbound ${stats.unbound}  room ${stats.focus ?? "-"}` : `\n${this.quality}`);
  }

  // ---------- for the next steps (animation driver, stealth view) ----------

  // The Three.js scene everything draws into.
  sceneRoot(): T {
    return this.scene;
  }

  // The loaded forge set's root, once it has bound to the running level.
  setRoot(): T | undefined {
    return this.set?.report ? this.set.fs.root : undefined;
  }

  bindReport(): BindReport | undefined {
    return this.set?.report;
  }

  // Map name (e.g. "door-vault") to its bound set node and lights.
  boundEntities(): ReadonlyMap<string, Bound> {
    return this.set?.report?.bound ?? new Map();
  }

  // The group placed at a character's sim position each frame; `userData.body` is the stand-in body inside it.
  characterNode(id: EntityId): T | undefined {
    for (const [k, d] of this.dyn) if (d.kind === "char" && k.startsWith(`char:${id}:`)) return d.obj;
    return undefined;
  }

  characterNodes(): Map<EntityId, T> {
    const out = new Map<EntityId, T>();
    for (const [k, d] of this.dyn) if (d.kind === "char") out.set(Number(k.split(":")[1]), d.obj);
    return out;
  }

  // The stealth view takes over cones, last-seen ghosts and heard pulses; true hands them back.
  setOwnOverlays(on: boolean): void {
    this.ownOverlays = on;
    if (!on) for (const ch of [...this.cones.children]) (this.cones.remove(ch), ch.geometry.dispose(), ch.material.dispose());
  }

  // Returns the remover.
  addUpdater(fn: IsoUpdater): () => void {
    this.updaters.add(fn);
    return () => this.updaters.delete(fn);
  }

  dispose(): void {
    for (const d of this.dyn.values()) this.scene.remove(d.obj);
    this.dyn.clear();
    this.post?.dispose();
    this.post = null;
    this.dropSet();
    this.gl?.dispose();
    this.wrap?.remove();
    this.wrap = this.gl = this.hud = this.hudCtx = this.el = null;
    this.st = null;
  }
}
