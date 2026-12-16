import { LightFieldCache, Occupancy, attachSenses, detectView, bindLookup, circleHitsBox, edgeBox, bindOccupancy, bootContent, entityView, headingOf, boxesFor, moveCircle, quantizeStick, stepAlong, stepVector, tileToUnits, unitsToTile, viewInfoOf, type Boot, type DetectionConfig, type ViewInfo } from "@llmstealth/client";
import { DEFAULT_PROFILE, parseInstallConfig, resolveProfile, profileFromJson } from "@llmstealth/plugins";
import { parseMap, type MapData } from "@llmstealth/schema";
import pluginsJson from "../../../config/plugins.json?raw";
import testMapJson from "../../../maps/test-map.json?raw";
import harbourJson from "../../../maps/harbour-4.json?raw";
import detectionJson from "../../../../content/design/detection.json?raw";

import { CameraRig, Canvas2DRenderer, fitZoom, type Canvas2DOverlay, type EntityView } from "@llmstealth/render-canvas2d";
import { loadArtPack } from "./art.js";

const art = loadArtPack();
const tokens = art.tokens;

const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const q = new URLSearchParams(location.search);
const $ = (id: string) => document.getElementById(id)!;

// harbour-4 (the feel target as an engine map) by default; ?map=test is the Chapter 3 test map plus tables and a few
// extra objects, so every asset of that chapter is on screen.
const useTest = q.get("map") === "test";
const testMap = parseMap(JSON.parse(testMapJson));
const extras = [
  ["desk-a", "table", 8, 6, 0, {}], ["desk-b", "table", 18, 6, 0, { "furniture.height": 1.1 }], ["desk-c", "table", 28, 12, 90, {}], ["desk-d", "table", 8, 15, 0, { "solid.active": false }],
  ["crate-row-1", "table", 48, 6, 0, {}], ["crate-row-2", "table", 60, 14, 0, {}], ["crate-row-3", "table", 54, 14, 90, {}],
  ["lounge-a", "table", 8, 36, 0, {}], ["lounge-b", "table", 8, 44, 90, {}], ["bench-a", "table", 36, 38, 0, { "furniture.height": 0.5 }], ["bench-b", "table", 46, 44, 0, {}],
  ["vault-a", "table", 62, 36, 0, {}], ["vault-b", "table", 72, 44, 90, { "solid.active": false }],
  ["keycard-office", "keycard.basic", 14, 18, 0, {}], ["cabinet-storage", "cabinet.hide", 76, 3, 0, {}],
  ["civilian-lounge", "civilian.basic", 20, 40, 0, {}],
] as const;
const demoMap: MapData = useTest
  ? {
      ...testMap,
      floors: testMap.floors.map((f) => ({
        ...f,
        entities: [...(f.entities ?? []), ...extras.map(([id, asset, x, y, rot, overrides]) => ({ id, asset, at: { x, y }, rot, ...(Object.keys(overrides).length ? { overrides } : {}) }))],
      })),
    }
  : parseMap(JSON.parse(harbourJson));
const mapEntities = demoMap.floors.flatMap((f) => f.entities ?? []);

type Custom = { kind: "profile"; name: string } | { kind: "list"; ids: string[] };
const listParam = q.get("plugins");
const custom: Custom = listParam !== null ? { kind: "list", ids: listParam.split(",").filter(Boolean) } : { kind: "profile", name: q.get("profile") ?? DEFAULT_PROFILE };
const profile = custom.kind === "list"
  ? (() => {
      const c = parseInstallConfig({ profiles: { custom: custom.ids } });
      return c.ok ? resolveProfile(c.config, "custom") : c;
    })()
  : profileFromJson(pluginsJson, custom.name);
const profileLabel = custom.kind === "list" ? `custom list (?plugins=${custom.ids.join(",")})` : custom.name;
const profileNames = Object.keys((JSON.parse(pluginsJson) as { profiles: Record<string, unknown> }).profiles);

const plugins = profile.ok ? profile.plugins : [];
const boot: Boot = bootContent(demoMap as never, plugins);
const SolidType = boot.world.componentType("solid");
// Walls always block; tables block only when the profile spawned them.
// The grid needs the solid component, which the minimal profile does not install, so that case gets walls only.
const occupancy = boot.world.componentType("solid") ? bindOccupancy(boot.world, demoMap) : new Occupancy(demoMap);

const Transform = boot.world.componentType("transform")!;

