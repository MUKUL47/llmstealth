import type { EntityId } from "@llmstealth/core";
import { interactClass, placeLabels, type ArtPack, type EntityView, type Frame, type IconDef, type LabelSpot, type WorldView } from "@llmstealth/render-canvas2d";
import type { FloorData } from "@llmstealth/schema";
import * as THREE from "./vendor/three.module.js";
import { ROOM_NAME, badgeShown, outlineColor, roomNameAlpha } from "./overlay-rules.js";

type T = any;

// The 2D map information the iso view lost (critic 3D round 1, W4): room names on the floor, the class badge over
// usable things, and a padlock over locked doors.
export interface InfoHost {
  sceneRoot(): T;
  addUpdater(fn: (u: { frame: Frame }) => void): () => void;
  // The follow camera's wheel zoom, 1 (overview) to 2.6.
  zoom(): number;
  // Top of the entity's drawn model in metres, when the host knows it.
  topOf?(id: EntityId): number | undefined;
  // Outlines an entity's drawn meshes this frame (screen-space, set-post.ts).
  outlineEntity?(id: EntityId, color: string): void;
  addWarmer?(name: string, fn: () => { textures?: T[] } | undefined): void;
}

export interface MapInfoOptions {
  // The plan view (Tab) shows every badge, not only the near ones.
  planView?: () => boolean;
}

// ---------- pure parts (tested) ----------

export interface LockBadge {
  id: EntityId;
  x: number;
  y: number;
}

// A padlock only on a shut locked door, as the 2D drawDoor does; an open locked door no longer stops anyone.
export function lockBadges(view: WorldView, art: ArtPack, floor: number): LockBadge[] {
  const out: LockBadge[] = [];
  for (const e of view.entities) {
    if (e.floor !== floor || !e.edge || !e.locked || e.active === false) continue;
    if (art.entries.get(e.sprite ?? "")?.category !== "structure") continue;
    out.push({ id: e.id, x: e.x, y: e.y });
  }
  return out;
}

export interface ItemBadge {
  id: EntityId;
  x: number;
  y: number;
  badge: string;
  color: string;
  alpha: number;
}

// Same class rules as the 2D drawBadge: thrown coins glint instead, and the current objective already has its pin.
export function itemBadges(view: WorldView, art: ArtPack, floor: number): ItemBadge[] {
  const mission = view.mission;
  const out: ItemBadge[] = [];
  for (const e of view.entities) {
    if (e.floor !== floor || e.disabled) continue;
    const entry = e.sprite ? art.entries.get(e.sprite) : undefined;
    if (!entry && !mission) continue;
    if (entry?.category === "character" || entry?.tags.includes("editor-only") || entry?.tags.includes("throwable")) continue;
    const cls = interactClass(art, entry, e.id, mission);
    if (!cls?.badge || cls.emphasis.badgeAlpha <= 0) continue;
    if (cls.badge === "objective" && mission?.current?.includes(e.id)) continue;
    // The 2D quiet alpha (0.55) sits on a flat plan; floating over a 3D scene it needs more to read.
    out.push({ id: e.id, x: e.x, y: e.y, badge: cls.badge, color: cls.color, alpha: Math.max(0.8, cls.emphasis.badgeAlpha) });
  }
  return out;
}

// Room names read at overview zoom and step back as the camera closes in, where they would cover the play.
export function labelAlpha(zoom: number): number {
  const k = Math.min(1, Math.max(0, (zoom - 1) / 1.4));
  return 0.9 - 0.65 * k;
}

export interface FloorLabel extends LabelSpot {
  size: number;
}

// The 2D stencil placement at a 3D-readable size, falling back to the 2D size where a room is too small for it.
export function floorLabels(floor: Readonly<FloorData>, entities: readonly Readonly<EntityView>[], art: ArtPack, size: number): FloorLabel[] {
  const solid = floor.blocks.map((b) => [b.x, b.y, b.w, b.h] as [number, number, number, number]);
  // The 2D inset puts a name by the room's south edge, which is the camera side here: the cut wall and the desks in
  // front hide it. Asking for the north edge puts it in front of the tall back wall instead.
  const at = (s: number) => placeLabels(floor, entities, { ...art, tokens: { ...art.tokens, label: { ...art.tokens.label, size: s, inset: [art.tokens.label.inset[0], NORTH] } } } as ArtPack, solid);
  const big = at(size).map((l) => ({ ...l, size }));
  const small = art.tokens.label.size;
  const have = new Set(big.map((l) => l.text));
  return [...big, ...at(small).filter((l) => !have.has(l.text)).map((l) => ({ ...l, size: small }))];
}

