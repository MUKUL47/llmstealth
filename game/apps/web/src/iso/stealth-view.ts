import type { EntityId } from "@llmstealth/core";
import { conePolygon, sightSegments, type ArtPack, type EntityView, type Frame, type GhostView, type HeardView, type ObserverView, type WorldView } from "@llmstealth/render-canvas2d";
import * as THREE from "./vendor/three.module.js";
import { pathAhead, type RouteForecast } from "./route-ghost.js";
import { Pool, STEALTH_VFX, VfxLib, fade, plainVfx } from "./vfx.js";

type T = any;
// What the view needs from IsoRenderer; structural, so tests never load the renderer and its Vite-only imports.
export interface StealthHost {
  sceneRoot(): T;
  characterNodes(): Map<EntityId, T>;
  addUpdater(fn: (u: { frame: Frame }) => void): () => void;
  setOwnOverlays(on: boolean): void;
}
type Torch = { x: number; y: number; rot: number; floor: number };

// ---------- the knowledge rule (owner answers 1 and 4, 2026-12-17) ----------

export interface Knowledge {
  // The sim's own visibility (client PlayerView, option B): line of sight, a peek, an open door or the same room.
  known(id: EntityId): boolean;
  // Characters are what the rule governs; cameras, props and the player are never hidden by it.
  character(id: EntityId): boolean;
}

export interface StealthLayers {
  // Characters drawn as figures (with outline and x-ray), and those the rule hides even if the view lists them.
  figures: Set<EntityId>;
  hidden: Set<EntityId>;
  // Every known cone at once.
  cones: ObserverView[];
  // Traces: all a hidden guard may leave.
  ghosts: GhostView[];
  heard: HeardView[];
  torches: Torch[];
}

// With walls cut low the camera sees into every room, so geometry cannot be what hides a guard: this does.
export function stealthLayers(view: WorldView, k: Knowledge, floor: number): StealthLayers {
  const figures = new Set<EntityId>();
  const hidden = new Set<EntityId>();
  for (const e of view.entities) {
    if (e.floor !== floor || !k.character(e.id)) continue;
    (k.known(e.id) ? figures : hidden).add(e.id);
  }
  const cones = (view.detect?.observers ?? []).filter((o) => o.floor === floor && o.active && !o.down && (!k.character(o.id) || k.known(o.id)));
  const ghosts = (view.ghosts ?? []).filter((g) => g.floor === floor && g.fade > 0 && !figures.has(g.id));
  const heard = (view.heard ?? []).filter((h) => h.floor === floor);
  const torches = (view.torches ?? []).filter((t) => t.floor === floor);
  return { figures, hidden, cones, ghosts, heard, torches };
}

// Per drawn character node: hidden ones go dark whatever else drew them.
export function gateNodes(nodes: ReadonlyMap<EntityId, { visible: boolean }>, layers: Pick<StealthLayers, "hidden">, k: Knowledge): void {
  for (const [id, n] of nodes) n.visible = !layers.hidden.has(id) && (!k.character(id) || k.known(id));
}

// ---------- outlines (ported from forge/viewer/scene-player.js roleMaterial) ----------

const srgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.replace("#", "").padStart(6, "0").slice(i - 1, i + 1), 16) / 255);

