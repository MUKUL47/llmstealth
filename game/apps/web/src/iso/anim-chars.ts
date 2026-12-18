import * as THREE from "./vendor/three.module.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { clone as cloneSkinned } from "./vendor/SkeletonUtils.js";
import type { EntityId } from "@llmstealth/core";
import type { EntityView } from "@llmstealth/render-api";
import { AnimDriver, modelYaw, tablesFromManifest, type AnimCommand, type AnimFlags, type AnimRole, type AnimTables } from "./anim-driver.js";
import { animInputFromView } from "./anim-view.js";
import type { IsoRenderer } from "./iso-renderer.js";
import { liftBody } from "./light-mask.js";

type T = any;
type Json = any;

// Forge character per game role; captains, VIPs and operators reuse the nearest body until the forge has their own.
const BODY: Record<AnimRole, string> = { player: "player.basic", guard: "guard.basic", civilian: "civilian.basic" };
const ROLE_OF: Record<string, AnimRole | undefined> = { player: "player", guard: "guard", captain: "guard", civilian: "civilian", vip: "civilian", operator: "civilian" };
const OVERLAY_FADE = 0.2;
// The player answers the keys (loop 1, gameplay critic 2 and 3): 180 degrees lands in about 0.13 s after the sim
// facing, a standing turn steps round within 0.35 s, and a stop settles within 0.4 s. Guards keep the manifest's
// deliberate rates.
const PLAYER_DRIVER = { turnRateDegS: 1440, turnClipMaxS: 0.2, turnClipMinDeg: 80, stopClipMaxS: 0.4, stopMinTiles: 0.5 };

interface Body {
  scene: T;
  tables: AnimTables;
}

interface Instance {
  node: T;
  model: T;
  mixer: T;
  driver: AnimDriver;
  mats: T[];
  base: { action: T; key: string; rate: number } | null;
  overlays: Map<string, T>;
  serial: number;
  role: AnimRole;
  last?: AnimCommand;
  state?: string;
}

export interface CharacterAnimOptions {
  // Flags the render view does not carry (caught, peek, listen, hiding in a container), per entity.
  extra?: (id: EntityId, role: AnimRole) => AnimFlags;
}

// Skinned forge characters on every character node the iso renderer places, each with its own AnimationMixer and
// AnimDriver; clips are shared from the rig's library glbs.
export class CharacterAnimation {
  private bodies = new Map<AnimRole, Body>();
  private clips = new Map<string, T>();
  private masks = new Map<string, string[]>();
  private masked = new Map<string, T>();
  private inst = new Map<EntityId, Instance>();
  private remove: (() => void) | null = null;
  private lastTime: number | undefined;
  ready = false;

  constructor(
    private readonly base: string,
    private readonly opts: CharacterAnimOptions = {},
  ) {}