// Until NPCs are integrated the demo runs the senses vision system itself: guards get an observer from
// detection.json and the player becomes a world entity the system can see.
const detection = JSON.parse(detectionJson) as DetectionConfig;
const RoleType = boot.world.componentType("role");
const senses = boot.failed || !RoleType ? undefined : attachSenses(boot.world, detection);
const ObserverType = boot.world.componentType("observer");
let playerEntity: number | undefined;
if (senses && RoleType && ObserverType) {
  for (const id of boot.entities) {
    const kind = (boot.world.get(id, RoleType) as { kind: string } | undefined)?.kind;
    if (kind !== "guard" && kind !== "captain") continue;
    const o = detection.observers[kind];
    boot.world.add(id, ObserverType, { kind, cosHalf: o.cosHalf, range: o.rangeUnits, active: true });
  }
  playerEntity = boot.world.create();
  boot.world.add(playerEntity, Transform, { x: 0, y: 0, floor: demoMap.floors[0]!.id, rot: 0 });
  boot.world.add(playerEntity, RoleType, { kind: "player" });
}
const lightField = new LightFieldCache();
let senseTick = 0;
interface Placed { id: number; mapId: string; x: number; y: number; rot: number; asset: string; idx: number; cx: number; cy: number }
const lookup = boot.failed ? undefined : bindLookup(boot.world, {
  index: boot.index,
  assetTags: new Map(boot.entities.map((id, i) => [id, boot.registry!.get(mapEntities[i]!.asset)!.tags])),
});
// Asset facts per entity, looked up once; positions and door state are read live every frame through entityView.
const infos: ViewInfo[] = boot.entities.map((_, i) => viewInfoOf(boot.registry?.get(mapEntities[i]!.asset), (id) => art.icons.has(id)));
const placed: Placed[] = boot.entities.map((id, idx) => {
  const t = boot.world.get(id, Transform) as { x: number; y: number; rot: number };
  const m = mapEntities[idx]!;
  const v = entityView(boot.world, id, infos[idx]);
  return { id, mapId: lookup?.nameOf(id) ?? m.id ?? `#${id}`, x: t.x, y: t.y, rot: t.rot, asset: m.asset, idx, cx: v?.x ?? t.x, cy: v?.y ?? t.y };
});
let selected: Placed | undefined;

// ---------- side panel ----------
interface RawAsset { id?: string; label?: string; components?: Record<string, Record<string, unknown>>; tags?: string[] }
const rawById = new Map<string, RawAsset>();
for (const f of Object.values(boot.files)) {
  const a = f as RawAsset;
  if (a && typeof a.id === "string") rawById.set(a.id, a);
}

function pluginTable(): string {
  const installedSet = new Set(boot.installed);
  const rows = plugins.map((p) => {
    const m = p.manifest;
    const req = Object.entries(m.requires ?? {}).map(([k, v]) => `<code>${esc(k)}</code> ${esc(v)}`).join("<br>") || '<span class="dim">nothing</span>';
    const prov = Object.entries(m.provides ?? {}).map(([k, v]) => `${esc(k)}: ${esc((v as string[]).join(", "))}`).join("<br>") || '<span class="dim">nothing</span>';
    const state = installedSet.has(m.id) ? '<span class="tag map">installed</span>' : '<span class="tag ovr">not installed</span>';
    return `<tr><td><code>${esc(m.id)}</code>${state}<br><span class="dim">${esc(m.kind ?? "")}</span></td><td>${esc(m.version)}</td><td>${req}</td><td class="dim">${prov}</td></tr>`;
  });
  return `<table><tr><th>Plugin</th><th>Ver</th><th>Requires</th><th>Provides</th></tr>${rows.join("")}</table>`;
}

function catalogTable(): string {
  const reg = boot.registry;
  if (!reg || reg.size === 0) return '<p class="dim">No assets: no installed plugin provides any content.</p>';
  const rows = reg.ids().map((id) => {
    const a = reg.get(id)!;
    const chain = [id, ...a.chain].map((c) => `<code>${esc(c)}</code>`).join(" &rarr; ");
    const note = a.editor.placeable ? "" : ' <span class="tag def">abstract</span>';
    return `<tr><td><b>${esc(a.label)}</b>${note}<br><span class="dim">${esc(id)}</span></td><td>${esc(a.editor.palette?.group ?? "(not in palette)")}</td><td>${chain}</td></tr>`;
  });
  return `<table><tr><th>Asset</th><th>Palette group</th><th>Extends chain</th></tr>${rows.join("")}</table>
  <p class="dim" style="margin:4px 0 0">An asset <i>extends</i> another and only writes what differs. Abstract assets exist to be extended, never placed.</p>`;
}

