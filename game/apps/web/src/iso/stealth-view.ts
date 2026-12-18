import type { EntityId } from "@llmstealth/core";
import { conePolygon, sightSegments, type ArtPack, type EntityView, type Frame, type GhostView, type HeardView, type ObserverView, type WorldView } from "@llmstealth/render-canvas2d";
import * as THREE from "./vendor/three.module.js";
import { clearSpot, outlineColor, pickLabel, type OverlayKind } from "./overlay-rules.js";
import { pathAhead, type RouteForecast } from "./route-ghost.js";
import { Pool, STEALTH_VFX, VfxLib, fade, plainVfx } from "./vfx.js";
import { ghostLook } from "./ghost-look.js";
import { alertReach, coneMaterial, safeTexture, setConeLook, type ConeLook } from "./cone-look.js";
import { ISO_DEV } from "./dev-toggles.js";
import { safeGrid, type SafeGrid } from "./crouch-safe.js";
import { DynGeo } from "./dyn-geo.js";

type T = any;
// What the view needs from IsoRenderer; structural, so tests never load the renderer and its Vite-only imports.
export interface StealthHost {
  sceneRoot(): T;
  characterNodes(): Map<EntityId, T>;
  addUpdater(fn: (u: { frame: Frame }) => void): () => void;
  setOwnOverlays(on: boolean): void;
  // A tall occluder between the camera and tile (x, y); undefined when the host cannot tell (no set bound).
  occluded?(x: number, y: number): boolean | undefined;
  // Floor metres per CSS px at the current zoom, for lines of a constant screen width.
  metresPerPx?(): number | undefined;
  // The visible outline: a screen-space line round this mesh this frame (set-post.ts); absent, no outline.
  outline?(src: T, color: string): void;
  // Load-time shader warm-up (iso-renderer.ts maybeWarm).
  addWarmer?(name: string, fn: () => { objects?: T[]; skinned?: T[]; plain?: T[]; textures?: T[] } | undefined): void;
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

// ---------- cone geometry (critic 3D round 1 W3: WebGL lines are 1 px, so rims and arcs are flat ribbons) ----------

// Triangles (x, y, z per vertex, not indexed) of a flat band `width` wide centred on the polyline `pts` (x, y pairs).
export function ribbon(pts: readonly number[], width: number, y: number, closed: boolean): number[] {
  const out: number[] = [];
  ribbonInto(out, 0, pts, width, y, closed);
  return out;
}

// Vertices a ribbon of `pts` can take at most, for reserving a buffer.
export const ribbonMaxVerts = (pts: readonly number[], closed: boolean) => (closed ? pts.length / 2 : pts.length / 2 - 1) * 6;

// The same band written into `out` from float `at`; returns the float index after it.
export function ribbonInto(out: { [i: number]: number }, at: number, pts: readonly number[], width: number, y: number, closed: boolean): number {
  const n = pts.length / 2;
  const h = width / 2;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const ax = pts[i * 2]!;
    const ay = pts[i * 2 + 1]!;
    const bx = pts[((i + 1) % n) * 2]!;
    const by = pts[((i + 1) % n) * 2 + 1]!;
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-6) continue;
    // Each piece overshoots by half the width, so corners close without a miter.
    const ux = (bx - ax) / len;
    const uy = (by - ay) / len;
    const nx = -uy * h;
    const ny = ux * h;
    const sx = ax - ux * h;
    const sy = ay - uy * h;
    const ex = bx + ux * h;
    const ey = by + uy * h;
    const v = [sx + nx, y, sy + ny, ex + nx, y, ey + ny, ex - nx, y, ey - ny, sx + nx, y, sy + ny, ex - nx, y, ey - ny, sx - nx, y, sy - ny];
    for (let k = 0; k < 18; k++) out[at++] = v[k]!;
  }
  return at;
}

// The stretches of a cone polygon (eye first, then ray ends) that reach the full range R: walls cut the rest.
export function arcRuns(poly: readonly number[], R: number, tol = 0.02): number[][] {
  const ex = poly[0]!;
  const ey = poly[1]!;
  const runs: number[][] = [];
  let cur: number[] = [];
  for (let i = 2; i < poly.length; i += 2) {
    const x = poly[i]!;
    const y = poly[i + 1]!;
    if (Math.hypot(x - ex, y - ey) >= R - tol) cur.push(x, y);
    else if (cur.length) (cur.length >= 4 && runs.push(cur), (cur = []));
  }
  if (cur.length >= 4) runs.push(cur);
  return runs;
}