  async attach(r: IsoRenderer): Promise<void> {
    const manifest: Json = await fetch(new URL("manifest.json", this.base)).then((res) => res.json());
    const loader = new GLTFLoader();
    const glb = (file: string) => fetch(new URL(file, this.base)).then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`${file} ${res.status}`)))).then((b) => loader.parseAsync(b, ""));
    const rigs = new Set<string>();
    await Promise.all(
      (Object.entries(BODY) as [AnimRole, string][]).map(async ([role, id]) => {
        const ch = (manifest.characters ?? []).find((c: Json) => c.id === id);
        if (!ch) return;
        rigs.add(ch.rig);
        const g = await glb(ch.file);
        this.bodies.set(role, { scene: g.scene, tables: tablesFromManifest(manifest, id) });
      }),
    );
    const libs = (manifest.animationLibraries ?? []).filter((l: Json) => rigs.has(l.rig));
    for (const l of libs) for (const c of l.clips ?? []) if (c.mask) this.masks.set(c.name, c.mask);
    for (const g of await Promise.all(libs.map((l: Json) => glb(l.file)))) {
      for (const clip of g.animations as T[]) {
        // The sim owns where a body stands: root travel (stops, strikes, hide steps) would pull the mesh off its
        // sim spot. Root yaw stays, so turn clips still show the turn.
        clip.tracks = clip.tracks.filter((t: T) => t.name !== "root.position");
        this.clips.set(clip.name, clip);
      }
    }
    this.ready = this.bodies.size > 0;
    // One body per role, patched exactly as a live one, for the load-time shader warm-up: a guard first seen mid-play
    // must not compile his materials then.
    let warm: T[] | undefined;
    // Both variants: Three compiles a fading (transparent) body as a separate program.
    r.addWarmer("chars", () => ({
      objects: (warm ??= [false, true].flatMap((fading) =>
        [...this.bodies.keys()].map((role) => {
          const b = this.body(r, role)!;
          for (const m of b.mats) m.transparent = fading;
          return b.model;
        }),
      )),
    }));
    // For automated checks: what each character plays right now.
    (window as unknown as { __isoAnim?: () => unknown }).__isoAnim = () => [...this.inst].map(([id, i]) => ({ id, role: i.role, clip: i.last?.clip, rate: i.last?.rate, gait: i.last?.gait, overlays: i.last?.overlays, state: i.state }));
    this.remove = r.addUpdater(({ dt, time, frame }) => {
      const posDt = this.lastTime === undefined ? dt : Math.max(0, time - this.lastTime);
      this.lastTime = time;
      this.update(r, frame.view.entities, dt, posDt);
    });
  }

  dispose(): void {
    this.remove?.();
    for (const [id, i] of this.inst) this.drop(id, i);
  }

  private baseClip(name: string, overlays: string[]): T | undefined {
    const clip = this.clips.get(name);
    if (!clip || !overlays.length) return clip;
    const key = `${name}|${overlays.join(",")}`;
    let m = this.masked.get(key);
    if (!m) {
      const mask = new Set(overlays.flatMap((o) => this.masks.get(o) ?? []));
      m = new THREE.AnimationClip(`${name}-masked`, clip.duration, clip.tracks.filter((t: T) => !mask.has(t.name.split(".")[0])));
      this.masked.set(key, m);
    }
    return m;
  }

  private make(r: IsoRenderer, node: T, role: AnimRole): Instance | undefined {
    const b = this.body(r, role);
    if (!b) return undefined;
    const { model, mats, body } = b;
    node.add(model);
    if (node.userData.body) node.userData.body.visible = false;
    return { node, model, mixer: new THREE.AnimationMixer(model), driver: new AnimDriver(body.tables, role, role === "player" ? PLAYER_DRIVER : {}), mats, base: null, overlays: new Map(), serial: -1, role };
  }

  private body(r: IsoRenderer, role: AnimRole): { model: T; mats: T[]; body: Body } | undefined {
    const body = this.bodies.get(role);
    if (!body) return undefined;
    const model = cloneSkinned(body.scene);
    const mats: T[] = [];
    model.traverse((o: T) => {
      if (!o.isMesh) return;
      // Own copies, so a fading guard does not fade every guard.
      o.material = o.material.clone();
      // The lift is applied after the clone: clone() drops onBeforeCompile. Emissive slots (the torch lens) keep
      // their own glow.
      if (o.isSkinnedMesh && o.material.emissive?.getHex() === 0) liftBody(o.material);
      r.litMaterial(o.material);
      mats.push(o.material);
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    });
    return { model, mats, body };
  }

  private drop(id: EntityId, i: Instance): void {
    i.mixer.stopAllAction();
    i.node.remove(i.model);
    if (i.node.userData.body) i.node.userData.body.visible = true;
    this.inst.delete(id);
  }

  private update(r: IsoRenderer, entities: readonly EntityView[], dt: number, posDt: number): void {
    if (!this.ready) return;
    const nodes = r.characterNodes();
    for (const [id, i] of this.inst) if (nodes.get(id) !== i.node) this.drop(id, i);
    const carrying = entities.some((e) => e.carrier);
    for (const [id, node] of nodes) {
      const role = ROLE_OF[node.userData.role as string];
      const e = entities.find((v) => v.id === id);
      if (!role || !e) continue;
      let i = this.inst.get(id);
      if (!i) {
        i = this.make(r, node, role);
        if (!i) continue;
        this.inst.set(id, i);
      }
      // The node may have been placed before the updater ran; the stand-in stays hidden either way.
      if (node.userData.body) node.userData.body.visible = false;
      const cmd = i.driver.update(animInputFromView(e, role === "player" && carrying, this.opts.extra?.(id, role)), dt, posDt);
      i.last = cmd;
      i.state = e.state;
      this.apply(i, cmd, dt);
      // The node turns to the sim facing; the model adds the driver's eased facing on top of it.
      i.model.rotation.y = modelYaw(cmd.facingDeg) - node.rotation.y;
      i.model.visible = cmd.visible;
      const alpha = e.alpha ?? 1;
      for (const m of i.mats) {
        m.transparent = alpha < 0.999;
        m.opacity = alpha;
      }
    }
  }

  private apply(i: Instance, cmd: AnimCommand, dt: number): void {
    const key = `${cmd.clip}|${cmd.overlays.join(",")}`;
    const restart = cmd.serial !== i.serial;
    if (restart || !i.base || i.base.key !== key) {
      const clip = this.baseClip(cmd.clip, cmd.overlays);
      if (clip) {
        const next = i.mixer.clipAction(clip);
        const prev = i.base?.action;
        const fade = restart ? cmd.fade : OVERLAY_FADE;
        next.reset();
        next.setLoop(cmd.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
        next.clampWhenFinished = true;
        next.play();
        if (prev && prev !== next) {
          if (fade > 0) {
            prev.timeScale = i.base!.rate;
            prev.crossFadeTo(next, fade, false);
          } else prev.stop();
        }
        i.base = { action: next, key, rate: cmd.rate };
      }
      i.serial = cmd.serial;
    }
    if (i.base) {
      // The driver owns clip time; the mixer only runs the cross-fade weights.
      i.base.action.timeScale = 0;
      i.base.action.time = cmd.time;
      i.base.rate = cmd.rate;
    }
    const want = new Set(cmd.overlays.filter((o) => this.clips.has(o)));
    for (const [name, a] of i.overlays) {
      if (want.has(name)) continue;
      a.fadeOut(OVERLAY_FADE);
      i.overlays.delete(name);
    }
    for (const name of want) {
      if (i.overlays.has(name)) continue;
      const a = i.mixer.clipAction(this.clips.get(name));
      a.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(OVERLAY_FADE).play();
      i.overlays.set(name, a);
    }
    i.mixer.update(dt);
  }
}