// Room names (upper case, " (n)" dropped) holding any of the given points: the objective's room is drawn bright.
export function roomsHolding(floor: Readonly<FloorData>, pts: readonly { x: number; y: number }[]): Set<string> {
  const names = new Set<string>();
  const inside = (r: { x: number; y: number; w: number; h: number }) => pts.some((p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  const clean = (n: string) => n.replace(/\s*\([^)]*\)\s*$/, "").trim().toUpperCase();
  if (floor.zones?.length) {
    for (const z of floor.zones) if (z.rects.some(inside)) names.add(clean(z.name ?? z.id));
  } else for (const r of floor.rooms) if (r.label && inside(r.rect)) names.add(clean(r.label));
  return names;
}

// ---------- the view ----------

const LABEL_SIZE = ROOM_NAME.size;
const NORTH = 1e3;
const LABEL_Y = 0.03;
const BADGE_M = 0.46;
const LOCK_Y = 1.45;
const ITEM_GAP = 0.45;
const ITEM_DEFAULT_TOP = 0.9;

export class MapInfoView {
  readonly group: T = new THREE.Group();
  private remove: (() => void) | undefined;
  private host: InfoHost | undefined;
  private labels: { map: unknown; floor: number; meshes: { mesh: T; text: string }[] } | undefined;
  private tex = new Map<string, T>();
  private sprites = new Map<string, T>();
  private seen = new Set<string>();
  last: { labels: string[]; items: { id: EntityId; badge: string }[]; locks: LockBadge[]; labelAlpha: number } | undefined;

  constructor(
    private readonly art: () => ArtPack,
    private readonly opts: MapInfoOptions = {},
  ) {
    this.group.name = "map-info";
  }

  attach(h: InfoHost): this {
    this.host = h;
    h.sceneRoot().add(this.group);
    this.remove = h.addUpdater(({ frame }) => this.update(frame));
    // Every badge texture the level can show, made and uploaded before play: a badge first shown mid-play cost an upload.
    h.addWarmer?.("map-info", () => {
      const frame = this.lastFrame;
      if (!frame) return undefined;
      const art = this.art();
      const floorId = frame.view.floor ?? frame.view.map.floors[0]?.id ?? 0;
      const textures = itemBadges(frame.view, art, floorId).map((b) => this.texture(`${b.badge}|${b.color}`, () => this.badgeTex(art, b.badge, b.color)));
      textures.push(this.texture("lock", () => this.lockTex()));
      return { textures };
    });
    return this;
  }
  private lastFrame: Frame | undefined;

  private texture(key: string, make: () => T): T {
    let t = this.tex.get(key);
    if (!t) this.tex.set(key, (t = make()));
    return t;
  }

  dispose(): void {
    this.remove?.();
    this.host?.sceneRoot().remove(this.group);
    for (const t of this.tex.values()) t.dispose();
  }

  private color(key: string, fallback: string): string {
    return this.art().tokens.colors[key] ?? fallback;
  }

  private update(frame: Frame): void {
    const view = frame.view;
    const floorId = view.floor ?? view.map.floors[0]?.id ?? 0;
    const floor = view.map.floors.find((f) => f.id === floorId);
    this.group.visible = !frame.photo && !!floor;
    if (!floor || frame.photo) return;
    const art = this.art();
    this.lastFrame = frame;
    this.seen.clear();
    const la = labelAlpha(this.host?.zoom() ?? 1);
    const player = view.entities.find((e) => e.id === -1);
    this.drawLabels(view, floor, art, la, player);
    // Badges only near the player (or all on Tab): a ring on every usable thing was half the clutter.
    const plan = this.opts.planView?.() ?? false;
    const near = (p: { x: number; y: number }) => badgeShown(player ? Math.hypot(p.x - player.x, p.y - player.y) : 1, plan);
    const items = itemBadges(view, art, floorId).filter(near);
    for (const b of items) {
      const s = this.sprite(`item:${b.id}`, `${b.badge}|${b.color}`, () => this.badgeTex(art, b.badge, b.color));
      s.position.set(b.x, (this.host?.topOf?.(b.id) ?? ITEM_DEFAULT_TOP) + ITEM_GAP, b.y);
      s.material.opacity = b.alpha;
      // The near interactable is outlined in its class colour, like the characters in theirs.
      this.host?.outlineEntity?.(b.id, outlineColor(this.color(b.color, "#fbf8f0")));
    }
    const locks = lockBadges(view, art, floorId).filter(near);
    for (const l of locks) {
      const s = this.sprite(`lock:${l.id}`, "lock", () => this.lockTex());
      s.position.set(l.x, LOCK_Y, l.y);
    }
    for (const [k, s] of this.sprites) s.visible = this.seen.has(k);
    this.last = { labels: this.labels?.meshes.map((m) => m.text) ?? [], items: items.map((b) => ({ id: b.id, badge: b.badge })), locks, labelAlpha: la };
    (window as unknown as { __isoInfo?: object }).__isoInfo = this.last;
  }

  // ---------- floor labels ----------

  private drawLabels(view: WorldView, floor: Readonly<FloorData>, art: ArtPack, alpha: number, player: { x: number; y: number } | undefined): void {
    if (this.labels?.floor !== floor.id || this.labels.map !== view.map) {
      for (const m of this.labels?.meshes ?? []) (this.group.remove(m.mesh), m.mesh.geometry.dispose(), m.mesh.material.map?.dispose(), m.mesh.material.dispose());
      const meshes = floorLabels(floor, view.entities, art, LABEL_SIZE).map((l) => ({ mesh: this.labelMesh(l), text: l.text }));
      for (const m of meshes) this.group.add(m.mesh);
      this.labels = { map: view.map, floor: floor.id, meshes };
    }
    const cur = new Set(view.mission?.current ?? []);
    const hot = roomsHolding(floor, view.entities.filter((e) => cur.has(e.id)));
    const here = player ? roomsHolding(floor, [player]) : new Set<string>();
    // Faint floor paint that steps back further as the camera closes in (labelAlpha is 0.9 at overview).
    const zoomK = alpha / 0.9;
    for (const { mesh, text } of this.labels.meshes) {
      const a = roomNameAlpha(text, here, hot) * zoomK;
      mesh.visible = a > 0.01;
      mesh.material.opacity = a;
      mesh.material.color.set(hot.has(text) ? "#ffffff" : this.color("hud.textDim", "#a1adc2"));
    }
  }

  private labelMesh(l: FloorLabel): T {
    const PX = 96;
    const c = document.createElement("canvas");
    const g = c.getContext("2d")!;
    const font = `800 ${PX * 0.8}px system-ui, sans-serif`;
    g.font = font;
    const w = Math.ceil(g.measureText(l.text).width) + 16;
    c.width = w;
    c.height = PX;
    g.font = font;
    g.textBaseline = "bottom";
    // White text, tinted per frame through the material colour (objective room bright, others dim).
    g.fillStyle = "#ffffff";
    g.fillText(l.text, 8, PX - 6);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    const mw = (w / PX) * l.size;
    const geo = new THREE.PlaneGeometry(mw, l.size).rotateX(-Math.PI / 2);
    // Bottom-left anchor as in 2D: the plane's -z edge is the text's top.
    geo.translate(mw / 2, 0, -l.size / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(l.x, LABEL_Y, l.y);
    // Under cones and props: painted on the floor, so a desk standing on it hides it.
    m.renderOrder = 2;
    return m;
  }

  // ---------- badges ----------

  private sprite(key: string, texKey: string, make: () => T): T {
    this.seen.add(key);
    let s = this.sprites.get(key);
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      s.scale.set(BADGE_M, BADGE_M, 1);
      s.renderOrder = 6;
      this.sprites.set(key, s);
      this.group.add(s);
    }
    if (s.userData.texKey !== texKey) {
      const t = this.texture(texKey, make);
      s.material.map = t;
      s.material.needsUpdate = true;
      s.userData.texKey = texKey;
    }
    return s;
  }

  // The pack's own badge shape (tokens.interactive.badge) on its plate, drawn by the pack drawer, so 2D and 3D match.
  private badgeTex(art: ArtPack, badge: string, colorKey: string): T {
    const B = (art.tokens.interactive as { badge?: { r: number; plate: string; plateAlpha?: number; shapes: Record<string, unknown[]> } } | undefined)?.badge;
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const col = this.color(colorKey, "#fbf8f0");
    g.fillStyle = "rgba(11,14,20,0.88)";
    g.beginPath();
    g.arc(64, 64, 58, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = col;
    g.stroke();
    const shape = B?.shapes[badge];
    if (shape && art.drawer) {
      const sub = (v: unknown): unknown => (v === "$c" ? colorKey : Array.isArray(v) ? v.map(sub) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sub(x)])) : v);
      const icon: IconDef = { id: `badge.${badge}`, label: "", category: "fx", tags: [], size: [0.3, 0.3], prims: shape.map(sub) } as unknown as IconDef;
      g.save();
      g.translate(64, 64);
      // The badge prims fill the plate radius B.r in tiles; scale that to the disc inside the ring.
      const k = 50 / (B?.r ?? 0.15);
      g.scale(k, k);
      art.drawer.drawIcon(g, icon, art, { x: 0, y: 0, rot: 0 });
      g.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // The 2D padlock (draw.ts padlock), larger, on a dark disc so it reads over any floor or wall.
  private lockTex(): T {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const col = this.color("interactive.locked", "#c95ce8");
    g.fillStyle = "rgba(11,14,20,0.88)";
    g.beginPath();
    g.arc(64, 64, 58, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = col;
    g.stroke();
    g.lineWidth = 11;
    g.beginPath();
    g.arc(64, 56, 20, Math.PI, 0);
    g.lineTo(84, 64);
    g.moveTo(44, 64);
    g.lineTo(44, 56);
    g.stroke();
    g.fillStyle = col;
    g.beginPath();
    g.roundRect(34, 60, 60, 42, 8);
    g.fill();
    g.fillStyle = "rgba(11,14,20,0.95)";
    g.beginPath();
    g.arc(64, 78, 6, 0, Math.PI * 2);
    g.fill();
    g.fillRect(61, 80, 6, 12);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
}
