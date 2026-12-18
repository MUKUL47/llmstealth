#!/usr/bin/env node
// Converts a game map design file (and the tile map it names) into a scene spec (scenes/<id>.json).
//   node tools/map-to-scene.mjs <design.json> --id <scene-id> [--label "..."] [--mapping <file>] [--dry]
// Everything game-specific (asset ids, override keys, zone kinds, characters, colours) comes from the mapping table,
// scenes/mapping/map-mapping.json by default. The output is deterministic: the same inputs give the same bytes.
// Map items the table does not cover are listed in the report (scenes/mapping/<id>.report.json), never dropped silently.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';

const sha256 = (b) => createHash('sha256').update(b).digest('hex');

const ROOT = new URL('..', import.meta.url).pathname;
const readJson = (...p) => JSON.parse(readFileSync(join(...p), 'utf8'));
const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const norm = (d) => ((Math.round(d) % 360) + 360) % 360;

// FNV-1a then mulberry32: a stream per name, so adding one item never reshuffles the picks of another.
function rngFor(seed, name) {
  let h = 2166136261 ^ seed;
  for (const ch of name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Directions on the floor plane; z is the map's +y.
const DIR = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
// rotY +90 turns +Z (S) to +X (E): S->E, E->N, N->W, W->S.
const TURN90 = { S: 'E', E: 'N', N: 'W', W: 'S' };
const turnArms = (arms, k) => arms.map((a) => { let d = a; for (let i = 0; i < k; i++) d = TURN90[d]; return d; });
const frontOf = (rotY) => [Math.round(Math.sin((rotY * Math.PI) / 180)), Math.round(Math.cos((rotY * Math.PI) / 180))];

export function convertMap({ design, map, mapping, manifest, vfxManifest, id, label, mapRef = '', sourceSha = null }) {
  const report = { scene: id, unmapped: [], mapped: [], adjusted: [], walls: {}, floors: {}, dressing: {}, routes: [] };
  const unmapped = (what, ref, reason) => report.unmapped.push({ what, ref, reason });
  const assetsById = new Map(manifest.assets.map((a) => [a.id, a]));
  const forgeAsset = (fid) => assetsById.get(fid);
  const proxyOf = (a) => (a?.proxy?.use === 'play' ? assetsById.get(a.proxy.id) ?? a : a);
  const vfxIds = new Set(vfxManifest.effects.map((e) => e.id));
  const ok = mapping.overrideKeys;
  const ov = (e, key) => e.overrides?.[ok[key]];

  if (map.floors.length > 1) for (const f of map.floors.slice(1)) unmapped('floor', String(f.id), 'only the first floor is converted');
  const floor = map.floors[0];
  const W = map.size.w, H = map.size.h;
  for (const k of Object.keys(floor)) if (!['id', 'label', 'rooms', 'blocks', 'edges', 'zones', 'entities', 'segments', 'arcs'].includes(k)) {
    for (const item of floor[k] ?? []) unmapped(k, item.id ?? JSON.stringify(item), `no forge mapping for map "${k}"`);
  }

  // ---- tiles ----
  const solid = Array.from({ length: H }, () => new Array(W).fill(false));
  for (const b of floor.blocks ?? []) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (y >= 0 && y < H && x >= 0 && x < W) solid[y][x] = true;
  const isFloor = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !solid[y][x];
  const kindAt = (x, y) => {
    for (const z of floor.zones ?? []) for (const r of z.rects) if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return z.kind;
    return null;
  };

  // ---- unit edges: "h:x,y" runs (x,y)-(x+1,y); "v:x,y" runs (x,y)-(x,y+1) ----
  const walls = new Set();
  const glass = new Set();
  for (const e of floor.edges ?? []) {
    const blocks = e.blocks ?? 'both';
    const into = blocks === 'move' ? glass : ['both', 'sight'].includes(blocks) ? walls : null;
    if (!into) { unmapped('edge', `${e.axis}:${e.x},${e.y}+${e.len}`, `edge blocks "${blocks}" has no wall piece`); continue; }
    for (let k = 0; k < e.len; k++) into.add(e.axis === 'h' ? `h:${e.x + k},${e.y}` : `v:${e.x},${e.y + k}`);
  }
  // Block rims: a floor tile next to solid mass or the map's edge has a wall on that side.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isFloor(x, y)) continue;
    if (!isFloor(x, y - 1)) walls.add(`h:${x},${y}`);
    if (!isFloor(x, y + 1)) walls.add(`h:${x},${y + 1}`);
    if (!isFloor(x - 1, y)) walls.add(`v:${x},${y}`);
    if (!isFloor(x + 1, y)) walls.add(`v:${x + 1},${y}`);
  }
  for (const k of walls) glass.delete(k);
  // Walls between two solid tiles bound no floor and are never seen.
  const sides = (k) => {
    const [ax, rest] = k.split(':');
    const [x, y] = rest.split(',').map(Number);
    return ax === 'h' ? [[x, y - 1], [x, y]] : [[x - 1, y], [x, y]];
  };
  for (const k of [...walls]) if (sides(k).every(([x, y]) => !isFloor(x, y))) walls.delete(k);
  // The side of a tile as an edge key.
  const edgeOf = (x, y, d) => ({ N: `h:${x},${y}`, S: `h:${x},${y + 1}`, W: `v:${x},${y}`, E: `v:${x + 1},${y}` })[d];

  const placements = [];
  const usedIds = new Set();
  const uid = (base) => {
    let s = base.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
    if (!/^[a-z]/.test(s)) s = `p_${s}`;
    let out = s, n = 2;
    while (usedIds.has(out)) out = `${s}_${n++}`;
    usedIds.add(out);
    return out;
  };

  // ---- floors: per-tile kind, merged into rectangles row by row ----
  const floorAsset = (x, y) => {
    const kind = kindAt(x, y);
    const fid = (kind && mapping.floors.byKind[kind]) ?? mapping.floors.default;
    if (kind && !mapping.floors.byKind[kind]) report.floors.unknownKinds = [...new Set([...(report.floors.unknownKinds ?? []), kind])];
    return fid;
  };
  const tileAsset = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (isFloor(x, y) ? floorAsset(x, y) : null)));
  for (const k of report.floors.unknownKinds ?? []) unmapped('zone kind', k, `no floor for zone kind "${k}"; drew ${mapping.floors.default}`);
  const done = Array.from({ length: H }, () => new Array(W).fill(false));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fid = tileAsset[y][x];
    if (!fid || done[y][x]) continue;
    let w = 1;
    while (x + w < W && tileAsset[y][x + w] === fid && !done[y][x + w]) w++;
    let d = 1;
    while (y + d < H && Array.from({ length: w }, (_, i) => tileAsset[y + d][x + i] === fid && !done[y + d][x + i]).every(Boolean)) d++;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) done[y + j][x + i] = true;
    placements.push({ id: uid(`floor_${fid.split('.').pop()}_${x}_${y}`), asset: fid, fill: { x, z: y, w, d } });
    report.floors[fid] = (report.floors[fid] ?? 0) + w * d;
  }

  // ---- entities ----
  const occupied = new Map(); // "x,y" -> { id, blocks, tall }
  const doorEdges = new Map(); // edge key -> { open, blocks }
  const charSpecs = [];
  const placed = new Map(); // entity ref -> { placement, centre, rotY }
  const lights = [];
  const vfx = [];
  const entityRef = (e, i) => e.id ?? `${e.asset}#${i}`;
  const backIsWall = (x, y, fw, fh, rotY) => {
    const [fx, fz] = frontOf(rotY);
    const back = fx === 1 ? 'W' : fx === -1 ? 'E' : fz === 1 ? 'N' : 'S';
    const tiles = [];
    if (back === 'N') for (let i = 0; i < fw; i++) tiles.push([x + i, y]);
    if (back === 'S') for (let i = 0; i < fw; i++) tiles.push([x + i, y + fh - 1]);
    if (back === 'W') for (let j = 0; j < fh; j++) tiles.push([x, y + j]);
    if (back === 'E') for (let j = 0; j < fh; j++) tiles.push([x + fw - 1, y + j]);
    return tiles.every(([tx, ty]) => walls.has(edgeOf(tx, ty, back)) || glass.has(edgeOf(tx, ty, back)));
  };

  floor.entities.forEach((e, i) => {
    const ref = entityRef(e, i);
    const m = mapping.assets[e.asset];
    const ch = mapping.characters[e.asset];
    const rot = e.rot ?? 0;
    if (ch && (!m || m.kind === 'spawn')) {
      charSpecs.push({ e, ref, ch, rot });
      return;
    }
    if (!m) return unmapped('entity', ref, `asset "${e.asset}" is not in the mapping table`);
    if (m.forge && !forgeAsset(m.forge)) return unmapped('entity', ref, `forge asset "${m.forge}" is not in out/manifest.json`);
    const a = m.forge ? forgeAsset(m.forge) : null;
    const stateOf = () => {
      for (const s of m.states ?? []) {
        const hit = Object.entries(s.when ?? {}).every(([k, v]) => e.overrides?.[k] === v);
        if (hit && a.states?.[s.state]) return s.state;
      }
      return undefined;
    };
    if (m.kind === 'edge') {
      const span = ov(e, 'span') ?? m.footprint[0];
      const vertical = rot % 180 !== 0;
      const cx = vertical ? e.at.x : e.at.x + span / 2;
      const cz = vertical ? e.at.y + span / 2 : e.at.y;
      // Fronts face the game camera (+X, +Z) so its cues read (art A3-8), unless faceAwayFrom says otherwise.
      let rotY = vertical ? 90 : 0;
      const [fx, fz] = frontOf(rotY);
      const fk = kindAt(Math.floor(cx + fx * 0.5), Math.floor(cz + fz * 0.5));
      if ((m.faceAwayFrom ?? []).includes(fk)) rotY = norm(rotY + 180);
      const state = stateOf();
      const pid = uid(ref);
      placements.push({ id: pid, ...(e.id ? { ref: e.id } : {}), asset: m.forge, at: [r3(cx), 0, r3(cz)], ...(rotY ? { rotY } : {}), ...(state ? { state } : {}), ...(m.merge === false ? { merge: false } : {}) });
      const open = ov(e, 'solidActive') === false || ['open', 'propped'].includes(state);
      for (let k = 0; k < span; k++) {
        const key = vertical ? `v:${e.at.x},${e.at.y + k}` : `h:${e.at.x + k},${e.at.y}`;
        if (walls.delete(key)) report.adjusted.push({ ref, note: `removed the wall under ${key}` });
        doorEdges.set(key, { open, blocks: m.blocks });
      }
      placed.set(ref, { placement: pid, centre: [cx, cz], rotY });
      report.mapped.push({ ref, asset: e.asset, as: m.forge, placement: pid, ...(state ? { state } : {}) });
      return;
    }
    // Tile props, lamps: anchored top-left, footprint swapped at 90/270, centred on the footprint.
    const swap = rot % 180 !== 0;
    const [fw, fh] = swap ? [m.footprint[1], m.footprint[0]] : m.footprint;
    const cx = e.at.x + fw / 2, cz = e.at.y + fh / 2;
    if (m.kind === 'lamp') {
      if (ov(e, 'lightOn') === false) {
        report.mapped.push({ ref, asset: e.asset, as: 'off: no light, no pool' });
        return;
      }
      const pid = uid(ref);
      const L = mapping.lamps;
      // Off the walls (art round 4, A4-4): a lamp on a tile with a wall side moves half a tile away from it, so its
      // pool sits at least 1 m from the wall and the wall face is not the brightest surface. Not in a 1-tile corridor.
      let [lx, lz] = [cx, cz];
      const tx = Math.floor(cx), tz = Math.floor(cz);
      for (const [d, opp] of [['N', 'S'], ['S', 'N'], ['W', 'E'], ['E', 'W']]) {
        if (walls.has(edgeOf(tx, tz, d)) && !walls.has(edgeOf(tx, tz, opp))) { lx -= DIR[d][0] * (L.wallOffset ?? 0.5); lz -= DIR[d][1] * (L.wallOffset ?? 0.5); }
      }
      if (lx !== cx || lz !== cz) report.adjusted.push({ ref, note: `lamp moved ${r3(lx - cx)}, ${r3(lz - cz)} off the wall` });
      const colorKey = ov(e, 'lightColor');
      // Meaning lamps (server, vault, exit) keep their colour on the fixture and its iso stub; plain lamps are amber.
      const lampState = L.materialStates?.[colorKey];
      placements.push({ id: pid, ...(e.id ? { ref: e.id } : {}), asset: m.forge, at: [r3(lx), 0, r3(lz)], ...(lampState ? { materialState: lampState } : {}) });
      const radius = (ov(e, 'lightRadius') ?? 512) / mapping.units.unitsPerTile;
      let intensity = (ov(e, 'lightIntensity') ?? 80) * L.intensityScale * (L.intensityByColor?.[colorKey] ?? 1);
      let range = Math.max(L.minRange, radius * L.rangeScale);
      if (L.rangeFrom === 'simRadius') {
        // The KHR punctual window reaches zero at `range`; the sim's light reaches zero at `radius` tiles on the floor, so
        // range is the slant distance to that floor ring. Intensity is rescaled so the floor under the lamp keeps the
        // brightness the old range gave. This is what the game's ForgeSet.fitLight did at load; authored here it is a no-op.
        const win = (d, r) => Math.max(0, 1 - (d / r) ** 4) ** 2;
        const fitted = Math.hypot(radius, L.height);
        intensity *= win(L.height, range) / Math.max(1e-3, win(L.height, fitted));
        range = fitted;
      }
      lights.push({ id: uid(`${pid}_light`), type: 'point', color: L.colors[colorKey] ?? L.defaultColor, intensity: r3(intensity),
        range: r3(range), at: [r3(lx), L.height, r3(lz)], for: pid });
      placed.set(ref, { placement: pid, centre: [cx, cz], rotY: 0 });
      report.mapped.push({ ref, asset: e.asset, as: `${m.forge} + point light`, placement: pid });
      return;
    }
    let rotY = norm((m.rotY ?? 0) - rot);
    if (m.orient === 'back-to-wall' && !backIsWall(e.at.x, e.at.y, fw, fh, rotY)) {
      const cands = fw === fh ? [180, 90, 270] : [180];
      const turn = cands.find((t) => backIsWall(e.at.x, e.at.y, fw, fh, norm(rotY + t)));
      if (turn !== undefined) {
        rotY = norm(rotY + turn);
        report.adjusted.push({ ref, note: `turned ${turn} deg so its back is on the wall` });
      } else report.adjusted.push({ ref, note: 'no wall behind it on any side; kept the map rotation' });
    }
    const state = m.states ? stateOf() : undefined;
    const pid = uid(ref);
    placements.push({ id: pid, ...(e.id ? { ref: e.id } : {}), asset: m.forge, at: [r3(cx), 0, r3(cz)], ...(rotY ? { rotY } : {}), ...(state ? { state } : {}), ...(m.merge === false ? { merge: false } : {}) });
    const pa = proxyOf(a);
    const tall = pa.bounds.max[1] - Math.max(0, pa.bounds.min[1]) > 0.3 && pa.bounds.min[1] < 1;
    const blocks = m.blocks !== 'none' && ov(e, 'solidActive') !== false;
    for (let j = 0; j < fh; j++) for (let k = 0; k < fw; k++) {
      const key = `${e.at.x + k},${e.at.y + j}`;
      const prev = occupied.get(key);
      occupied.set(key, { id: pid, blocks: blocks || prev?.blocks, tall: tall || prev?.tall });
    }
    placed.set(ref, { placement: pid, centre: [cx, cz], rotY, asset: m.forge, tiles: { x: e.at.x, y: e.at.y, w: fw, h: fh }, tall });
    report.mapped.push({ ref, asset: e.asset, as: m.forge, placement: pid, ...(state ? { state } : {}) });
  });

  // ---- movement grid for patrols ----
  const edgeBlocks = (key) => walls.has(key) || glass.has(key) || (doorEdges.has(key) && !doorEdges.get(key).open && doorEdges.get(key).blocks !== 'none');
  // Tall props block the scene's patrol check even where the game lets you pass (wall boxes, chairs), so avoid them too.
  const walkable = (x, y) => isFloor(x, y) && !occupied.get(`${x},${y}`)?.blocks && !occupied.get(`${x},${y}`)?.tall;
  const step = (x, y, dx, dy) => {
    const nx = x + dx, ny = y + dy;
    if (!walkable(nx, ny)) return false;
    if (dx && dy) {
      // Diagonals only through an open corner: both side tiles free and no edge meeting the shared vertex.
      if (!step(x, y, dx, 0) || !step(x, y, 0, dy) || !step(x + dx, y, 0, dy) || !step(x, y + dy, dx, 0)) return false;
      return true;
    }
    const key = dx ? `v:${Math.max(x, nx)},${y}` : `h:${x},${Math.max(y, ny)}`;
    return !edgeBlocks(key);
  };
  const MOVES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  // Dijkstra on tiles (costs 1 and 1.414), ties broken by move order, so a path is the same on every run.
  const findPath = (from, to) => {
    const key = (x, y) => y * W + x;
    const dist = new Map([[key(...from), 0]]);
    const prev = new Map();
    const open = [[0, ...from]];
    while (open.length) {
      open.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
      const [d, x, y] = open.shift();
      if (x === to[0] && y === to[1]) break;
      if (d > dist.get(key(x, y))) continue;
      for (const [dx, dy] of MOVES) {
        if (!step(x, y, dx, dy)) continue;
        const nd = d + (dx && dy ? Math.SQRT2 : 1);
        const k = key(x + dx, y + dy);
        if (nd < (dist.get(k) ?? Infinity) - 1e-9) { dist.set(k, nd); prev.set(k, [x, y]); open.push([nd, x + dx, y + dy]); }
      }
    }
    if (!dist.has(key(...to))) return null;
    const out = [to];
    for (let c = to; c[0] !== from[0] || c[1] !== from[1];) { c = prev.get(key(...c)); out.unshift(c); }
    return out;
  };
  const freeNear = (x, y, needTall = true) => {
    const free = (tx, ty) => isFloor(tx, ty) && !(occupied.get(`${tx},${ty}`)?.blocks || (needTall && occupied.get(`${tx},${ty}`)?.tall));
    if (free(x, y)) return [x, y];
    for (let r = 1; r <= 3; r++) for (const [dx, dy] of MOVES) if (free(x + dx * r, y + dy * r)) return [x + dx * r, y + dy * r];
    return [x, y];
  };

  // ---- characters ----
  const P = mapping.pauses, tps = mapping.units.ticksPerSecond;
  const faceToRotY = (face) => norm(90 - face);
  const pauseSec = (ticks) => r3(Math.min(P.max, Math.max(P.min, (ticks / tps) * P.scale)));
  const characters = [];
  const pathTiles = new Set();
  let shadowGiven = false;
  const designRoute = new Map((design.guards ?? []).map((g) => [g.id, g.route]));
  for (const { e, ref, ch, rot } of charSpecs) {
    const cid = uid(ref);
    if (!ch.character) { unmapped('entity', ref, `character mapping for "${e.asset}" names no character`); continue; }
    const routeId = designRoute.get(e.id) ?? ov(e, 'route');
    const route = routeId ? (map.routes ?? []).find((r) => r.id === routeId) : null;
    if (routeId && !route) unmapped('route', routeId, `route of ${ref} is not in the map`);
    const c = { id: cid, ...(e.id ? { ref: e.id } : {}), character: ch.character, clip: ch.clip, ...(ch.overlays?.length ? { overlays: ch.overlays } : {}) };
    let wps = route ? route.waypoints.filter((w) => (w.floor ?? 0) === floor.id).map((w) => ({ t: freeNear(w.at.x, w.at.y), pause: w.pause ?? 0, face: w.face })) : [];
    // Neighbouring waypoints on one tile are one stop.
    wps = wps.reduce((acc, w) => {
      const last = acc.at(-1);
      if (last && last.t[0] === w.t[0] && last.t[1] === w.t[1]) { last.pause += w.pause; last.face ??= w.face; } else acc.push({ ...w });
      return acc;
    }, []);
    if (wps.length > 1 && wps[0].t.join() === wps.at(-1).t.join()) { wps[0].pause += wps.at(-1).pause; wps.pop(); }
    if (wps.length >= 2 && ch.patrol) {
      let s = wps.findIndex((w) => w.pause > 0);
      if (s < 0) { s = 0; wps[0].pause = P.min * tps / P.scale; }
      wps = [...wps.slice(s), ...wps.slice(0, s)];
      const path = [];
      wps.forEach((w, k) => {
        const n = wps[(k + 1) % wps.length];
        const tiles = findPath(w.t, n.t);
        if (!tiles) report.adjusted.push({ ref, note: `no walkable path ${w.t} -> ${n.t}; straight line` });
        const seg = tiles ?? [w.t, n.t];
        for (const t of seg) pathTiles.add(t.join());
        path.push({ at: [r3(w.t[0] + 0.5), r3(w.t[1] + 0.5)], ...(w.pause > 0 ? { pause: pauseSec(w.pause), clip: k === 0 ? ch.clip : ch.pauseClip ?? ch.clip } : {}), ...(w.pause > 0 && w.face !== undefined ? { faceY: faceToRotY(w.face) } : {}) });
        // Intermediate tiles where the path turns, so the walk follows the corridors.
        for (let i = 1; i < seg.length - 1; i++) {
          const d0 = [seg[i][0] - seg[i - 1][0], seg[i][1] - seg[i - 1][1]], d1 = [seg[i + 1][0] - seg[i][0], seg[i + 1][1] - seg[i][1]];
          if (d0[0] !== d1[0] || d0[1] !== d1[1]) path.push({ at: [r3(seg[i][0] + 0.5), r3(seg[i][1] + 0.5)] });
        }
      });
      c.at = [path[0].at[0], 0, path[0].at[1]];
      c.patrol = { ...(ch.patrol.gait ? { gait: ch.patrol.gait } : { clip: ch.patrol.clip, speed: ch.patrol.speed }), path };
      report.routes.push({ character: cid, route: routeId, waypoints: wps.length, points: path.length });
    } else {
      const src = wps[0] ? wps[0].t : freeNear(Math.floor(e.at.x), Math.floor(e.at.y));
      const t = freeNear(src[0], src[1]);
      if (t.join() !== [Math.floor(e.at.x), Math.floor(e.at.y)].join() && !wps[0]) report.adjusted.push({ ref, note: `moved to ${t} off a prop on its tile` });
      c.at = [r3(t[0] + 0.5), 0, r3(t[1] + 0.5)];
      const face = wps[0]?.face ?? rot;
      c.rotY = faceToRotY(face);
      if (route) report.routes.push({ character: cid, route: routeId, stationary: true });
    }
    pathTiles.add(`${Math.floor(c.at[0])},${Math.floor(c.at[2])}`);
    c.role = ch.role;
    characters.push(c);
    for (const v of ch.vfx ?? []) {
      if (!vfxIds.has(v.vfx)) { unmapped('vfx', v.vfx, 'not in out/vfx-manifest.json'); continue; }
      vfx.push({ id: uid(`${cid}_${v.suffix}`), vfx: v.vfx, attach: { to: cid, ...v.attach }, ...(v.scale ? { scale: v.scale } : {}), ...(v.clip ? { clip: v.clip } : {}) });
    }
    for (const l of ch.lights ?? []) {
      const { suffix, castShadow, ...rest } = l;
      const cast = castShadow === 'first' ? !shadowGiven : Boolean(castShadow);
      if (cast) shadowGiven = true;
      lights.push({ id: uid(`${cid}_${suffix}`), ...rest, attach: { to: cid, ...l.attach }, ...(cast ? { castShadow: true } : {}) });
    }
    report.mapped.push({ ref, asset: e.asset, as: ch.character, character: cid, ...(routeId ? { route: routeId } : {}) });
  }

  // ---- objective and exits ----
  const objRef = design.objective?.entity;
  if (objRef) {
    const p = placed.get(objRef);
    if (!p) unmapped('objective', objRef, 'objective entity not placed');
    else {
      vfx.push({ id: uid(`${p.placement}_marker`), vfx: mapping.objective.vfx, at: [r3(p.centre[0]), 0, r3(p.centre[1])] });
      const L = mapping.objective.light;
      lights.push({ id: uid(`${p.placement}_glow`), type: 'point', color: L.color, intensity: L.intensity, range: L.range, at: [r3(p.centre[0]), L.height, r3(p.centre[1])] });
    }
  }
  for (const x of design.exits ?? []) {
    const p = placed.get(x);
    if (!p) { unmapped('exit', x, 'exit entity not placed'); continue; }
    if (!mapping.exits?.vfx) continue;
    // The glow goes on the free floor tile at the foot of a tall exit (stairs, van), never under its mesh (art round 4,
    // A4-3): the tile beside the footprint nearest the exit's front, then nearest its centre.
    let at = p.centre;
    if (p.tiles && p.tall) {
      const { x: ex, y: ey, w: ew, h: eh } = p.tiles;
      const [fx, fz] = frontOf(p.rotY ?? 0);
      const ring = [];
      for (let y = ey - 1; y <= ey + eh; y++) for (let x = ex - 1; x <= ex + ew; x++) {
        const inside = x >= ex && x < ex + ew && y >= ey && y < ey + eh;
        if (inside || !isFloor(x, y) || occupied.get(`${x},${y}`)?.tall) continue;
        const dx = x + 0.5 - p.centre[0], dz = y + 0.5 - p.centre[1];
        ring.push({ x, y, score: -(dx * fx + dz * fz) / Math.hypot(dx, dz) + Math.hypot(dx, dz) * 0.1 });
      }
      ring.sort((u, v) => u.score - v.score || u.y - v.y || u.x - v.x);
      if (ring[0]) { at = [ring[0].x + 0.5, ring[0].y + 0.5]; report.adjusted.push({ ref: x, note: `exit glow on ${ring[0].x},${ring[0].y}, off the exit's footprint` }); }
    }
    vfx.push({ id: uid(`${p.placement}_glow`), vfx: mapping.exits.vfx, at: [r3(at[0]), 0, r3(at[1])], ...(p.rotY ? { rotY: p.rotY } : {}) });
    const XL = mapping.exits.light;
    if (XL) lights.push({ id: uid(`${p.placement}_glow_light`), type: 'point', color: XL.color, intensity: XL.intensity, range: XL.range, at: [r3(at[0]), XL.height, r3(at[1])] });
  }

  // ---- walls: one vertex piece per grid point, arms meeting half way ----
  const pieceFor = (arms) => {
    for (const [role, fid] of Object.entries(mapping.walls)) {
      if (['seeThrough', 'arms', 'endDoor'].includes(role)) continue;
      const base = mapping.walls.arms[fid];
      if (!base || base.length !== arms.length) continue;
      for (let k = 0; k < 4; k++) {
        const t = turnArms(base, k);
        if (t.every((d) => arms.includes(d))) return { asset: fid, rotY: norm(k * 90) };
      }
    }
    return null;
  };
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    const arms = [];
    if (walls.has(`v:${x},${y - 1}`)) arms.push('N');
    if (walls.has(`h:${x},${y}`)) arms.push('E');
    if (walls.has(`v:${x},${y}`)) arms.push('S');
    if (walls.has(`h:${x - 1},${y}`)) arms.push('W');
    if (!arms.length) continue;
    const pc = pieceFor(arms);
    if (!pc) { unmapped('wall vertex', `${x},${y}`, `no piece for arms ${arms.join('')}`); continue; }
    // An end facing a door edge stops flush at the grid point, so the door gets the whole metre (scale fix 2026-12-18).
    if (pc.asset === mapping.walls.end && mapping.walls.endDoor) {
      const across = { E: `h:${x - 1},${y}`, W: `h:${x},${y}`, S: `v:${x},${y - 1}`, N: `v:${x},${y}` }[arms[0]];
      if (doorEdges.has(across)) pc.asset = mapping.walls.endDoor;
    }
    placements.push({ id: uid(`wall_${x}_${y}`), asset: pc.asset, at: [x, 0, y], ...(pc.rotY ? { rotY: pc.rotY } : {}) });
    report.walls[pc.asset] = (report.walls[pc.asset] ?? 0) + 1;
  }
  for (const k of [...glass].sort()) {
    const [ax, rest] = k.split(':');
    const [x, y] = rest.split(',').map(Number);
    placements.push({ id: uid(`glass_${ax}_${x}_${y}`), asset: mapping.walls.seeThrough, at: ax === 'h' ? [x + 0.5, 0, y] : [x, 0, y + 0.5], ...(ax === 'v' ? { rotY: 90 } : {}) });
    report.walls[mapping.walls.seeThrough] = (report.walls[mapping.walls.seeThrough] ?? 0) + 1;
  }

  // ---- angled and curved walls (art round 4, A4-7): one wall piece per segment or arc chord, stretched along its X ----
  const A = mapping.walls.angled;
  if (A) {
    const chord = (id, a, b, blocks, stretch) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      const asset = blocks === 'move' ? mapping.walls.seeThrough : A.solid;
      // Local +X runs from a to b: rotY turns +X to (cos r, -sin r).
      const rotY = r3(((Math.atan2(-dz, dx) * 180) / Math.PI + 360) % 360);
      placements.push({ id: uid(id), asset, at: [r3((a[0] + b[0]) / 2), 0, r3((a[1] + b[1]) / 2)], ...(rotY ? { rotY } : {}), scale: [r3(len * stretch), 1, 1] });
      report.walls[`${asset} (angled)`] = (report.walls[`${asset} (angled)`] ?? 0) + 1;
    };
    const u = A.unitsPerTile;
    for (const sg of floor.segments ?? []) {
      chord(`seg_${sg.id ?? 'wall'}`, [sg.a[0] / u, sg.a[1] / u], [sg.b[0] / u, sg.b[1] / u], sg.blocks, 1);
      report.mapped.push({ ref: sg.id, as: 'angled wall' });
    }
    for (const arc of floor.arcs ?? []) {
      // Angles clockwise on screen from +x (map y down), as the game expands them.
      const pt = (k) => { const t = ((arc.from + ((arc.to - arc.from) * k) / arc.pieces) * Math.PI) / 180; return [(arc.center[0] + arc.radius * Math.cos(t)) / u, (arc.center[1] + arc.radius * Math.sin(t)) / u]; };
      for (let k = 0; k < arc.pieces; k++) chord(`arc_${arc.id ?? 'wall'}_${k + 1}`, pt(k), pt(k + 1), arc.blocks, A.overlap);
      report.mapped.push({ ref: arc.id, as: `curved wall, ${arc.pieces} chords` });
    }
  }

  // ---- set dressing (seeded) ----
  const D = mapping.dressing;
  const count = (fid) => { report.dressing[fid] = (report.dressing[fid] ?? 0) + 1; };
  const dressed = [];
  for (const p of [...placements]) {
    const pool = D.scatter.parents[p.asset];
    if (!pool || !p.at) continue;
    const a = proxyOf(forgeAsset(p.asset));
    const rng = rngFor(D.seed, p.id);
    const top = a.bounds.max[1];
    const yaw = ((p.rotY ?? 0) * Math.PI) / 180;
    for (const s of (a.sockets ?? []).filter((s) => s.name.startsWith('scatter_')).sort((u, v) => (u.name < v.name ? -1 : 1))) {
      const roll = rng(), pick = rng(), turn = rng();
      if (roll >= D.scatter.fill) continue;
      const fid = D.scatter.pools[pool][Math.floor(pick * D.scatter.pools[pool].length)];
      const [sx, sy, sz] = s.translation;
      const at = [r3(p.at[0] + sx * Math.cos(yaw) + sz * Math.sin(yaw)), r3(sy), r3(p.at[2] - sx * Math.sin(yaw) + sz * Math.cos(yaw))];
      const onTop = Math.abs(sy - top) <= 0.03;
      dressed.push({ id: uid(`${p.id}_${s.name}`), asset: fid, at, rotY: norm((p.rotY ?? 0) + Math.round((turn * 60 - 30) / 5) * 5), ...(onTop ? { on: p.id } : { mount: true }) });
      count(fid);
    }
  }
  // Tiles kept clear: anything standing there, patrol tiles, door mouths, exits and the objective.
  const doorMouth = new Set();
  for (const k of doorEdges.keys()) for (const [x, y] of sides(k)) doorMouth.add(`${x},${y}`);
  const keepClear = (x, y) => occupied.has(`${x},${y}`) || doorMouth.has(`${x},${y}`) || characters.some((c) => Math.floor(c.at[0]) === x && Math.floor(c.at[2]) === y);
  const wallDressed = new Set();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isFloor(x, y) || keepClear(x, y)) continue;
    const dens = D.wall.density[kindAt(x, y)] ?? 0;
    const rng = rngFor(D.seed, `wall:${x},${y}`);
    for (const side of D.wall.sides) {
      const roll = rng(), pick = rng();
      if (wallDressed.has(`${x},${y}`) || roll >= dens || !walls.has(edgeOf(x, y, side))) continue;
      const fid = D.wall.pool[Math.floor(pick * D.wall.pool.length)];
      const a = forgeAsset(fid);
      if (a.bounds.min[1] < 1 && pathTiles.has(`${x},${y}`)) continue;
      // The piece's back sits on the tile's -Z edge: turn -Z onto the wall side.
      const rotY = { N: 0, E: 270, S: 180, W: 90 }[side];
      dressed.push({ id: uid(`dress_wall_${x}_${y}`), asset: fid, at: [x + 0.5, 0, y + 0.5], ...(rotY ? { rotY } : {}) });
      wallDressed.add(`${x},${y}`);
      count(fid);
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isFloor(x, y) || keepClear(x, y) || pathTiles.has(`${x},${y}`) || wallDressed.has(`${x},${y}`)) continue;
    const wallSides = ['N', 'W', 'S', 'E'].filter((d) => walls.has(edgeOf(x, y, d)));
    if (!wallSides.length) continue;
    const dens = D.ground.density[kindAt(x, y)] ?? 0;
    const rng = rngFor(D.seed, `ground:${x},${y}`);
    const roll = rng(), pick = rng(), turn = rng();
    if (roll >= dens) continue;
    const side = wallSides[0];
    const fid = D.ground.pool[Math.floor(pick * D.ground.pool.length)];
    const [dx, dz] = DIR[side];
    const along = side === 'N' || side === 'S' ? 0 : 90;
    dressed.push({ id: uid(`dress_ground_${x}_${y}`), asset: fid, at: [r3(x + 0.5 + dx * D.ground.inset), 0, r3(y + 0.5 + dz * D.ground.inset)], rotY: norm(along + Math.round((turn * 30 - 15) / 5) * 5) });
    count(fid);
  }
  placements.push(...dressed);

  // ---- floor marks (loop 2 art #4): contact shade at wall feet and under tall props, then seeded decals ----
  const M = D.decals;
  if (M) {
    const marks = [];
    const mark = (base, asset, at, extra = {}) => { marks.push({ id: uid(base), asset, at: at.map(r3), ...extra }); count(asset); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!isFloor(x, y)) continue;
      for (const side of ['N', 'E', 'S', 'W']) {
        const k = edgeOf(x, y, side);
        if (!walls.has(k) || doorEdges.has(k)) continue;
        const rotY = { N: 0, E: 270, S: 180, W: 90 }[side];
        // E and W bands are one decal layer up, so two bands crossing at a corner never share a plane.
        mark(`mark_wall_${x}_${y}_${side}`, side === 'E' || side === 'W' ? M.contact.side : M.contact.edge, [x + 0.5, 0, y + 0.5], rotY ? { rotY } : {});
      }
    }
    // A pad the prop's footprint plus a margin, centred under its bounds.
    for (const p of [...placements]) {
      if (!p.at || p.on || p.mount || p.merge === false || p.at[1] !== 0) continue;
      const a = proxyOf(forgeAsset(p.asset));
      const tags = new Set(a?.tags ?? []);
      if (!a || ['wall', 'door', 'kit', 'floor', 'structure', 'vehicle'].some((t) => tags.has(t))) continue;
      const b = a.bounds;
      if (b.max[1] - b.min[1] < M.contact.minHeight || b.min[1] > 0.05) continue;
      const w = b.max[0] - b.min[0] + 2 * M.contact.margin, d = b.max[2] - b.min[2] + 2 * M.contact.margin;
      const t = ((p.rotY ?? 0) * Math.PI) / 180, cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
      mark(`mark_pad_${p.id}`, M.contact.pad, [p.at[0] + cx * Math.cos(t) + cz * Math.sin(t), 0, p.at[2] - cx * Math.sin(t) + cz * Math.cos(t)], { ...(p.rotY ? { rotY: p.rotY } : {}), scale: [r3(w), 1, r3(d)] });
    }
    // Decals per zone kind on free tiles. A bay line runs on for a few tiles along its axis while the floor stays free.
    const taken = new Set([...occupied.keys()]);
    for (const p of dressed) taken.add(`${Math.floor(p.at[0])},${Math.floor(p.at[2])}`);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const kind = kindAt(x, y);
      if (!isFloor(x, y) || taken.has(`${x},${y}`) || !M.pools[kind]) continue;
      const rng = rngFor(D.seed, `mark:${x},${y}`);
      const roll = rng(), pick = rng(), turn = rng(), jx = rng(), jz = rng();
      if (roll >= (M.density[kind] ?? 0)) continue;
      const fid = M.pools[kind][Math.floor(pick * M.pools[kind].length)];
      const a = forgeAsset(fid);
      if (fid === M.line.end) {
        const [dx, dz] = turn < 0.5 ? [1, 0] : [0, 1];
        const along = dx ? 0 : 90;
        let n = 1;
        while (n < M.line.maxTiles && isFloor(x + dx * n, y + dz * n) && !taken.has(`${x + dx * n},${y + dz * n}`) && kindAt(x + dx * n, y + dz * n) === kind && !walls.has(dx ? edgeOf(x + n - 1, y, 'E') : edgeOf(x, y + n - 1, 'S'))) n++;
        // Offset across the line so it hugs one side of its tiles, like a bay or aisle edge.
        const off = M.line.offset * (jx < 0.5 ? -1 : 1);
        for (let i = 0; i < n; i++) {
          const tx = x + dx * i, tz = y + dz * i;
          const last = i === n - 1;
          mark(`mark_line_${tx}_${tz}`, last ? M.line.end : M.line.run, [tx + 0.5 + (dz ? off : 0), 0, tz + 0.5 + (dx ? off : 0)], { ...(along || (last && off > 0) ? { rotY: along + (last && off > 0 ? 180 : 0) } : {}) });
          taken.add(`${tx},${tz}`);
        }
        continue;
      }
      const half = Math.hypot(a.bounds.max[0] - a.bounds.min[0], a.bounds.max[2] - a.bounds.min[2]) / 2;
      const j = Math.max(0, 0.48 - half);
      const rotY = M.freeTurn.includes(fid) ? Math.round(turn * 72) * 5 : Math.floor(turn * 4) * 90;
      mark(`mark_${fid.split('.').pop()}_${x}_${y}`, fid, [x + 0.5 + (jx * 2 - 1) * j, 0, y + 0.5 + (jz * 2 - 1) * j], rotY ? { rotY } : {});
      taken.add(`${x},${y}`);
    }
    placements.push(...marks);
  }

  // ---- rooms and cameras ----
  const rooms = (floor.rooms ?? []).map((r) => ({ id: r.id.toLowerCase().replace(/[^a-z0-9_]+/g, '_'), label: r.label ?? r.id, rects: [{ x: r.rect.x, z: r.rect.y, w: r.rect.w, d: r.rect.h }] }));
  const player = characters.find((c) => c.role === 'player') ?? characters[0];
  const G = mapping.cameras.game;
  const cameras = [];
  // Whole map in view: project the corners on the iso camera's screen axes.
  const yaw = (G.yawDeg * Math.PI) / 180, el = (G.elevationDeg * Math.PI) / 180;
  const corners = [[0, 0], [W, 0], [0, H], [W, H]];
  const us = corners.map(([x, z]) => x * Math.cos(yaw) - z * Math.sin(yaw));
  const vs = corners.flatMap(([x, z]) => [0, 2.8].map((h) => (x * Math.sin(yaw) + z * Math.cos(yaw)) * Math.sin(el) * -1 + h * Math.cos(el)));
  if (player) {
    // The game clamps its camera to the map (art round 4, A4-13 / V4-5): the view box stays inside the map's screen
    // bounds plus `clampMarginM`, so the frame is mostly level, not void. Solved back to a floor point.
    const m = mapping.cameras.clampMarginM ?? 1;
    const hu = G.ymag * G.aspect, hv = G.ymag;
    const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
    const [px, pz] = [player.at[0], player.at[2]];
    const tu = clamp(px * Math.cos(yaw) - pz * Math.sin(yaw), Math.min(...us) - m + hu, Math.max(...us) + m - hu);
    const tv = clamp(-(px * Math.sin(yaw) + pz * Math.cos(yaw)) * Math.sin(el), Math.min(...vs) - m + hv, Math.max(...vs) + m - hv);
    const w = -tv / Math.sin(el);
    cameras.push({ id: 'game', type: 'iso', target: [r3(tu * Math.cos(yaw) + w * Math.sin(yaw)), 0, r3(-tu * Math.sin(yaw) + w * Math.cos(yaw))], elevationDeg: G.elevationDeg, yawDeg: G.yawDeg, distance: G.distance, ymag: G.ymag, aspect: G.aspect, znear: 0.1, zfar: 400, note: `${G.note} Clamped to the map like the game's camera.` });
  }
  const halfU = (Math.max(...us) - Math.min(...us)) / 2 + mapping.cameras.overviewMarginM;
  const halfV = (Math.max(...vs) - Math.min(...vs)) / 2 + mapping.cameras.overviewMarginM;
  cameras.push({ id: 'overview', type: 'iso', target: [W / 2, 0, H / 2], elevationDeg: G.elevationDeg, yawDeg: G.yawDeg, distance: G.distance, ymag: r3(Math.max(halfV, halfU / G.aspect)), aspect: G.aspect, znear: 0.1, zfar: 400, note: 'The whole map at the game camera angle.' });
  const closeOn = (cid, [x, z]) => cameras.push({ id: cid, type: 'perspective', at: [r3(x + 2.6), 5.8, r3(z + 3.6)], target: [r3(x), 0.6, r3(z)], yfovDeg: 45, aspect: G.aspect });
  // Distance from (x, z) along (dx, dz) to the first wall edge it crosses, up to `max`.
  const firstWall = (x, z, dx, dz, max) => {
    let tx = Math.floor(x), tz = Math.floor(z);
    for (let s = 0.05; s <= max; s += 0.05) {
      const nx = Math.floor(x + dx * s), nz = Math.floor(z + dz * s);
      if (nx !== tx && walls.has(`v:${Math.max(tx, nx)},${tz}`)) return s;
      if (nz !== tz && walls.has(`h:${nx},${Math.max(tz, nz)}`)) return s;
      tx = nx; tz = nz;
    }
    return max;
  };
  const obj = objRef && placed.get(objRef);
  if (obj) {
    // Aimed at the objective from the diagonal whose first wall is farthest, high enough to see over it (V4-7).
    const [ox, oz] = obj.centre;
    const C = mapping.cameras.objective ?? { back: 3, height: 6.5 };
    const best = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz], k) => ({ sx, sz, k, d: firstWall(ox, oz, sx / Math.SQRT2, sz / Math.SQRT2, C.back) }))
      .sort((p, q) => q.d - p.d || p.k - q.k)[0];
    const b = C.back / Math.SQRT2;
    cameras.push({ id: 'close_objective', type: 'perspective', at: [r3(ox + best.sx * b), C.height, r3(oz + best.sz * b)], target: [r3(ox), 0.3, r3(oz)], yfovDeg: 45, aspect: G.aspect });
  }
  const firstGuard = characters.find((c) => c.patrol);
  if (firstGuard) closeOn('close_guard', [firstGuard.at[0], firstGuard.at[2]]);

  // Ground apron (art round 4, V4-5): one asphalt slab under the whole map plus a margin, so the level sits on ground.
  const AP = mapping.apron;
  if (AP) placements.unshift({ id: uid('ground_apron'), asset: AP.asset, at: [W / 2, 0, H / 2], scale: [W + 2 * AP.marginM, 1, H + 2 * AP.marginM], castShadow: false });

  const spec = {
    $schema: '../schema/scene.schema.json',
    sceneVersion: 1,
    id,
    label: label ?? `${map.name ?? id}: the whole map, converted by tools/map-to-scene.mjs.`,
    source: { map: mapRef, window: { x: 0, z: 0, w: W, d: H }, generator: 'tools/map-to-scene.mjs', ...(sourceSha ? { sha256: sourceSha } : {}), note: 'Generated by tools/map-to-scene.mjs from the game map with scenes/mapping/map-mapping.json; do not edit by hand. Scene x = map x, scene z = map y.' },
    form: 'iso',
    placements,
    characters,
    vfx,
    rooms,
    lighting: { preset: mapping.lighting?.preset ?? 'night' },
    lights,
    cameras,
    ...(mapping.budget ? { budget: mapping.budget } : {}),
  };
  report.counts = { tiles: W * H, floorTiles: report.floors && Object.entries(report.floors).filter(([k]) => k !== 'unknownKinds').reduce((s, [, v]) => s + v, 0), placements: placements.length, characters: characters.length, vfx: vfx.length, lights: lights.length, entities: floor.entities.length };
  report.size = { w: W, h: H };
  return { spec, report };
}