// 'rim': the x-ray, drawn only where something is nearer (GreaterDepth), as a fresnel rim plus a sparse 1-in-4 dither;
// 'hull': an inverted hull pushed out along the normal, the visible outline. MeshNormalMaterial keeps skinning.
function roleMaterial(hex: string, kind: "rim" | "hull", thickness: number): T {
  const m =
    kind === "rim"
      ? // Opaque with discard: a transparent rim would sort after the bodies and rim their own far side too.
        new THREE.MeshNormalMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false })
      : new THREE.MeshNormalMaterial({ side: THREE.BackSide });
  m.onBeforeCompile = (sh: T) => {
    sh.uniforms.uRole = { value: new THREE.Vector3(...srgb(hex)) };
    sh.uniforms.uThick = { value: thickness };
    sh.fragmentShader = sh.fragmentShader
      .replace("uniform float opacity;", "uniform float opacity;\nuniform vec3 uRole;")
      .replace(
        "gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );",
        kind === "rim"
          ? "float rim = smoothstep( 0.35, 0.8, 1.0 - abs( normalize( normal ).z ) );\n\tbool dither = mod( floor( gl_FragCoord.x ) + floor( gl_FragCoord.y ) * 2.0, 4.0 ) < 1.0;\n\tif ( rim < 0.5 && !dither ) discard;\n\tgl_FragColor = vec4( uRole * ( rim < 0.5 ? 0.8 : 1.0 ), 1.0 );"
          : "gl_FragColor = vec4( uRole, 1.0 );",
      );
    if (kind === "hull") sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uThick;").replace("#include <begin_vertex>", "#include <begin_vertex>\n\ttransformed += normalize( normal ) * uThick;");
  };
  m.customProgramCacheKey = () => `stealth-role-${kind}-${hex}`;
  return m;
}

interface Outline {
  id: EntityId;
  src: T;
  parts: T[];
  // Skinned parts sit beside their source, so they need its visibility copied each frame.
  sibling: boolean;
}

// ---------- the view ----------

export interface StealthOptions {
  art: () => ArtPack;
  // Defaults: every character the frame lists is known (the client already dropped the rest).
  knowledge?: () => Knowledge | undefined;
  // Where a guard believes the player is (the 2D LAST SEEN mark); undefined hides it (hard, or nobody hunting).
  lastSeen?: () => { x: number; y: number } | undefined;
  // The route ghost while held, the live tick it is drawn against, and whether a forecast is still being made.
  routes?: () => { forecast: RouteForecast | undefined; tick: number; pending: boolean } | undefined;
}

const PLAYER_VIEW = -1;
const TORCH_REACH = 2.6;
const HEARD = { r: 0.6, s: 0.6, alpha: 0.45, runScale: 1.35, runAlpha: 1.4 };
const FOOT_S = 1.5;
const FOOT_STEP = 1.3;
// The forge ghost is authored at 0.2 body opacity for a lit preview; over the game's night floors it needs about twice.
const GHOST_PEAK = 2.2;
const NOISE_LIFE = 0.9;
const CONE_Y = 0.035;
const DOT_MAX = 600;
const DOT_SPACING = 0.32;
// What each detection stage shows over the guard.
const STAGE_ICON: Record<string, { glyph: string; color: string } | undefined> = {
  curious: { glyph: "?", color: "state.curious" },
  suspicious: { glyph: "?", color: "state.suspicious" },
  alerting: { glyph: "!", color: "state.suspicious" },
  spotted: { glyph: "!", color: "state.alert" },
};

const modelYaw = (rotDeg: number) => Math.PI / 2 - (rotDeg * Math.PI) / 180;

export class StealthView {
  readonly group: T = new THREE.Group();
  private vfx: VfxLib;
  private r: StealthHost | undefined;
  private remove: (() => void) | undefined;
  private mats = new Map<string, T>();
  private outlined = new WeakSet<T>();
  private outlines: Outline[] = [];
  private cones: T = new THREE.Group();
  private pools: Record<string, Pool> = {};
  private icons: Pool;
  private iconTex = new Map<string, T>();
  private dots: T;
  private label: T;
  private labelText = "";
  // Read by tests and the shot script: what the last frame drew.
  last: { figures: EntityId[]; hidden: EntityId[]; cones: EntityId[]; ghosts: number; heard: number; torches: number; routes: number } | undefined;