function statusBox(): string {
  const items = [`<p><b class="t">Profile:</b> <code>${esc(profileLabel)}</code></p>`];
  if (!profile.ok) {
    items.push(`<p><b>The profile could not be built.</b></p><pre>${esc(profile.errors.join("\n"))}</pre>`);
    return `<div class="box err">${items.join("")}</div>`;
  }
  items.push(`<p class="dim">Install list: ${profile.ids.map((i) => `<code>${esc(i)}</code>`).join(", ") || "(empty)"}</p>`);
  if (!boot.failed) {
    items.push(`<p style="color:var(--ok)">Everything installed and the map spawned: <b>${boot.entities.length}</b> entities placed from assets.</p>`);
    return `<div class="box ok">${items.join("")}</div>`;
  }
  const f = boot.failed;
  const why: Record<string, string> = {
    install: "A plugin needs another plugin that is not in the install list, so the engine refused to start any of them.",
    assets: "The plugins installed, but the asset files they provide do not validate.",
    spawn: `Plugins installed, but the map places assets that do not exist in this profile. Spawning is all-or-nothing by design: one bad entity and none are created, so a half-built world can never run. The rooms and walls below are the map itself; the ${mapEntities.length} entities were not spawned.`,
  };
  items.push(`<p><b>Stopped at: ${esc(f.stage)}.</b> ${esc(why[f.stage]!)}</p><pre>${esc(f.errors.join("\n"))}</pre>`);
  return `<div class="box err">${items.join("")}</div>`;
}

function profileLinks(): string {
  const links = profileNames.map((n) => `<a class="btn ${custom.kind === "profile" && custom.name === n ? "on" : ""}" href="?profile=${esc(n)}">${esc(n)}</a>`);
  const bad = "base.core,content.base";
  links.push(`<a class="btn ${custom.kind === "list" ? "on" : ""}" href="?plugins=${bad}">try a broken list</a>`);
  return links.join("");
}

function entityBox(): string {
  if (!selected) return '<p class="dim">Click anything on the map: table, door, crate, guard, civilian, keycard or cabinet.</p>';
  const s = selected;
  const reg = boot.registry!;
  const asset = reg.get(s.asset)!;
  const me = mapEntities[s.idx]!;
  const ovr = me.overrides ?? {};
  const comps = Object.keys(asset.components).concat(boot.world.componentType("transform") ? ["transform"] : []).filter((c, i, a) => a.indexOf(c) === i).sort();
  const lines: string[] = [];
  for (const cid of comps) {
    const type = boot.world.componentType(cid)!;
    const val = boot.world.get(s.id, type) as Record<string, unknown>;
    const defs = type.defaults() as Record<string, unknown>;
    for (const field of Object.keys(defs)) {
      let tag: string;
      if (cid === "transform") tag = field === "floor" ? '<span class="tag def">default</span>' : '<span class="tag map">from map position</span>';
      else if (`${cid}.${field}` in ovr) tag = '<span class="tag ovr">overridden on this entity</span>';
      else {
        const chain = [asset.id, ...asset.chain];
        const owners = chain.filter((c) => rawById.get(c)?.components?.[cid]?.[field] !== undefined);
        if (owners.length === 0) tag = '<span class="tag def">default</span>';
        else if (owners[0] === asset.id) {
          const parent = owners[1];
          const was = parent ? ` <span class="dim">(${esc(parent)} had ${esc(JSON.stringify(rawById.get(parent)!.components![cid]![field]))})</span>` : "";
          tag = `<span class="tag own">own</span>${was}`;
        } else tag = `<span class="tag inh">inherited from ${esc(owners[0])}</span>`;
      }
      lines.push(`<tr><td><code>${esc(cid)}.${esc(field)}</code></td><td><code>${esc(JSON.stringify(val[field]))}</code></td><td>${tag}</td></tr>`);
    }
  }
  const ownTags = new Set(rawById.get(asset.id)?.tags ?? []);
  const tagInfo = asset.tags.map((t) => `<code>${esc(t)}</code>${ownTags.has(t) ? "" : ` <span class="tag inh">inherited</span>`}`).join(" ") || '<span class="dim">none</span>';
  return `<div class="box"><p><b class="t">${esc(s.mapId)}</b> &middot; asset <code>${esc(s.asset)}</code> (${esc(asset.label)}) &middot; entity #${s.id}</p>
    <p class="dim">Map name <code>${esc(lookup?.nameOf(s.id) ?? "?")}</code>, at tile (${s.x}, ${s.y}), rotation ${s.rot}&deg;.</p>
    <p class="dim">Tags from the lookup: ${(lookup?.tagsOf(s.id) ?? []).map((t) => `<code>${esc(t)}</code>`).join(" ") || "none"}. Asset tags: ${tagInfo}</p></div>
    <table style="margin-top:6px"><tr><th>Component value</th><th>Value</th><th>Where it came from</th></tr>${lines.join("")}</table>`;
}