// A polyline cut into dash pieces of `dash` length with `gap` between, each a polyline of its own.
export function dashes(pts: readonly number[], dash: number, gap: number): number[][] {
  const out: number[][] = [];
  let on = true;
  let left = dash;
  let cur: number[] = [pts[0]!, pts[1]!];
  for (let i = 2; i < pts.length; i += 2) {
    let ax = pts[i - 2]!;
    let ay = pts[i - 1]!;
    const bx = pts[i]!;
    const by = pts[i + 1]!;
    let len = Math.hypot(bx - ax, by - ay);
    while (len > 1e-9) {
      const step = Math.min(len, left);
      const u = step / len;
      ax += (bx - ax) * u;
      ay += (by - ay) * u;
      len -= step;
      left -= step;
      if (on) cur.push(ax, ay);
      if (left <= 1e-9) {
        if (on && cur.length >= 4) out.push(cur);
        on = !on;
        left = on ? dash : gap;
        cur = on ? [ax, ay] : [];
      }
    }
  }
  if (on && cur.length >= 4) out.push(cur);
  return out;
}

// Chaikin corner cutting on a cone polygon (eye first, then the rim in angle order), the eye and both rim ends kept:
// the ray fan's far arc and the light cut's 1/8-tile steps read as a sawtooth at max zoom (art loop 2, issue 3).
export function smoothCone(poly: readonly number[], passes = 2): number[] {
  const ex = poly[0]!;
  const ey = poly[1]!;
  let rim = poly.slice(2);
  // The light cut moves the reach ray by ray in 1/8-tile steps: average each rim point's distance from the eye over
  // its neighbours (direction kept) so the far edge reads as a curve. Ends stay where the sim put them.
  const n0 = rim.length / 2;
  if (n0 > 4) {
    const d = Array.from({ length: n0 }, (_, i) => Math.hypot(rim[i * 2]! - ex, rim[i * 2 + 1]! - ey));
    const out = rim.slice();
    for (let i = 1; i < n0 - 1; i++) {
      let sum = 0;
      let w = 0;
      for (let k = -2; k <= 2; k++) {
        const j = i + k;
        if (j < 0 || j >= n0) continue;
        const wk = 3 - Math.abs(k);
        sum += d[j]! * wk;
        w += wk;
      }
      const r = d[i]! > 1e-6 ? sum / w / d[i]! : 1;
      out[i * 2] = ex + (rim[i * 2]! - ex) * r;
      out[i * 2 + 1] = ey + (rim[i * 2 + 1]! - ey) * r;
    }
    rim = out;
  }
  for (let p = 0; p < passes; p++) {
    const n = rim.length / 2;
    if (n < 3) break;
    const out = [rim[0]!, rim[1]!];
    for (let i = 0; i < n - 1; i++) {
      const ax = rim[i * 2]!;
      const ay = rim[i * 2 + 1]!;
      const bx = rim[i * 2 + 2]!;
      const by = rim[i * 2 + 3]!;
      out.push(0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by, 0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by);
    }
    out.push(rim[(n - 1) * 2]!, rim[(n - 1) * 2 + 1]!);
    rim = out;
  }
  return [ex, ey, ...rim];
}

// Rays across a cone: at least 48, so the far arc is a curve and not a fan of chords.
export const coneRays = (o: { cosHalf: number; range: number }) => Math.max(48, Math.ceil(Math.acos(Math.min(1, Math.max(-1, o.cosHalf))) * o.range * 12));

// ---------- outlines ----------

const srgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.replace("#", "").padStart(6, "0").slice(i - 1, i + 1), 16) / 255);

export { outlineColor };

// Every role a character node can carry: the warm-up compiles each one's x-ray rim before play.
export const OUTLINE_ROLES = ["player", "guard", "captain", "civilian", "vip", "operator", "drone"] as const;