// ---------- CLI ----------
const isMain = process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname;
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const designPath = args.find((a, i) => !a.startsWith('--') && !['--id', '--label', '--mapping'].includes(args[i - 1]));
  const id = opt('--id');
  if (!designPath || !id) { console.error('usage: node tools/map-to-scene.mjs <design.json> --id <scene-id> [--label "..."] [--mapping file] [--dry]'); process.exit(2); }
  const design = readJson(resolve(designPath));
  const mapPath = resolve(dirname(resolve(designPath)), design.map);
  const map = readJson(mapPath);
  const mapping = readJson(resolve(opt('--mapping') ?? join(ROOT, 'scenes', 'mapping', 'map-mapping.json')));
  const { spec, report } = convertMap({ design, map, mapping, manifest: readJson(ROOT, 'out', 'manifest.json'), vfxManifest: readJson(ROOT, 'out', 'vfx-manifest.json'), id, label: opt('--label'),
    mapRef: `${design.level ?? id}: ${relative(dirname(resolve(designPath)), mapPath)} (from ${designPath.split('/').slice(-1)[0]})`,
    // The game's files live outside the forge lock; their hashes in the spec make a stale conversion visible.
    sourceSha: { design: sha256(readFileSync(resolve(designPath))), map: sha256(readFileSync(mapPath)) } });
  if (!args.includes('--dry')) {
    writeFileSync(join(ROOT, 'scenes', `${id}.json`), JSON.stringify(spec, null, 2) + '\n');
    mkdirSync(join(ROOT, 'scenes', 'mapping'), { recursive: true });
    writeFileSync(join(ROOT, 'scenes', 'mapping', `${id}.report.json`), JSON.stringify(report, null, 2) + '\n');
  }
  console.log(`${id}: ${report.size.w}x${report.size.h} tiles, ${report.counts.placements} placements, ${report.counts.characters} characters, ${report.counts.vfx} effects, ${report.counts.lights} lights`);
  console.log(`  walls ${JSON.stringify(report.walls)}`);
  console.log(`  dressing ${JSON.stringify(report.dressing)}`);
  console.log(`  unmapped ${report.unmapped.length}${report.unmapped.length ? ': ' + report.unmapped.map((u) => `${u.what} ${u.ref} (${u.reason})`).join('; ') : ''}`);
}