function render(): void {
  $("side").innerHTML = `
    <h2>What you are looking at</h2>
    <div class="box">
      <p>${useTest ? "The Chapter 3 test map" : "Harbour Street, floor 4"}, seen from above, drawn by the engine renderer from the approved look (Chapter 4, lessons 2 and 3: floors, walls, blocks, doors and the lightmap). The green circle is you: WASD, the arrows or the left stick. <a href="?${useTest ? "" : "map=test"}" style="color:var(--info)">${useTest ? "Back to Harbour Street" : "Open the test map"}</a>.</p>
      <p>Floors take their tint and texture from the room kind (carpet in offices, tiles in corridors, raised panels in the server room, concrete in storage and the stairwell). Thin walls sit on the grid lines and are drawn exactly as big as they block; desk partitions are thin walls too.</p>
      <p>Doors read their live state every frame: press <b>E</b> next to a door to open or close it (a debug stand-in until the door system arrives). Open doors show the leaf and its swing; the manager's door is locked and shows the lock.</p>
      <p>Lights are entities on the map: each lamp, screen and rack casts a pool cut by walls and closed doors, the rest is night. Open a door and light spills through. Press <b>L</b> (or <b>E</b> at the switch by the manager's door) to switch the manager's office lights.</p>
      <p>The two guards watch with vision cones (lesson 4): each cone stops at walls, closed doors and tall props, and is shortened where it is dark, because darkness cuts how far a guard sees. Desks and other low props shade the cone behind them. Walk into a cone and the ring over the guard fills: pale ?, amber ?, then ! as it deepens to red. Step out and it holds (dashed ring), then drains. Bottom left: your light (DARK, DIM, LIT) and the highest stage with its 3 pips. Arrows at the screen edge point at guards off screen whose ring is filling.</p>
      <p class="dim">Not yet: guard movement and reactions (the guards stand still and only watch).</p>
      <p>Click any object to see its data.</p>
    </div>
    <h2>Controller</h2>
    <div id="pad" class="box"></div>
    <h2>Install profile</h2>
    ${profileLinks()}
    ${statusBox()}
    <h2>Plugins</h2>
    ${profile.ok ? pluginTable() : '<p class="dim">None.</p>'}
    <h2>Asset catalog</h2>
    ${catalogTable()}
    <h2>Selected entity</h2>
    <div id="ent">${boot.failed ? '<p class="dim">Nothing was spawned, so there is nothing to inspect.</p>' : entityBox()}</div>`;
}
render();