// The x-ray, drawn only where something is nearer (GreaterDepth), as a fresnel rim plus a sparse 1-in-4 dither.
// MeshNormalMaterial keeps skinning. The visible outline is screen-space now (set-post.ts): the inverted hull it
// replaced had whiskers at mesh seams and a width that grew with zoom.
function rimMaterial(hex: string): T {
  // Opaque with discard: a transparent rim would sort after the bodies and rim their own far side too.
  const m = new THREE.MeshNormalMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false });
  m.onBeforeCompile = (sh: T) => {
    sh.uniforms.uRole = { value: new THREE.Vector3(...srgb(hex)) };
    sh.fragmentShader = sh.fragmentShader
      .replace("uniform float opacity;", "uniform float opacity;\nuniform vec3 uRole;")
      .replace(
        "gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );",
        "float rim = smoothstep( 0.35, 0.8, 1.0 - abs( normalize( normal ).z ) );\n\tbool dither = mod( floor( gl_FragCoord.x ) + floor( gl_FragCoord.y ) * 2.0, 4.0 ) < 1.0;\n\tif ( rim < 0.5 && !dither ) discard;\n\tgl_FragColor = vec4( uRole * ( rim < 0.5 ? 0.8 : 1.0 ), 1.0 );",
      );
  };
  m.customProgramCacheKey = () => `stealth-role-rim-${hex}`;
  return m;
}

interface Outline {
  id: EntityId;
  src: T;
  parts: T[];
  // Skinned parts sit beside their source, so they need its visibility copied each frame.
  sibling: boolean;
  color: string;
}