  constructor(
    base: string,
    private readonly opts: StealthOptions,
  ) {
    this.vfx = new VfxLib(base);
    this.group.name = "stealth-view";
    this.group.add(this.cones);
    this.icons = new Pool(this.group, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      s.scale.set(0.5, 0.5, 1);
      s.renderOrder = 6;
      return s;
    });
    this.dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.085, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, toneMapped: false }), DOT_MAX);
    // The colour buffer must exist before the first compile, or the shader is built without instance colours.
    this.dots.setColorAt(0, new THREE.Color(1, 1, 1));
    this.dots.count = 0;
    this.dots.frustumCulled = false;
    // Read over desks and racks like the 2D overlay, never hidden by them.
    this.dots.renderOrder = 5;
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.label.renderOrder = 7;
    this.label.visible = false;
    this.group.add(this.dots, this.label);
  }

  async attach(r: StealthHost): Promise<void> {
    this.r = r;
    const missing = await this.vfx.load(STEALTH_VFX);
    if (missing.length) console.info(`[iso] stealth vfx missing, plain shapes instead: ${missing.join(", ")}`);
    const C = (k: string, f: string) => this.opts.art().tokens.colors[k] ?? f;
    const pool = (id: string, fallback: () => T) => new Pool(this.group, () => this.vfx.make(id) ?? fallback());
    this.pools = {
      pulse: pool("ring.sound.pulse", () => plainVfx("ring", C("state.calm", "#7f8a99"), 0.6)),
      noise: pool("ring.sound.pulse", () => plainVfx("ring", "#dfe6f0", 0.6)),
      foot: pool("decal.footprints.guard", () => plainVfx("disc", C("role.guard", "#d9677a"), 0.55)),
      ghost: pool("ghost.guard.hidden", () => plainVfx("figure", C("state.hidden", "#8fb4d9"), 0.25)),
      lkp: pool("marker.last_seen", () => plainVfx("ring", C("state.alert", "#ec5b6f"), 0.85)),
      exit: pool("glow.exit", () => plainVfx("disc", C("exit", "#c8f5d2"), 0.3)),
      crack: pool("light.door_crack", () => plainVfx("disc", C("torch", "#fff3d6"), 0.5)),
      tick: new Pool(this.group, () => {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 3).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, toneMapped: false }));
        m.renderOrder = 5;
        m.userData.mats = [m.material];
        m.material.userData.baseOpacity = 0.9;
        return m;
      }),
    };
    r.sceneRoot().add(this.group);
    r.setOwnOverlays(false);
    this.remove = r.addUpdater(({ frame }) => this.update(r, frame));
  }

  dispose(): void {
    this.remove?.();
    this.r?.setOwnOverlays(true);
    this.r?.sceneRoot().remove(this.group);
    for (const p of Object.values(this.pools)) p.dispose();
    this.icons.dispose();
    for (const o of this.outlines) for (const p of o.parts) p.parent?.remove(p);
    this.outlines = [];
  }

  private color(key: string, fallback = "#ff00ff"): string {
    return this.opts.art().tokens.colors[key] ?? fallback;
  }

  private knowledge(view: WorldView): Knowledge {
    const k = this.opts.knowledge?.();
    if (k) return k;
    const art = this.opts.art();
    const chars = new Map(view.entities.map((e) => [e.id, e]));
    return {
      known: (id) => chars.has(id),
      character: (id) => {
        const e = chars.get(id);
        return id !== PLAYER_VIEW && !!e?.sprite && art.entries.get(e.sprite)?.category === "character";
      },
    };
  }

  private update(r: StealthHost, frame: Frame): void {
    const view = frame.view;
    const floor = view.floor ?? view.map.floors[0]?.id ?? 0;
    const k = this.knowledge(view);
    const L = stealthLayers(view, k, floor);
    const nodes = r.characterNodes();
    gateNodes(nodes, L, k);
    this.group.visible = !frame.photo;
    this.syncOutlines(nodes, view, L);
    for (const p of [...Object.values(this.pools), this.icons]) p.begin();
    if (!frame.photo) {
      this.drawCones(view, floor, L.cones);
      this.drawIcons(view, L.cones, nodes);
      this.drawHeard(L.heard, frame);
      this.drawGhosts(L.ghosts);
      this.drawTorches(view, floor, L.torches);
      this.drawNoise(view, frame);
      this.drawExits(view, floor, frame);
      this.drawLastSeen(frame);
    } else this.clearCones();
    const routes = frame.photo ? undefined : this.opts.routes?.();
    const nRoutes = this.drawRoutes(routes, L.figures, view);
    for (const p of [...Object.values(this.pools), this.icons]) p.end();
    this.last = { figures: [...L.figures], hidden: [...L.hidden], cones: L.cones.map((o) => o.id), ghosts: L.ghosts.length, heard: L.heard.length, torches: L.torches.length, routes: nRoutes };
    (window as unknown as { __isoStealth?: object }).__isoStealth = this.last;
  }

  // ---------- outlines ----------

  private roleMat(hex: string, kind: "rim" | "hull", thick: number): T {
    const key = `${kind}|${hex}|${thick}`;
    let m = this.mats.get(key);
    if (!m) this.mats.set(key, (m = roleMaterial(hex, kind, thick)));
    return m;
  }

  private syncOutlines(nodes: Map<EntityId, T>, view: WorldView, L: StealthLayers): void {
    const alpha = new Map(view.entities.map((e) => [e.id, e.alpha ?? 1]));
    for (const [id, node] of nodes) {
      if (!node.visible) continue;
      const role = (node.userData.role as string | undefined) ?? "guard";
      const hex = this.color(`role.${role}`, this.color("role.guard", "#d9677a"));
      node.traverse((o: T) => {
        if (!o.isMesh || o.userData.outline || this.outlined.has(o) || o.material?.isMeshBasicMaterial) return;
        this.outlined.add(o);
        const skinned = !!o.isSkinnedMesh;
        // Skinned forge bodies are about 1.8 m tall; the capsule stand-ins about 1 m.
        const thick = skinned ? 0.025 : 0.02;
        const parts: T[] = [];
        for (const kind of ["hull", "rim"] as const) {
          const mat = this.roleMat(hex, kind, thick);
          let p: T;
          if (skinned) {
            p = new THREE.SkinnedMesh(o.geometry, mat);
            p.bind(o.skeleton, o.bindMatrix);
            p.position.copy(o.position);
            p.quaternion.copy(o.quaternion);
            p.scale.copy(o.scale);
            o.parent.add(p);
          } else {
            p = new THREE.Mesh(o.geometry, mat);
            o.add(p);
          }
          p.userData.outline = true;
          p.userData.shared = true;
          p.castShadow = p.receiveShadow = false;
          p.frustumCulled = false;
          // The rim draws after the set and before the bodies, so it only shows where the set is nearer.
          p.renderOrder = kind === "rim" ? 1 : 2;
          parts.push(p);
        }
        o.renderOrder = 2;
        this.outlines.push({ id, src: o, parts, sibling: skinned });
      });
    }
    this.outlines = this.outlines.filter((o) => {
      const alive = !!o.src.parent && nodes.has(o.id);
      if (!alive) for (const p of o.parts) p.parent?.remove(p);
      return alive;
    });
    for (const o of this.outlines) {
      const on = L.figures.has(o.id) || (o.id === PLAYER_VIEW && !L.hidden.has(o.id));
      // A figure fading in or out loses its outline first, like the 2D cone.
      const show = on && (alpha.get(o.id) ?? 1) >= 0.5 && (!o.sibling || o.src.visible);
      for (const p of o.parts) p.visible = show;
    }
  }

  // ---------- cones and the detection wedge ----------

  private clearCones(): void {
    for (const ch of [...this.cones.children]) {
      this.cones.remove(ch);
      ch.geometry.dispose();
      ch.material.dispose();
    }
  }

  private drawCones(view: WorldView, floorId: number, obs: readonly ObserverView[]): void {
    this.clearCones();
    if (!obs.length) return;
    const art = this.opts.art();
    const floor = view.map.floors.find((f) => f.id === floorId);
    if (!floor) return;
    const segs = sightSegments(view.map, floor, view.entities, art);
    for (const o of obs) {
      const poly = conePolygon(o, segs, view.detect?.lightField);
      if (poly.length < 6) continue;
      const n = poly.length / 2;
      const ex = poly[0]!;
      const ey = poly[1]!;
      const key = o.stage === "spotted" ? "cone.alert" : `cone.${o.kind}`;
      const col = this.color(key, this.color("cone.guard", "#e0a24a"));
      const fan = (scale: number, y: number) => {
        const pos: number[] = [];
        for (let i = 0; i < n; i++) {
          const x = i === 0 ? ex : ex + (poly[i * 2]! - ex) * scale;
          const z = i === 0 ? ey : ey + (poly[i * 2 + 1]! - ey) * scale;
          pos.push(x, y, z);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        return g;
      };
      const idx: number[] = [];
      for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i);
      const fill = fan(1, CONE_Y);
      fill.setIndex(idx);
      const fm = new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ color: new THREE.Color(col), transparent: true, opacity: 0.3 + 0.15 * o.meter, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      fm.renderOrder = 3;
      // Shares the fan's vertices without its index: an indexed line would draw every spoke.
      const rim = new THREE.BufferGeometry();
      rim.setAttribute("position", fill.attributes.position);
      const lm = new THREE.LineLoop(rim, new THREE.LineBasicMaterial({ color: new THREE.Color(col), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
      lm.renderOrder = 3;
      this.cones.add(fm, lm);
      // The wedge: the cone filled out from the eye as far as his meter, so a rising meter reads in the cone itself.
      if (o.meter > 0.02) {
        const w = fan(Math.min(1, o.meter), CONE_Y + 0.004);
        w.setIndex(idx);
        const wc = o.meter >= 1 ? this.color("state.alert", "#ec5b6f") : this.color("state.suspicious", "#e0a24a");
        const wm = new THREE.Mesh(w, new THREE.MeshBasicMaterial({ color: new THREE.Color(wc), transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
        wm.renderOrder = 3;
        this.cones.add(wm);
      }
    }
  }

  private glyph(glyph: string, color: string): T {
    const key = glyph + color;
    let t = this.iconTex.get(key);
    if (t) return t;
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "rgba(11,14,20,0.82)";
    g.beginPath();
    g.arc(32, 32, 26, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = color;
    g.stroke();
    g.fillStyle = color;
    g.font = "800 38px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(glyph, 32, 34);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.iconTex.set(key, t);
    return t;
  }

  private drawIcons(view: WorldView, obs: readonly ObserverView[], nodes: Map<EntityId, T>): void {
    for (const o of obs) {
      const icon = STAGE_ICON[o.stage];
      if (!icon) continue;
      const s = this.icons.next();
      s.material.map = this.glyph(icon.glyph, this.color(icon.color));
      s.material.needsUpdate = true;
      const node = nodes.get(o.id);
      // Over the skinned body once it replaced the stand-in.
      const top = node?.userData.body && node.userData.body.visible === false ? 2.15 : 1.3;
      const e = view.entities.find((v) => v.id === o.id);
      s.position.set(e?.x ?? o.x, top, e?.y ?? o.y);
    }
  }

  // ---------- traces ----------

  private drawHeard(heard: readonly HeardView[], frame: Frame): void {
    for (const h of heard) {
      if (h.age < FOOT_S) {
        let prev: HeardView | undefined;
        let best = FOOT_STEP;
        for (const o of heard) {
          if (o.age <= h.age) continue;
          const d = Math.hypot(o.x - h.x, o.y - h.y);
          if (d > 0.2 && d < best) (best = d), (prev = o);
        }
        // Facing only from his own last two steps, never from the sim: a heard step carries position alone.
        if (prev) {
          const f = this.pools.foot!.next();
          f.position.set(h.x, 0.01, h.y);
          f.rotation.y = Math.atan2(h.x - prev.x, h.y - prev.y);
          f.scale.setScalar(1);
          fade(f, 1 - h.age / FOOT_S);
        }
      }
      if (h.age < HEARD.s) {
        const u = h.age / HEARD.s;
        const p = this.pools.pulse!.next();
        const R = HEARD.r * (h.run ? HEARD.runScale : 1) * (frame.reducedMotion ? 1 : 0.3 + 0.7 * (1 - (1 - u) * (1 - u)));
        p.position.set(h.x, 0.01, h.y);
        p.scale.set(R, 1, R);
        fade(p, Math.min(1, (h.run ? HEARD.runAlpha : 1) * (0.6 + 0.4 * Math.min(1, h.level / 50))) * (1 - u));
      }
    }
  }

  private drawGhosts(ghosts: readonly GhostView[]): void {
    for (const g of ghosts) {
      const o = this.pools.ghost!.next();
      o.position.set(g.x, 0, g.y);
      o.rotation.y = modelYaw(g.rot);
      fade(o, GHOST_PEAK * Math.min(1, g.fade * 1.5));
    }
  }

  // Torchlight in the gap under a closed door between a hidden guard and the player (2D drawDoorTorches).
  private drawTorches(view: WorldView, floor: number, torches: readonly Torch[]): void {
    if (!torches.length) return;
    const art = this.opts.art();
    for (const e of view.entities) {
      if (e.floor !== floor || !e.edge || e.active === false || art.entries.get(e.sprite ?? "")?.category !== "structure") continue;
      const g = e.edge;
      const cx0 = g.axis === "h" ? g.x + g.len / 2 : g.x;
      const cy0 = g.axis === "h" ? g.y : g.y + g.len / 2;
      const [nx, ny] = g.axis === "h" ? [0, 1] : [1, 0];
      const [ax, ay] = g.axis === "h" ? [1, 0] : [0, 1];
      const half = g.len / 2 - 0.1;
      for (const t of torches) {
        const dx = t.x - cx0;
        const dy = t.y - cy0;
        const d = Math.hypot(dx, dy);
        const side = dx * nx + dy * ny;
        if (d > TORCH_REACH || Math.abs(side) < 0.15) continue;
        const sgn = side > 0 ? -1 : 1;
        const r = (t.rot * Math.PI) / 180;
        const facing = Math.max(0, -(Math.cos(r) * dx + Math.sin(r) * dy) / (d || 1));
        const k = (1 - d / TORCH_REACH) * (0.35 + 0.65 * facing);
        const along = Math.max(-half, Math.min(half, dx * ax + dy * ay));
        const o = this.pools.crack!.next();
        o.position.set(cx0 + ax * along, 0.005, cy0 + ay * along);
        // The spill runs along the model's +Z, away from the guard.
        o.rotation.y = Math.atan2(nx * sgn, ny * sgn);
        fade(o, Math.min(1, k * 1.4));
      }
    }
  }

  private drawNoise(view: WorldView, frame: Frame): void {
    for (const n of view.detect?.noise ?? []) {
      const R = n.radius ?? 2;
      const life = NOISE_LIFE + 0.05 * R;
      if (n.age < 0 || n.age >= life) continue;
      const u = n.age / life;
      const o = this.pools.noise!.next();
      const s = R * (frame.reducedMotion ? 1 : 1 - (1 - u) * (1 - u));
      o.position.set(n.x, 0.012, n.y);
      o.scale.set(s, 1, s);
      fade(o, (1 - u) * (0.5 + 0.5 * Math.min(1, (n.level ?? 100) / 60)));
    }
  }

  private drawExits(view: WorldView, floor: number, frame: Frame): void {
    const art = this.opts.art();
    for (const e of view.entities) {
      const s = e.sprite;
      if (e.floor !== floor || e.disabled || !s || !(s.startsWith("stairs") || s.startsWith("exit."))) continue;
      const size = art.entries.get(s)?.size ?? [2, 3];
      const o = this.pools.exit!.next();
      o.position.set(e.x, 0.004, e.y);
      o.rotation.y = modelYaw(e.rot) + (s.startsWith("exit.") ? Math.PI / 2 : 0);
      o.scale.set(size[0], 1, size[1] / 1.2);
      fade(o, frame.reducedMotion ? 0.8 : 0.65 + 0.35 * Math.sin(frame.time * 2.4));
    }
  }

  private drawLastSeen(frame: Frame): void {
    const p = this.opts.lastSeen?.();
    if (!p) return;
    const o = this.pools.lkp!.next();
    o.position.set(p.x, 0, p.y);
    o.rotation.y = frame.reducedMotion ? 0 : frame.time * 0.8;
    fade(o, 1);
  }

  // ---------- route ghost ----------

  private textLabel(text: string): void {
    if (text === this.labelText) return;
    this.labelText = text;
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 64;
    const g = c.getContext("2d")!;
    g.font = "700 30px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 6;
    g.strokeStyle = "rgba(11,14,20,0.9)";
    g.strokeText(text, 512, 32);
    g.fillStyle = "#e9eef5";
    g.fillText(text, 512, 32);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.label.material.map?.dispose();
    this.label.material.map = t;
    this.label.material.needsUpdate = true;
    this.label.scale.set(8, 0.5, 1);
  }

  // Dotted floor paths of the known guards' next seconds of routine, each with a facing tick at its end.
  private drawRoutes(routes: ReturnType<NonNullable<StealthOptions["routes"]>>, figures: ReadonlySet<EntityId>, view: WorldView): number {
    this.dots.count = 0;
    this.label.visible = false;
    if (!routes) return 0;
    const player = view.entities.find((e) => e.id === PLAYER_VIEW);
    if (player) {
      this.textLabel(routes.pending ? "reading routines..." : "ROUTINE  next 6 s, if nothing changes");
      this.label.position.set(player.x, 2.6, player.y);
      this.label.visible = true;
    }
    const f = routes.forecast;
    if (!f) return 0;
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    const span = Math.max(1, f.toTick - f.fromTick);
    let drawn = 0;
    for (const [id, path] of f.paths) {
      // Owner rule 1: a guard who went out of sight since the forecast drops out of it too.
      if (!figures.has(id)) continue;
      const ahead = pathAhead(path, routes.tick);
      if (ahead.length < 2) continue;
      drawn++;
      let carry = 0;
      for (let i = 1; i < ahead.length && this.dots.count < DOT_MAX; i++) {
        const a = ahead[i - 1]!;
        const b = ahead[i]!;
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        let t = DOT_SPACING - carry;
        while (t <= len && this.dots.count < DOT_MAX) {
          const u = t / len;
          const tick = a.tick + (b.tick - a.tick) * u;
          m.makeTranslation(a.x + (b.x - a.x) * u, 0.05, a.y + (b.y - a.y) * u);
          this.dots.setMatrixAt(this.dots.count, m);
          // Brighter near now, fainter toward the end of the forecast.
          col.set(this.color("role.guard", "#d9677a")).multiplyScalar(1.3 - 0.8 * ((tick - f.fromTick) / span));
          this.dots.setColorAt(this.dots.count, col);
          this.dots.count++;
          t += DOT_SPACING;
        }
        carry = len - (t - DOT_SPACING);
      }
      const end = ahead[ahead.length - 1]!;
      const tk = this.pools.tick!.next();
      tk.material.color.set(this.color("role.guard", "#d9677a"));
      tk.position.set(end.x, 0.06, end.y);
      tk.rotation.y = modelYaw(end.rot);
    }
    this.dots.instanceMatrix.needsUpdate = true;
    if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
    return drawn;
  }
}