// ---------- drawing ----------
const stage = $("stage");
const renderer = new Canvas2DRenderer();
renderer.mount(stage, art);
const rig = new CameraRig({ zoom: tokens.scale.tilePx });
const floorId = demoMap.floors[0]!.id;
// Map position of the player start names a tile; the player stands at its centre. ?px=&py= override it for screenshots.
const startIdx = mapEntities.findIndex((e) => e.asset === "player.spawn");
const startAt = startIdx >= 0 ? { x: mapEntities[startIdx]!.at.x + 0.5, y: mapEntities[startIdx]!.at.y + 0.5 } : { x: 12, y: 25 };
const player = { x: q.has("px") ? Number(q.get("px")) : startAt.x, y: q.has("py") ? Number(q.get("py")) : startAt.y, rot: 0 };
const PLAYER_RADIUS = Math.round(tokens.scale.player.collisionRadius * tileToUnits(1));
const PLAYER_ID = -1;
const PLAYER_SPEED = 54;
const SIM_STEP = 0.05;
const DEADZONE = 0.15;
let simAcc = 0;
const prev = { x: player.x, y: player.y };
const keys = new Set<string>();
addEventListener("keydown", (e) => {
  keys.add(e.key.toLowerCase());
  if (e.key.startsWith("Arrow")) e.preventDefault();
  if (e.key.toLowerCase() === "e" && !e.repeat) useNearest();
  if (e.key.toLowerCase() === "l" && !e.repeat) toggleGroup(switchGroup());
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => keys.clear());

// Standard mapping: axes 0/1 are the left stick, buttons 12-15 the d-pad. Browsers hide pads until a button is pressed.
function readPad(): { ix: number; iy: number; id: string | undefined } {
  const pad = [...(navigator.getGamepads?.() ?? [])].find((g): g is Gamepad => !!g && g.connected);
  if (!pad) return { ix: 0, iy: 0, id: undefined };
  let { ix, iy } = quantizeStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, DEADZONE);
  const b = (i: number) => (pad.buttons[i]?.pressed ? 1 : 0);
  if (!ix && !iy) ({ ix, iy } = quantizeStick(b(15) - b(14), b(13) - b(12), 0));
  return { ix, iy, id: pad.id };
}
let padShown: string | undefined | null = null;
function showPad(id: string | undefined): void {
  if (id === padShown) return;
  padShown = id;
  $("pad").innerHTML = id
    ? `<p style="color:var(--ok)"><b>Controller connected</b></p><p class="dim">${esc(id)}</p><p>Left stick moves the marker (dead zone ${DEADZONE}, analog: tilt sets speed, any angle). The d-pad works too.</p>`
    : '<p class="dim">No controller seen. Plug in or wake a pad and press any button; the browser only shows it after that. Keyboard works meanwhile.</p>';
}

stage.addEventListener("click", (e) => {
  if (boot.failed) return;
  const r = stage.getBoundingClientRect();
  const hit = renderer.pick(e.clientX - r.left, e.clientY - r.top).entity;
  selected = hit === undefined ? undefined : placed.find((p) => p.id === hit);
  $("ent").innerHTML = entityBox();
});

const routeOf = (p: Placed) => {
  const rid = (boot.world.get(p.id, boot.world.componentType("routine")!) as { route?: string } | undefined)?.route;
  return rid ? demoMap.routes?.find((r) => r.id === rid) : undefined;
};

// Debug stand-in for the C08 switch system: flips light.on on every light of the group. The renderer reads light.on
// live, so it is the only thing that changes.
const LightType = boot.world.componentType("light");
const SwitchType = boot.world.componentType("switch");
const switches = SwitchType ? placed.filter((p) => boot.world.get(p.id, SwitchType)) : [];
const switchGroup = (p = switches[0]) => (p && SwitchType ? (boot.world.get(p.id, SwitchType) as { group: string }).group : "");
function toggleGroup(group: string): void {
  if (!LightType || !group) return;
  for (const p of placed) {
    const l = boot.world.get(p.id, LightType) as { group: string; on: boolean } | undefined;
    if (l && l.group === group) l.on = !l.on;
  }
}
if (q.get("mgr") === "1") toggleGroup(switchGroup());

// E uses the nearest switch or door within reach.
function useNearest(): void {
  const sw = switches.find((p) => Math.hypot(p.cx - player.x, p.cy - player.y) < 1.3);
  if (sw) toggleGroup(switchGroup(sw));
  else toggleDoor();
}

// Debug stand-in for the C08 door system: E flips solid.active on the nearest unlocked door, never shut on the player.
// The renderer only sees the component change, which is what this lesson shows.
function toggleDoor(): void {
  const lock = boot.world.componentType("lockable");
  if (!SolidType || !lock) return;
  let best: { p: Placed; d: number } | undefined;
  for (const p of placed) {
    if (!boot.world.get(p.id, lock)) continue;
    const d = Math.hypot(p.cx - player.x, p.cy - player.y);
    if (d < 1.3 && (!best || d < best.d)) best = { p, d };
  }
  if (!best || (boot.world.get(best.p.id, lock) as { locked: boolean }).locked) return;
  const s = boot.world.get(best.p.id, SolidType) as { active: boolean };
  const edge = entityView(boot.world, best.p.id, infos[best.p.idx])?.edge;
  const R = tileToUnits(tokens.scale.player.collisionRadius);
  if (!s.active && edge && circleHitsBox(tileToUnits(player.x), tileToUnits(player.y), R, edgeBox(edge.axis, edge.x, edge.y))) return;
  s.active = !s.active;
  occupancy.sync(boot.world);
}