// Visible all the way up: a model the anim driver hid, or a stand-in body under a forge model, draws nothing.
function shownInScene(o: T): boolean {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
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
  // The sim's crouch rule for one observer (sim-rules.ts crouchSafeTest): true where a crouched player is out of its
  // sight. Undefined: no hatched zone.
  crouchSafe?: (o: ObserverView) => ((x: number, y: number) => boolean) | undefined;
  // Scale for a guard's stage icon (1 at rest), so a stage up pops it.
  pop?: (id: EntityId) => number;
  // Who has a speech bubble up right now: each already carries his one label.
  speaking?: () => Iterable<EntityId>;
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
// Premultiplied fill (cone-look.ts): how much cone colour goes on, and how much of the floor under it goes dark. Loop 2
// (art 3, "hazard tape"): a softer fill that fades out over the far half, so the rim alone marks the reach.
const CONE_TINT = 0.17;
const CONE_DARK = 0.42;
// A cone's crouch-safe zone is re-sampled when its eye moves or turns, at most this often (s), and one cone a frame.
const SAFE_EVERY = 0.12;
// The rim and the dashed range arc in CSS px, one colour (no dark under-band); metres when the host cannot say.
const CONE_RIM_PX = 2;
const CONE_ARC_PX = 1.5;
const CONE_RIM = 0.045;
const DOT_MAX = 600;
const DOT_SPACING = 0.32;
const LEADER_SPACING = 0.16;
// Metres: under this the label, raised 0.9 m, still lands on the player's head on screen.
const LABEL_CLEAR = 3;
// Route tints, one per guard in sight, chosen away from the player green, the cone amber and the role red.
const ROUTE_TINTS = ["#5cc8ff", "#ffd84a", "#ff7ad9", "#b48cff", "#7ef2e0", "#ffffff"];

// A stable tint per guard: by id order, so the same three guards keep their colours while Z is held.
export function routeTints(ids: Iterable<EntityId>): Map<EntityId, string> {
  return new Map([...ids].sort((a, b) => a - b).map((id, i) => [id, ROUTE_TINTS[i % ROUTE_TINTS.length]!]));
}

// With Z held and no known guard in sight there is no path to caption, so the label says why (3D critic round 2).
export function routeLabel(pending: boolean, drawn: number): string {
  if (pending) return "reading routines...";
  return drawn ? "ROUTINE  next 6 s, if nothing changes" : "no guards in view";
}

// The path end nearest the player that is still at least LABEL_CLEAR from him, so the label stays on screen and off his head.
export function labelSpot(ends: readonly { x: number; y: number }[], player: { x: number; y: number } | undefined): { x: number; y: number } | undefined {
  if (!player) return ends[0];
  let best: { x: number; y: number } | undefined;
  let bd = Infinity;
  for (const e of ends) {
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d >= LABEL_CLEAR && d < bd) (bd = d), (best = e);
  }
  return best;
}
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
  last: { figures: EntityId[]; hidden: EntityId[]; cones: EntityId[]; ghosts: number; heard: number; torches: number; routes: number; xray: EntityId[]; safe: [EntityId, number][] } | undefined;
  private xray: EntityId[] = [];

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
      ghost: new Pool(this.group, () => ghostLook(this.vfx.make("ghost.guard.hidden") ?? plainVfx("figure", C("state.hidden", "#8fb4d9"), 0.25), GHOST_PEAK)),
      lkp: pool("marker.last_seen", () => plainVfx("ring", C("state.alert", "#ec5b6f"), 0.85)),
      exit: pool("glow.exit", () => plainVfx("disc", C("exit", "#c8f5d2"), 0.3)),
      crack: pool("light.door_crack", () => plainVfx("disc", C("torch", "#fff3d6"), 0.5)),
      start: new Pool(this.group, () => {
        const g = plainVfx("ring", "#ffffff", 0.95);
        g.scale.set(0.45, 1, 0.45);
        return g;
      }),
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
    r.addWarmer?.("stealth", () => this.warmList());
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
      this.drawCones(view, floor, L.cones, frame.time, r.metresPerPx?.());
      this.drawIcons(view, L.cones, nodes);
      this.drawHeard(L.heard, frame);
      this.drawGhosts(L.ghosts);
      this.drawTorches(view, floor, L.torches);
      this.drawNoise(view, frame);
      this.drawExits(view, floor, frame);
    }
    if (frame.photo) this.clearCones();
    const lkpLabel = !frame.photo && this.drawLastSeen(frame);
    const routes = frame.photo ? undefined : this.opts.routes?.();
    this.busy.length = 0;
    for (const o of L.cones) if (STAGE_ICON[o.stage]) this.busy.push({ x: o.x, y: o.y });
    for (const id of this.opts.speaking?.() ?? []) {
      const e = view.entities.find((v) => v.id === id);
      if (e) this.busy.push({ x: e.x, y: e.y });
    }
    const nRoutes = this.drawRoutes(routes, L.figures, view, lkpLabel);
    for (const p of [...Object.values(this.pools), this.icons]) p.end();
    this.last = { figures: [...L.figures], hidden: [...L.hidden], cones: L.cones.map((o) => o.id), ghosts: L.ghosts.length, heard: L.heard.length, torches: L.torches.length, routes: nRoutes, xray: this.xray, safe: [...this.safe].filter(([, c]) => c.grid).map(([id, c]) => [id, c.grid!.data.reduce((a, v) => a + v, 0)] as [EntityId, number]) };
    (window as unknown as { __isoStealth?: object }).__isoStealth = this.last;
  }

  // ---------- outlines ----------

  private rimMat(hex: string): T {
    let m = this.mats.get(hex);
    if (!m) this.mats.set(hex, (m = rimMaterial(hex)));
    return m;
  }

  // Everything this view can show, made once up front: one of each pooled look (hidden, in the scene, so the scene's
  // own compile covers it), a cone, every stage glyph, and the x-ray rims for the skinned bodies.
  private warmList(): { skinned: T[]; textures: T[] } {
    for (const p of [...Object.values(this.pools), this.icons]) (p.begin(), p.next(), p.end());
    const cm = this.coneMesh(-999);
    cm.fill.material = this.fillMat(-999, { color: "#ffffff", tint: CONE_TINT, dark: CONE_DARK, eye: { x: 0, y: 0 }, range: 5, alertR: 0, alertColor: "#ffffff" });
    this.clearCones();
    this.dropConeLater = -999;
    const art = this.opts.art();
    for (const role of OUTLINE_ROLES) this.rimMat(art.tokens.colors[`role.${role}`] ?? this.color("role.guard", "#d9677a"));
    const textures = Object.values(STAGE_ICON).map((i) => this.glyph(i!.glyph, this.color(i!.color)));
    textures.push(this.lastSeenTex());
    return { skinned: [...this.mats.values()], textures };
  }
  // The warm-up cone is dropped on the first real frame; the materials and program stay with the other cones.
  private dropConeLater: number | undefined;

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
        const parts: T[] = [];
        {
          const mat = this.rimMat(hex);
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
          p.userData.rim = true;
          p.userData.shared = true;
          p.castShadow = p.receiveShadow = false;
          p.frustumCulled = false;
          // The rim draws after the set and before the bodies, so it only shows where the set is nearer.
          p.renderOrder = 1;
          parts.push(p);
        }
        o.renderOrder = 2;
        this.outlines.push({ id, src: o, parts, sibling: skinned, color: outlineColor(hex) });
      });
    }
    this.outlines = this.outlines.filter((o) => {
      const alive = !!o.src.parent && nodes.has(o.id);
      if (!alive) for (const p of o.parts) p.parent?.remove(p);
      return alive;
    });
    const occ = new Map<EntityId, boolean>();
    const occluded = (id: EntityId) => {
      let v = occ.get(id);
      if (v === undefined) {
        const n = nodes.get(id);
        v = !n || (this.r?.occluded?.(n.position.x, n.position.z) ?? true);
        occ.set(id, v);
      }
      return v;
    };
    for (const o of this.outlines) {
      const on = L.figures.has(o.id) || (o.id === PLAYER_VIEW && !L.hidden.has(o.id));
      // A figure fading in or out loses its outline first, like the 2D cone.
      const show = on && (alpha.get(o.id) ?? 1) >= 0.5 && (!o.sibling || o.src.visible);
      // The x-ray rim only behind a tall occluder (critic 3D round 1 B3): its depth test alone also fires behind cut
      // walls and desks, which tinted a plainly visible player.
      for (const p of o.parts) p.visible = ISO_DEV.outline && show && occluded(o.id);
      if (ISO_DEV.outline && show && shownInScene(o.src)) this.r?.outline?.(o.src, o.color);
    }
    this.xray = [...occ].filter(([, v]) => v).map(([id]) => id);
  }

  // ---------- cones and the detection wedge ----------

  // Each cone keeps its own meshes and buffers, rewritten in place every frame (dyn-geo.ts); materials are cached too
  // (fills per cone, bands per opacity), because disposing a material whose program nothing else uses makes Three
  // recompile that shader on the next frame.
  private fillMats = new Map<number, T>();
  private bandMats = new Map<string, T>();
  private coneMeshes = new Map<number, { fill: T; fillGeo: DynGeo; band: T; bandGeo: DynGeo; arc: T; arcGeo: DynGeo }>();
  private clearCones(): void {
    for (const c of this.coneMeshes.values()) c.fill.visible = c.band.visible = c.arc.visible = false;
  }

  private fillMat(id: number, c: ConeLook): T {
    let m = this.fillMats.get(id);
    if (!m) this.fillMats.set(id, (m = coneMaterial(c)));
    else setConeLook(m, c);
    return m;
  }

  private bandMat(opacity: number): T {
    let mat = this.bandMats.get(String(opacity));
    if (!mat) this.bandMats.set(String(opacity), (mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })));
    return mat;
  }

  private coneMesh(id: number): { fill: T; fillGeo: DynGeo; band: T; bandGeo: DynGeo; arc: T; arcGeo: DynGeo } {
    let c = this.coneMeshes.get(id);
    if (c) return c;
    const fillGeo = new DynGeo(false, true);
    const bandGeo = new DynGeo(true, false);
    const arcGeo = new DynGeo(true, false);
    const mk = (g: DynGeo, order: number, mat: T) => {
      const m = new THREE.Mesh(g.reserve(64, 192).geo, mat);
      m.renderOrder = order;
      m.frustumCulled = false;
      this.cones.add(m);
      return m;
    };
    c = { fill: mk(fillGeo, 3, this.bandMat(0.95)), fillGeo, band: mk(bandGeo, 4, this.bandMat(1)), bandGeo, arc: mk(arcGeo, 4, this.bandMat(0.75)), arcGeo };
    this.coneMeshes.set(id, c);
    return c;
  }

  private drawCones(view: WorldView, floorId: number, obs: readonly ObserverView[], now: number, mpp: number | undefined): void {
    this.clearCones();
    if (!obs.length) return this.dropCones(obs);
    const art = this.opts.art();
    const floor = view.map.floors.find((f) => f.id === floorId);
    if (!floor) return;
    const segs = sightSegments(view.map, floor, view.entities, art);
    const player = view.entities.find((e) => e.id === PLAYER_VIEW);
    const budget = { left: 1 };
    for (const o of obs) {
      const raw = conePolygon(o, segs, view.detect?.lightField, { rays: coneRays(o) });
      if (raw.length < 6) continue;
      const poly = smoothCone(raw);
      const n = poly.length / 2;
      const ex = poly[0]!;
      const ey = poly[1]!;
      const key = o.stage === "spotted" ? "cone.alert" : `cone.${o.kind}`;
      const col = this.color(key, this.color("cone.guard", "#e0a24a"));
      const cm = this.coneMesh(o.id);
      const fg = cm.fillGeo.reserve(n, (n - 2) * 3);
      for (let i = 0; i < n; i++) {
        fg.pos[i * 3] = poly[i * 2]!;
        fg.pos[i * 3 + 1] = CONE_Y;
        fg.pos[i * 3 + 2] = poly[i * 2 + 1]!;
      }
      let k = 0;
      for (let i = 1; i < n - 1; i++) (fg.idx![k++] = 0), (fg.idx![k++] = i + 1), (fg.idx![k++] = i);
      fg.commit(k, n);
      const witness = o.kind === "civilian";
      const reach = alertReach(o.meter, { x: ex, y: ey }, player, o.range);
      const alertCol = "#" + this.tmpA.set(this.color("state.suspicious", "#e0a24a")).lerp(this.tmpB.set(this.color("state.alert", "#ec5b6f")), Math.min(1, o.meter) ** 2).getHexString();
      // Critic W3: the old 0.3-0.42 alpha fill washed out on warm lit floors. A civilian stays fainter, a witness and
      // not a hunter (2D A3-4).
      cm.fill.material = this.fillMat(o.id, { color: col, tint: witness ? 0.13 : CONE_TINT, dark: witness ? 0.18 : CONE_DARK, eye: { x: ex, y: ey }, range: o.range, alertR: reach, alertColor: alertCol, safe: witness ? undefined : this.safeFor(o, raw, now, budget) });
      cm.fill.visible = true;
      // One thin line in the stage colour, a constant width on screen.
      const outline = poly.slice(0, n * 2);
      const bg = cm.bandGeo.reserve(ribbonMaxVerts(outline, true));
      const end = ribbonInto(bg.pos, 0, outline, mpp ? CONE_RIM_PX * mpp : CONE_RIM, CONE_Y + 0.006, true);
      this.paint(bg.col!, 0, end, this.tmpA.set(col));
      bg.commit(end / 3, end / 3);
      cm.band.visible = true;
      // The range arc (2D reach line): where the cone could see if it were lit, cut only by walls, so a cone shortened
      // by the dark still shows how far it reaches into light.
      if (!witness) {
        const full = conePolygon(o, segs, undefined, { rays: coneRays(o) });
        const pieces: number[][] = [];
        let verts = 0;
        for (const run of arcRuns(full, o.range)) for (const d of dashes(run, 0.28, 0.16)) (pieces.push(d), (verts += ribbonMaxVerts(d, false)));
        if (verts) {
          const ag = cm.arcGeo.reserve(verts);
          let at = 0;
          for (const d of pieces) at = ribbonInto(ag.pos, at, d, mpp ? CONE_ARC_PX * mpp : CONE_RIM * 0.75, CONE_Y + 0.008, false);
          this.paint(ag.col!, 0, at, this.tmpA.set(col));
          ag.commit(at / 3, at / 3);
          cm.arc.visible = true;
        }
      }
    }
    this.dropCones(obs);
  }

  private busy: { x: number; y: number }[] = [];
  private tmpA = new THREE.Color();
  private tmpB = new THREE.Color();
  private paint(out: Float32Array, from: number, to: number, c: T): void {
    for (let i = from; i < to; i += 3) (out[i] = c.r), (out[i + 1] = c.g), (out[i + 2] = c.b);
  }

  // Cones of observers gone from view free their meshes, materials and crouch-safe textures.
  private dropCones(obs: readonly ObserverView[]): void {
    const live = new Set(obs.map((o) => o.id));
    for (const [id, c] of this.safe) if (!live.has(id)) (c.tex?.dispose(), this.safe.delete(id));
    // The warm-up cone's material stays alive, so the cone program is never released between guards.
    for (const [id, m] of this.fillMats) if (!live.has(id) && id !== this.dropConeLater) (m.dispose(), this.fillMats.delete(id));
    for (const [id, c] of this.coneMeshes) {
      if (live.has(id)) continue;
      for (const m of [c.fill, c.band, c.arc]) this.cones.remove(m);
      c.fillGeo.dispose();
      c.bandGeo.dispose();
      c.arcGeo.dispose();
      this.coneMeshes.delete(id);
    }
  }

  // The hatched zone's grid and texture for one cone, re-sampled from the sim rule when the eye moved or turned.
  private safe = new Map<number, { key: string; at: number; grid?: SafeGrid; tex?: T }>();
  private safeFor(o: ObserverView, poly: readonly number[], now: number, budget: { left: number }): { grid: SafeGrid; tex: T } | undefined {
    const key = `${o.x.toFixed(2)},${o.y.toFixed(2)},${o.rot.toFixed(1)},${poly.length}`;
    let c = this.safe.get(o.id);
    if ((!c || (c.key !== key && now - c.at >= SAFE_EVERY)) && budget.left > 0) {
      budget.left--;
      const test = this.opts.crouchSafe?.(o);
      const grid = test ? safeGrid(poly, test) : undefined;
      c?.tex?.dispose();
      c = { key, at: now, grid, tex: grid ? safeTexture(grid) : undefined };
      this.safe.set(o.id, c);
    }
    return c?.grid && c.tex ? { grid: c.grid, tex: c.tex } : undefined;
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
      // "!" reads at a glance (3D critic round 2: the old 0.5 m icon was lost at game zoom); a stage up pops it.
      const size = (icon.glyph === "!" ? 0.85 : 0.6) * (this.opts.pop?.(o.id) ?? 1);
      s.scale.set(size, size, 1);
      const map = this.glyph(icon.glyph, this.color(icon.color));
      // Only on a real change: needsUpdate re-derives the program key every time it is set.
      if (s.material.map !== map) (s.material.map = map), (s.material.needsUpdate = true);
      const node = nodes.get(o.id);
      // Over the skinned body (1.70 m since the forge rescale) once it replaced the stand-in.
      const top = node?.userData.body && node.userData.body.visible === false ? 2.0 : 1.3;
      const e = view.entities.find((v) => v.id === o.id);
      // Grows upward from where the 0.5 m icon sat, clear of the head.
      s.position.set(e?.x ?? o.x, top + (size - 0.5) / 2, e?.y ?? o.y);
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

  // True when its text label is up.
  private drawLastSeen(frame: Frame): boolean {
    const p = this.opts.lastSeen?.();
    if (!p) return false;
    const o = this.pools.lkp!.next();
    o.position.set(p.x, 0, p.y);
    o.rotation.y = frame.reducedMotion ? 0 : frame.time * 0.8;
    fade(o, 1);
    // The 2D mark carries its name; a bare ring on a 3D floor read as decoration.
    const l = this.icons.next();
    const map = this.lastSeenTex();
    if (l.material.map !== map) (l.material.map = map), (l.material.needsUpdate = true);
    l.scale.set(1.5, 0.375, 1);
    l.position.set(p.x, 0.5, p.y);
    return true;
  }

  private lkpTex: T;
  private lastSeenTex(): T {
    if (this.lkpTex) return this.lkpTex;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const g = c.getContext("2d")!;
    g.font = "800 34px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 8;
    g.strokeStyle = "rgba(11,14,20,0.9)";
    g.strokeText("LAST SEEN", 128, 34);
    g.fillStyle = this.color("state.alert", "#ec5b6f");
    g.fillText("LAST SEEN", 128, 34);
    this.lkpTex = new THREE.CanvasTexture(c);
    this.lkpTex.colorSpace = THREE.SRGBColorSpace;
    return this.lkpTex;
  }

  // ---------- route ghost ----------

  private textLabel(text: string): void {
    if (text === this.labelText) return;
    this.labelText = text;
    // One canvas and texture, redrawn: a new texture per text change was a fresh GPU upload and allocation.
    let t = this.label.material.map;
    if (!t) {
      const cv = document.createElement("canvas");
      cv.width = 1024;
      cv.height = 64;
      t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      this.label.material.map = t;
      this.label.material.needsUpdate = true;
    }
    const c = t.image as HTMLCanvasElement;
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, c.width, c.height);
    g.font = "700 30px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 6;
    g.strokeStyle = "rgba(11,14,20,0.9)";
    g.strokeText(text, 512, 32);
    g.fillStyle = "#e9eef5";
    g.fillText(text, 512, 32);
    t.needsUpdate = true;
    this.label.scale.set(6, 0.375, 1);
  }

  // Dotted floor paths of the known guards' next seconds of routine, each in its guard's own tint (critic W5): a ring
  // at his feet, a leader from him to where the path picks up, and a facing tick at its end.
  private drawRoutes(routes: ReturnType<NonNullable<StealthOptions["routes"]>>, figures: ReadonlySet<EntityId>, view: WorldView, lkpLabel = false): number {
    this.dots.count = 0;
    this.label.visible = false;
    if (!routes) return 0;
    const player = view.entities.find((e) => e.id === PLAYER_VIEW);
    const f = routes.forecast;
    const ends: { x: number; y: number }[] = [];
    let drawn = 0;
    if (f) {
      const m = new THREE.Matrix4();
      const col = new THREE.Color();
      const span = Math.max(1, f.toTick - f.fromTick);
      const tints = routeTints([...f.paths.keys()].filter((id) => figures.has(id)));
      const put = (x: number, y: number, c: T) => {
        m.makeTranslation(x, 0.05, y);
        this.dots.setMatrixAt(this.dots.count, m);
        this.dots.setColorAt(this.dots.count, c);
        this.dots.count++;
      };
      for (const [id, path] of f.paths) {
        // Owner rule 1: a guard who went out of sight since the forecast drops out of it too.
        const tint = tints.get(id);
        if (!tint) continue;
        const ahead = pathAhead(path, routes.tick);
        if (ahead.length < 2) continue;
        drawn++;
        const guard = view.entities.find((e) => e.id === id);
        if (guard) {
          const ring = this.pools.start!.next();
          ring.position.set(guard.x, 0.045, guard.y);
          for (const mt of ring.userData.mats) mt.color.set(tint);
          // The leader: the forecast was made a moment ago, so the guard has moved on from its first sample.
          const a = ahead[0]!;
          const d = Math.hypot(a.x - guard.x, a.y - guard.y);
          for (let t = LEADER_SPACING; t < d && this.dots.count < DOT_MAX; t += LEADER_SPACING) put(guard.x + ((a.x - guard.x) * t) / d, guard.y + ((a.y - guard.y) * t) / d, col.set(tint).multiplyScalar(1.3));
        }
        let carry = 0;
        for (let i = 1; i < ahead.length && this.dots.count < DOT_MAX; i++) {
          const a = ahead[i - 1]!;
          const b = ahead[i]!;
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          let t = DOT_SPACING - carry;
          while (t <= len && this.dots.count < DOT_MAX) {
            const u = t / len;
            const tick = a.tick + (b.tick - a.tick) * u;
            // Brighter near now, fainter toward the end of the forecast.
            put(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, col.set(tint).multiplyScalar(1.3 - 0.7 * ((tick - f.fromTick) / span)));
            t += DOT_SPACING;
          }
          carry = len - (t - DOT_SPACING);
        }
        const end = ahead[ahead.length - 1]!;
        ends.push(end);
        const tk = this.pools.tick!.next();
        tk.material.color.set(tint);
        tk.position.set(end.x, 0.06, end.y);
        tk.rotation.y = modelYaw(end.rot);
      }
    }
    this.dots.instanceMatrix.needsUpdate = true;
    if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
    // One label, at a path's end away from the player, never over his head (critic W5), nor on a guard who already
    // shows a stage icon or speech (one label per entity).
    const near = player ? ends.filter((e) => Math.hypot(e.x - player.x, e.y - player.y) >= LABEL_CLEAR).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y)) : ends;
    const first = labelSpot(ends, player);
    const at = clearSpot([...(first ? [first] : []), ...near, ...(player ? [{ x: player.x + 1.2, y: player.y + 1.2 }] : [])], this.busy);
    const cands: { kind: OverlayKind }[] = [{ kind: "route" }];
    if (lkpLabel) cands.push({ kind: "lastSeen" });
    if (at && pickLabel(cands)?.kind === "route") {
      this.textLabel(routeLabel(routes.pending, drawn));
      this.label.position.set(at.x, 0.9, at.y);
      this.label.visible = true;
    }
    return drawn;
  }
}
