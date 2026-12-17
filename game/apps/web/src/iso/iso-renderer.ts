import * as THREE from "./vendor/three.module.js";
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
const PLAYER_ID = -1;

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
  massTiles: { x: number; y: number }[];
  massMesh: T;
  fieldTex: T;
  fieldData: Uint8Array;
  fieldW: number;
  fieldH: number;
  floorMat: T;
  lastField?: LightField;
}

interface Dyn {
  obj: T;
  kind: string;
  seen: boolean;
  open?: number;
  faded?: boolean;
  mats: T[];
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
  private st: StaticScene | null = null;
  private dyn = new Map<string, Dyn>();
  private cones: T = new THREE.Group();
  private fx: T = new THREE.Group();
  private lamps: T[] = [];
  private torches: T[] = [];
  private lastPlayer = { x: NaN, y: NaN };
  private lastTime = 0;
  private drawn = false;
  private vp: Viewport = { w: 0, h: 0, dpr: 1 };
  private colorCache = new Map<string, string>();
  on = false;

  mount(el: HTMLElement, art: ArtPack): void {
    this.el = el;
    this.art = art;
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:absolute;inset:0;z-index:1;display:none";
    const gl = new THREE.WebGLRenderer({ antialias: true });
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.1;
    gl.domElement.style.cssText = "position:absolute;inset:0;display:block;width:100%;height:100%";
    const hud = document.createElement("canvas");
    hud.style.cssText = "position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none";
    wrap.append(gl.domElement, hud);
    el.appendChild(wrap);
    this.wrap = wrap;
    this.gl = gl;
    this.hud = hud;
    this.hudCtx = hud.getContext("2d");
    this.setArt(art);

    const C = art.tokens.colors;
    this.scene.background = new THREE.Color(C.bg ?? "#0b0e14");
    this.scene.add(new THREE.HemisphereLight(0xa9bbdc, 0x262c3a, 2.0));
    const key = new THREE.DirectionalLight(0xd6def0, 1.1);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 });
    this.scene.add(key, key.target);
    this.key = key;
    for (let i = 0; i < LAMP_POOL; i++) {
      // A fixed pool: changing the light count recompiles every shader.
      const p = new THREE.PointLight(0xffffff, 0, 6, 1.4);
      this.lamps.push(p);
      this.scene.add(p);
    }
    for (let i = 0; i < TORCH_POOL; i++) {
      const s = new THREE.SpotLight(new THREE.Color(C.torch ?? "#fff3d6"), 0, 9, 0.5, 0.5, 1);
      this.torches.push(s);
      this.scene.add(s, s.target);
    }
    this.scene.add(this.cones, this.fx);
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

  // The floor point under a CSS px position.
  unproject(sx: number, sy: number): { x: number; y: number } | undefined {
    if (!this.drawn || !this.vp.w) return undefined;
    const nx = (sx / this.vp.w) * 2 - 1;
    const ny = 1 - (sy / this.vp.h) * 2;
    const o = new THREE.Vector3(nx, ny, -1).unproject(this.cam);
    const d = new THREE.Vector3(0, 0, -1).transformDirection(this.cam.matrixWorld);
    if (Math.abs(d.y) < 1e-6) return undefined;
    const t = -o.y / d.y;
    return { x: o.x + d.x * t, y: o.z + d.z * t };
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
    c = this.color(fill ?? "mat.metal", "#5a6374");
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
    const idx: number[] = [];
    for (const a of geo.areas) {
      const [x, y, w, h] = a.rect;
      const c = new THREE.Color(a.tint).multiplyScalar(1.7);
      const n = pos.length / 3;
      for (const [px, py] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as const) {
        pos.push(px, 0, py);
        col.push(c.r, c.g, c.b);
        uv.push(px / W, 1 - py / H);
      }
      idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    fg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    fg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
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
    const wallMat = new THREE.MeshStandardMaterial({ color: new THREE.Color("#3c475c"), roughness: 0.85 });
    const capMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(C["wall.band"] ?? "#a9b1be"), roughness: 0.6 });
    const wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wallMat, Math.max(1, walls.length));
    const capMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), capMat, Math.max(1, walls.length));
    wallMesh.count = capMesh.count = walls.length;
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh, capMesh);

    const massTiles: { x: number; y: number }[] = [];
    for (const [x, y, w, h] of geo.blocks) for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) massTiles.push({ x: tx + 0.5, y: ty + 0.5 });
    const massMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color(C["wall.fill"] ?? "#202733"), roughness: 0.95 }), Math.max(1, massTiles.length));
    massMesh.count = massTiles.length;
    massMesh.castShadow = true;
    group.add(massMesh);

    return { map: view.map, floor: floor.id, group, walls, wallMesh, capMesh, massTiles, massMesh, fieldTex, fieldData, fieldW: fw, fieldH: fh, floorMat };
  }

  // Walls on the camera side of the player, and right around him, drop to a stub so rooms stay readable.
  private wallHeight(x: number, y: number, p: { x: number; y: number }): number {
    const dx = x - p.x;
    const dy = y - p.y;
    const along = dx * FWD.x + dy * FWD.y;
    const t = smooth(0.6, 2.2, along) * smooth(1.2, 2.4, Math.hypot(dx, dy));
    return CUT + (TALL - CUT) * t;
  }

  private cutWalls(st: StaticScene, p: { x: number; y: number }): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    st.walls.forEach((w, i) => {
      const h = this.wallHeight(w.x, w.y, p);
      q.setFromAxisAngle(up, -w.ang);
      m.compose(new THREE.Vector3(w.x, h / 2, w.y), q, new THREE.Vector3(w.len, h, WALL_T));
      st.wallMesh.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(w.x, h + 0.012, w.y), q, new THREE.Vector3(w.len + 0.005, 0.024, WALL_T + 0.01));
      st.capMesh.setMatrixAt(i, m);
    });
    st.wallMesh.instanceMatrix.needsUpdate = true;
    st.capMesh.instanceMatrix.needsUpdate = true;
    st.massTiles.forEach((t, i) => {
      const h = this.wallHeight(t.x, t.y, p) - 0.01;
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
      gl.setPixelRatio(Math.min(vp.dpr, 2));
      gl.setSize(vp.w, vp.h, false);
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
    const dt = Math.min(0.1, Math.max(0, frame.time - this.lastTime));
    this.lastTime = frame.time;

    const player = view.entities.find((e) => e.id === PLAYER_ID);
    const focus = player ?? { x: frame.camera.x, y: frame.camera.y };
    if (Math.hypot(focus.x - this.lastPlayer.x, focus.y - this.lastPlayer.y) > 0.04 || Number.isNaN(this.lastPlayer.x)) {
      this.cutWalls(st, focus);
      this.lastPlayer = { x: focus.x, y: focus.y };
    }
    this.updateField(st, view.detect?.lightField);

    this.placeCamera(frame.camera, vp);
    this.updateEntities(view, frame, dt, focus);
    this.updateLights(view, frame.camera);
    this.updateCones(view);
    this.updateFx(view, frame);

    gl.render(this.scene, this.cam);
    this.drawn = true;
    this.drawHud(frame, vp);
  }

  private placeCamera(c: Camera, vp: Viewport): void {
    // Same tiles across the screen as the 2D zoom; the tilt then shows a little more depth.
    const halfW = vp.w / 2 / c.zoom / ZOOM;
    const halfH = vp.h / 2 / c.zoom / ZOOM;
    Object.assign(this.cam, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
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

  private makeObj(e: Readonly<EntityView>, kind: string): Dyn {
    const art = this.art!;
    const entry = e.sprite ? art.entries.get(e.sprite) : undefined;
    const tags = entry?.tags ?? [];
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
      const stripMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(this.color("interactive.use")), emissive: new THREE.Color(this.color("interactive.use")), emissiveIntensity: 0.6 });
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(len, 1, 0.08), leafMat);
      leaf.position.set(len / 2, 0.5, 0);
      leaf.castShadow = true;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.03, 0.1), stripMat);
      strip.position.set(len / 2, 1, 0);
      pivot.add(leaf, strip);
      g.add(pivot);
      mats.push(leafMat, stripMat);
      g.userData = { pivot, leaf, strip, stripMat, shutter: tags.includes("shutter") || tags.includes("gate") };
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
        add(new THREE.BoxGeometry(0.5, 0.28, 0.06), new THREE.MeshStandardMaterial({ color: new THREE.Color("#1a2030"), emissive: new THREE.Color(sc), emissiveIntensity: 0.5 }), 0, h + 0.14, 0);
      }
      g.userData = { h };
    }
    this.scene.add(g);
    return { obj: g, kind, seen: true, mats, open: e.active === false ? 1 : 0 };
  }

  private updateEntities(view: WorldView, frame: Frame, dt: number, focus: { x: number; y: number }): void {
    const art = this.art!;
    for (const d of this.dyn.values()) d.seen = false;
    const current = new Set(view.mission?.current ?? []);
    const pulse = 0.5 + 0.5 * Math.sin(frame.time * 4);
    for (const e of view.entities) {
      if (e.floor !== this.st!.floor) continue;
      const entry = e.sprite ? art.entries.get(e.sprite) : undefined;
      if (entry?.tags.includes("editor-only")) continue;
      const kind = e.edge ? (entry?.category === "structure" ? "door" : "partition") : entry?.category === "character" ? "char" : "prop";
      const k = `${kind}:${e.id}:${e.sprite ?? ""}`;
      let d = this.dyn.get(k);
      if (!d) this.dyn.set(k, (d = this.makeObj(e, kind)));
      d.seen = true;
      const o = d.obj;
      const alpha = e.alpha ?? 1;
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
          d.mats[0].emissiveIntensity = hidden ? 0.05 : 0.22;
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
        if (u.shutter) {
          u.pivot.rotation.y = 0;
          u.pivot.scale.y = h * (1 - 0.95 * d.open!);
        } else {
          u.pivot.rotation.y = (d.open! * Math.PI) / 2;
          u.pivot.scale.y = h;
        }
        const strip = e.locked ? "interactive.locked" : current.has(e.id) ? "interactive.objective" : "interactive.use";
        u.stripMat.color.set(this.color(strip));
        u.stripMat.emissive.set(this.color(strip));
      } else if (kind === "prop") {
        o.position.set(e.x, 0, e.y);
        o.rotation.y = (-e.rot * Math.PI) / 180;
        // Tall props on the camera side are cut like walls, or a van hides the player behind it.
        const ph = o.userData.h as number;
        o.scale.y = ph > 0.6 ? Math.min(1, this.wallHeight(e.x, e.y, focus) / ph) : 1;
        const mat = d.mats[0];
        if (current.has(e.id)) {
          mat.emissive.set(this.color(interactClass(art, entry, e.id, view.mission)?.color ?? "interactive.objective", "#fbf8f0"));
          mat.emissiveIntensity = 0.25 + 0.35 * pulse;
        } else if (entry?.category !== "item") mat.emissiveIntensity = 0;
      }
    }
    for (const [k, d] of this.dyn) {
      if (d.seen) continue;
      this.scene.remove(d.obj);
      d.obj.traverse((n: T) => n.geometry?.dispose());
      for (const m of d.mats) m.dispose();
      this.dyn.delete(k);
    }
  }

  private updateLights(view: WorldView, c: Camera): void {
    const lamps = view.entities
      .filter((e) => e.light?.on && e.floor === this.st!.floor && e.id !== PLAYER_ID && e.light.intensity > 0)
      .sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
    this.lamps.forEach((p, i) => {
      const e = lamps[i];
      if (!e) return void (p.intensity = 0);
      p.position.set(e.x, 1.5, e.y);
      p.color.set(this.color(e.light!.color, "#ffe9c4"));
      p.intensity = 4 * e.light!.intensity;
      p.distance = Math.max(2, e.light!.radius * 1.4);
    });
    // Torches only on guards the player can see: the view already dropped the rest.
    const guards = view.entities.filter((e) => e.sprite && this.art!.entries.get(e.sprite)?.tags.includes("guard") && e.state !== "ko" && e.state !== "dead" && e.floor === this.st!.floor);
    this.torches.forEach((s, i) => {
      const g = guards[i];
      if (!g) return void (s.intensity = 0);
      const a = (g.rot * Math.PI) / 180;
      s.position.set(g.x + Math.cos(a) * 0.25, 0.85, g.y + Math.sin(a) * 0.25);
      s.target.position.set(g.x + Math.cos(a) * 5, 0, g.y + Math.sin(a) * 5);
      s.target.updateMatrixWorld();
      s.intensity = 18;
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

  private updateFx(view: WorldView, frame: Frame): void {
    for (const ch of [...this.fx.children]) {
      this.fx.remove(ch);
      ch.geometry.dispose();
      ch.material.dispose();
    }
    const floor = this.st!.floor;
    // Last-seen ghosts: a faint figure where the player last saw a guard.
    for (const gh of view.ghosts ?? []) {
      if (gh.floor !== floor) continue;
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.45, 3, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.color("role.guard")), transparent: true, opacity: 0.25 * gh.fade, depthWrite: false }));
      m.position.set(gh.x, 0.43, gh.y);
      this.fx.add(m);
    }
    for (const h of view.heard ?? []) {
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
    void frame;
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

  dispose(): void {
    for (const d of this.dyn.values()) this.scene.remove(d.obj);
    this.dyn.clear();
    this.gl?.dispose();
    this.wrap?.remove();
    this.wrap = this.gl = this.hud = this.hudCtx = this.el = null;
    this.st = null;
  }
}