// Selection ring and patrol route: demo-only debug drawing, so it rides on an overlay instead of the renderer.
const selectionOverlay: Canvas2DOverlay = {
  id: "demo.selection",
  layer: "cones",
  draw({ ctx, art: pack, px }) {
    const p = selected;
    if (!p) return;
    ctx.strokeStyle = pack.tokens.colors["interactive.use"] ?? "#ff00ff";
    ctx.lineWidth = px * 2;
    ctx.setLineDash([0.25, 0.2]);
    ctx.beginPath();
    ctx.arc(p.cx, p.cy, 1.35, 0, Math.PI * 2);
    ctx.stroke();
    const route = routeOf(p);
    if (route) {
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      route.waypoints.forEach((wp, i) => (i ? ctx.lineTo(wp.at.x, wp.at.y) : ctx.moveTo(wp.at.x, wp.at.y)));
      ctx.stroke();
    }
  },
};

const t0 = performance.now();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
// ?t= pins the render clock (seconds) so flicker is the same in every screenshot.
const timeAt = (now: number) => (q.has("t") ? Number(q.get("t")) : (now - t0) / 1000);
// The player's own faint glow is mood only (tokens.light.mood.playerGlow): it lights the floor around them, never counts.
const PG = (tokens.light as unknown as { mood: { playerGlow: { r: number; i: number; color: string } } }).mood.playerGlow;
const playerGlow = { radius: PG.r, color: PG.color, intensity: PG.i, flicker: "steady", on: true };
function frame(now: number, last: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  const pad = readPad();
  showPad(pad.id);
  const kx = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
  const ky = (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0);
  // Keyboard stays 8-way at full speed; the diagonal is normalised by stepVector's length clamp.
  const { ix, iy } = kx || ky ? { ix: kx * 127, iy: ky * 127 } : pad;
  const moving = ix !== 0 || iy !== 0;
  simAcc += dt;
  while (simAcc >= SIM_STEP) {
    simAcc -= SIM_STEP;
    prev.x = player.x; prev.y = player.y;
    if (moving) {
      const { dx: sx, dy: sy } = stepVector(ix, iy, PLAYER_SPEED);
      const r = moveCircle(tileToUnits(player.x), tileToUnits(player.y), sx, sy, PLAYER_RADIUS, boxesFor(occupancy, 0));
      player.x = unitsToTile(r.x);
      player.y = unitsToTile(r.y);
    }
    if (senses && playerEntity !== undefined) {
      const t = boot.world.get(playerEntity, Transform) as { x: number; y: number };
      t.x = player.x;
      t.y = player.y;
      senses.step(++senseTick);
    }
  }
  if (moving) { const v = stepAlong(headingOf(ix, iy), 1000); player.rot = Math.atan2(v.dy, v.dx); }
  const a = simAcc / SIM_STEP;
  const drawPos = { x: prev.x + (player.x - prev.x) * a, y: prev.y + (player.y - prev.y) * a };
  // ?zoom=fit shows the whole map, like the feel mock's overview.
  if (q.get("zoom") === "fit") rig.zoom = fitZoom(demoMap.size, renderer.viewport(), 16);
  const camera = rig.update(drawPos, dt, demoMap.size, renderer.viewport());

  const detect = senses ? detectView(boot.world, detection, demoMap, { floor: floorId, player: playerEntity, lightField }) : undefined;
  const full = new Set(detect?.observers.filter((o) => o.meter >= 1).map((o) => o.id));
  const entities: EntityView[] = [];
  for (const p of placed) {
    const v = entityView(boot.world, p.id, infos[p.idx]);
    if (!v) continue;
    // A switched-off solid that is not a door (a moved-aside table) is drawn faint; an open door draws its open leaf.
    if (v.active === false && !v.edge) v.alpha = 0.45;
    if (full.has(p.id)) v.state = "alert";
    entities.push(v);
  }
  entities.push({ id: PLAYER_ID, x: drawPos.x, y: drawPos.y, floor: floorId, rot: (player.rot * 180) / Math.PI, sprite: "player.basic", light: playerGlow, ...(detect?.hud?.band === "dark" ? { state: "hidden" } : {}) });
  renderer.draw({ view: { tick: senseTick, map: demoMap, floor: floorId, entities, ...(detect ? { detect } : {}) }, camera, alpha: a, time: timeAt(now), overlays: [selectionOverlay], reducedMotion });
  requestAnimationFrame((t) => frame(t, now));
}
requestAnimationFrame((t) => frame(t, t));
