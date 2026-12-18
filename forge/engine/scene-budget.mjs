// Scene performance budget (round-3 tech critique T3-2, TI3-1; round 4 T4-3, T4-5, T4-6), from the critic's draft
// critique/round3-tech/scene-budget.mjs. It reads a built scene's glTF JSON alone and counts what a forward renderer
// submits per frame: main-pass draw calls (one per primitive per mesh node), triangles, materials, and an estimate of
// the shadow passes. A point light renders six cube faces and a spot or sun one; each pass draws only the casters
// inside its range, so casters are culled by the light's range sphere and, for point lights, by the cube faces their
// bounding sphere touches. Calibrated in Three r187 on records-vault-night: within about 10% of measured calls.
// Only lights with extras.forge.shadow cast (the scene contract); nodes with extras.forge.castShadow false don't.
//
// The unit the game pays for is one game-camera view, not the file (T4-3). Every scene is also measured from its
// game camera (the first orthographic iso camera) re-aimed at each room's centre and at its own target: the camera's
// box culls the main pass, the directional light's shadow box is fitted to the play area (the focus room plus a
// margin, as viewer/scene-player.js and the game must do), and point and spot shadow passes count in full, because Three renders
// every casting light's map each frame wherever the camera looks. The worst view is held to the room numbers.
//   node engine/scene-budget.mjs out/scenes/<id>.glb [--budget file.json]

export const DEFAULT_BUDGET = {
  mainDraws: 250, totalDraws: 600, mainTriangles: 150000, totalTriangles: 400000, materials: 48,
  shadowLights: 2, shadowPasses: 8,
  // Real non-shadow punctual lights in the file, and lit by one view. 8 is the forward-renderer per-object light
  // limit of Unity URP (Forward path: 8 additional lights per object) and of Godot's Mobile renderer (8 omni plus
  // 8 spot per mesh); Three has no limit but shades every light on every lit fragment, so the same 8 keeps one
  // scene portable to all three. Lamps beyond it are drawn as their emissive pool.light.* stand-ins.
  lights: 8, viewLights: 8,
  viewMainDraws: 250, viewTotalDraws: 600, viewMainTriangles: 150000, viewTotalTriangles: 400000,
};
// A whole level: the file totals are memory, not frame cost; frame cost is held per view to the room numbers.
// The file's draw totals are reported but not limited. A level keeps every lamp as a real light (up to 32), and the
// runtime keeps the 8 nearest the view lit (viewLights).
export const TIERS = {
  room: DEFAULT_BUDGET,
  level: (({ mainDraws, totalDraws, totalTriangles, ...rest }) => ({ ...rest, mainTriangles: 1200000, materials: 96, lights: 32 }))(DEFAULT_BUDGET),
};
// Never raised by a spec (README: "at most 2 shadow lights"): a spec may only ask for less.
export const CAPS = { shadowLights: 2, shadowPasses: 8 };

const mul = (a, c) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * c[j * 4 + k]; return o; };
const trs = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
};
const apply = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
const fx = (e) => e?.forge ?? {};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Orthonormal axes (x right, y up, z back) of a camera or light looking along `fwd`.
const basis = (fwd) => {
  const z = norm(fwd.map((v) => -v));
  let x = cross([0, 1, 0], z);
  if (Math.hypot(...x) < 1e-6) x = [1, 0, 0];
  x = norm(x);
  return { x, y: cross(z, x), z };
};

// The moon's shadow box covers the play area, not the whole view: the focus room plus PLAY_MARGIN metres (a view
// with no room, PLAY_REACH round its target). Beyond it the moon lights without shadow, which a night level hides.
export const PLAY_MARGIN = 4, PLAY_REACH = 8;
export function areaFootprint(area, top = 3) {
  const [x0, z0, x1, z1] = area;
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].flatMap(([x, z]) => [[x, 0, z], [x, top, z]]);
}

// The ground footprint of an orthographic view: its four screen corners cast along the view onto the floor and onto
// the tops of the tallest walls (`top`). The directional shadow box only has to cover these points.
export function viewFootprint(view, top = 3) {
  const { x, y, z } = basis(view.fwd);
  const pts = [];
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const o = [0, 1, 2].map((k) => view.eye[k] + x[k] * sx * view.xmag + y[k] * sy * view.ymag);
    for (const h of [0, top]) {
      const t = (h - o[1]) / -z[1];
      pts.push([o[0] - z[0] * t, h, o[2] - z[2] * t]);
    }
  }
  return pts;
}

// Game-camera views: the scene's game camera re-aimed at its own target and at each room's centre.
export function gameViews(g) {
  const sx = fx(g.scenes?.[g.scene ?? 0]?.extras);
  const camNode = (g.nodes ?? []).find((n) => n.camera !== undefined && g.cameras?.[n.camera]?.type === 'orthographic' && fx(n.extras).preset === 'iso');
  if (!camNode) return [];
  const c = fx(camNode.extras);
  const o = g.cameras[camNode.camera].orthographic;
  const dist = Math.hypot(...sub(camNode.translation, c.target));
  const e = (c.elevationDeg * Math.PI) / 180, yw = (c.yawDeg * Math.PI) / 180;
  const back = [Math.cos(e) * Math.sin(yw), Math.sin(e), Math.cos(e) * Math.cos(yw)];
  const at = (id, target, area) => ({ id, target, area, eye: target.map((v, k) => v + back[k] * dist), fwd: back.map((v) => -v), xmag: o.xmag, ymag: o.ymag, znear: o.znear, zfar: o.zfar });
  const views = [at(c.camera, c.target, [c.target[0] - PLAY_REACH, c.target[2] - PLAY_REACH, c.target[0] + PLAY_REACH, c.target[2] + PLAY_REACH])];
  for (const r of sx.rooms ?? []) {
    const x0 = Math.min(...r.rects.map((q) => q.x)), x1 = Math.max(...r.rects.map((q) => q.x + q.w));
    const z0 = Math.min(...r.rects.map((q) => q.z)), z1 = Math.max(...r.rects.map((q) => q.z + q.d));
    views.push(at(`room:${r.id}`, [(x0 + x1) / 2, 0, (z0 + z1) / 2], [x0 - PLAY_MARGIN, z0 - PLAY_MARGIN, x1 + PLAY_MARGIN, z1 + PLAY_MARGIN]));
  }
  return views;
}

export function sceneBudget(g, budget = {}) {
  const { tier = 'room', views: viewMode = 'enforce', debugView, ...overrides } = budget;
  if (!TIERS[tier]) throw new Error(`unknown budget tier "${tier}"`);
  const raised = Object.keys(CAPS).filter((k) => overrides[k] !== undefined && overrides[k] > CAPS[k]).map((k) => `${k} ${overrides[k]} asks above the cap of ${CAPS[k]}, which a spec cannot raise`);
  const BUDGET = { ...TIERS[tier], ...overrides };
  for (const k of Object.keys(CAPS)) BUDGET[k] = Math.min(BUDGET[k], CAPS[k]);
  const nodes = g.nodes ?? [], meshes = g.meshes ?? [], acc = g.accessors ?? [];
  const tris = (p) => (p.indices !== undefined ? acc[p.indices].count : acc[p.attributes.POSITION].count) / 3;
  const draws = [];
  const lights = [];
  const L = g.extensions?.KHR_lights_punctual?.lights ?? [];
  const walk = (i, parent, vfx, cutIn = null, castIn = true) => {
    const n = nodes[i];
    const m = mul(parent, trs(n));
    const f = fx(n.extras);
    const cut = f.cutFor ? { rooms: f.cutFor, band: f.cutBand ?? null } : cutIn;
    // castShadow inherits down the tree, as the viewer and the game read it.
    const cast = 'castShadow' in f ? f.castShadow : castIn;
    const isFx = vfx || f.vfx !== undefined;
    if (n.mesh !== undefined) for (const p of meshes[n.mesh].primitives) {
      let corners;
      if (n.skin !== undefined && f.bounds) {
        // Characters carry the box they fill over the whole loop (extras.forge.bounds), so they are culled per light.
        const { min: lo, max: hi } = f.bounds;
        corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]]);
      } else {
        const a = acc[p.attributes.POSITION];
        const lo = a.min ?? [0, 0, 0], hi = a.max ?? [0, 0, 0];
        corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => apply(n.skin !== undefined ? trs({}) : m, [k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]]));
      }
      const mat = g.materials?.[p.material];
      draws.push({ name: n.name, tris: tris(p), corners, caster: !isFx && mat?.alphaMode !== 'BLEND' && cast !== false, culled: n.skin === undefined || Boolean(f.bounds), cut });
    }
    const li = n.extensions?.KHR_lights_punctual?.light;
    if (li !== undefined) {
      const d = L[li];
      const pos = apply(m, [0, 0, 0]);
      const fwd = apply(m, [0, 0, -1]).map((v, k) => v - pos[k]);
      lights.push({ name: d.name ?? n.name, type: d.type, range: d.range ?? Infinity, pos, fwd, outer: d.spot?.outerConeAngle ?? Math.PI / 4, shadow: Boolean(fx(d.extras).shadow ?? f.shadow) });
    }
    for (const c of n.children ?? []) walk(c, m, isFx, cut, cast);
  };
  for (const r of g.scenes[g.scene ?? 0].nodes) walk(r, trs({}), false);
  const sphere = (c) => { const ctr = [0, 1, 2].map((k) => (Math.min(...c.map((q) => q[k])) + Math.max(...c.map((q) => q[k]))) / 2); return { ctr, r: Math.max(...c.map((q) => Math.hypot(...q.map((x, k) => x - ctr[k])))) }; };
  for (const d of draws) d.s = sphere(d.corners);
  const top = Math.max(0, ...draws.filter((d) => d.culled).map((d) => Math.max(...d.corners.map((q) => q[1]))));

  const mainDraws = draws.length, mainTris = draws.reduce((s, d) => s + d.tris, 0);
  const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  // One light's shadow pass: draws and triangles. `inBox` narrows a directional light to a fitted box.
  const pass = (l, inBox = null, hidden = () => false) => {
    let ld = 0, lt = 0;
    const casters = draws.filter((d) => d.caster && !hidden(d) && (!d.culled || Math.hypot(...sub(d.s.ctr, l.pos)) - d.s.r <= l.range));
    if (l.type === 'point') {
      for (const d of casters) {
        const v = sub(d.s.ctr, l.pos);
        const hits = !d.culled ? 6 : AX.filter((a) => { const k = a.findIndex((x) => x !== 0), sg = a[k]; const along = v[k] * sg;
          return [0, 1, 2].filter((j) => j !== k).every((j) => (along - Math.abs(v[j])) / Math.SQRT2 >= -d.s.r) && along + d.s.r >= 0.1; }).length;
        ld += hits; lt += hits * d.tris;
      }
    } else if (l.type === 'spot') {
      const dir = norm(l.fwd);
      // Three's spot shadow camera is a square frustum with fov = 2 x outer angle; its corners reach atan(sqrt2 tan a).
      const half = Math.atan(Math.SQRT2 * Math.tan(Math.min(l.outer, 1.5)));
      for (const d of casters) {
        const v = sub(d.s.ctr, l.pos);
        const len = Math.hypot(...v);
        const ang = len <= d.s.r ? 0 : Math.acos(Math.max(-1, Math.min(1, dot(v, dir) / len))) - Math.asin(Math.min(1, d.s.r / len));
        if (!d.culled || ang <= half) { ld++; lt += d.tris; }
      }
    } else for (const d of casters) if (!inBox || !d.culled || inBox(d.s)) { ld++; lt += d.tris; }
    return { draws: ld, triangles: lt, passes: l.type === 'point' ? 6 : 1 };
  };

  let shadowDraws = 0, shadowTris = 0, shadowPasses = 0;
  const perLight = [];
  for (const l of lights.filter((x) => x.shadow)) {
    const p = pass(l);
    shadowDraws += p.draws; shadowTris += p.triangles; shadowPasses += p.passes;
    perLight.push({ name: l.name, type: l.type, draws: p.draws, triangles: p.triangles });
  }
  const plainLights = lights.filter((l) => !l.shadow && l.type !== 'directional');

  // ---- per view ----
  const views = gameViews(g).map((v) => {
    const { x, y, z } = basis(v.fwd);
    const seen = (s) => {
      const d = sub(s.ctr, v.eye);
      const depth = -dot(d, z);
      return Math.abs(dot(d, x)) <= v.xmag + s.r && Math.abs(dot(d, y)) <= v.ymag + s.r && depth >= v.znear - s.r && depth <= v.zfar + s.r;
    };
    // The default cut policy (walls-down, scale fix 2026-12-18): the low band hides level-wide and the focus room's cut
    // nodes hide, in the main pass and in every shadow map, as viewer/scene-player.js applyCut does.
    const focus = v.id.startsWith('room:') ? v.id.slice(5) : null;
    const hidden = (d) => Boolean(d.cut && (d.cut.band === 'low' || (focus && d.cut.rooms.includes(focus))));
    const vis = draws.filter((d) => !hidden(d) && (!d.culled || seen(d.s)));
    let vd = vis.length, vt = vis.reduce((s, d) => s + d.tris, 0);
    let sd = 0, st = 0;
    const foot = areaFootprint(v.area, top);
    for (const l of lights.filter((q) => q.shadow)) {
      let inBox = null;
      if (l.type === 'directional') {
        const b = basis(l.fwd);
        const u = foot.map((p) => [dot(p, b.x), dot(p, b.y)]);
        const lo = [Math.min(...u.map((q) => q[0])), Math.min(...u.map((q) => q[1]))], hi = [Math.max(...u.map((q) => q[0])), Math.max(...u.map((q) => q[1]))];
        inBox = (s) => { const a = dot(s.ctr, b.x), c = dot(s.ctr, b.y); return a + s.r >= lo[0] && a - s.r <= hi[0] && c + s.r >= lo[1] && c - s.r <= hi[1]; };
      }
      const p = pass(l, inBox, hidden);
      sd += p.draws; st += p.triangles;
    }
    // A light lights the view when its range sphere meets the view's box (the frustum test above, on the sphere).
    const lit = plainLights.filter((l) => seen({ ctr: l.pos, r: Number.isFinite(l.range) ? l.range : 1e9 })).length;
    if (debugView === v.id) v.visible = vis.map((d) => d.name);
    return { id: v.id, ...(v.visible ? { visible: v.visible } : {}), mainDraws: vd, totalDraws: vd + sd, mainTriangles: vt, totalTriangles: vt + st, lights: lit };
  });
  const worst = (k) => views.reduce((m, v) => (v[k] > (m?.[k] ?? -1) ? v : m), null);
  const figures = {
    mainDraws, totalDraws: mainDraws + shadowDraws, mainTriangles: mainTris, totalTriangles: mainTris + shadowTris,
    materials: (g.materials ?? []).length, shadowLights: perLight.length, shadowPasses, lights: plainLights.length,
    ...(views.length ? {
      viewMainDraws: worst('mainDraws').mainDraws, viewTotalDraws: worst('totalDraws').totalDraws,
      viewMainTriangles: worst('mainTriangles').mainTriangles, viewTotalTriangles: worst('totalTriangles').totalTriangles,
      viewLights: worst('lights').lights,
    } : {}),
  };
  // views: 'report' (a spec's explicit choice, shown in scenes.json) records the per-view figures without refusing.
  const limited = (k) => k in BUDGET && !(viewMode === 'report' && k.startsWith('view'));
  const viewOver = Object.keys(figures).filter((k) => k.startsWith('view') && k in BUDGET && figures[k] > BUDGET[k]).map((k) => `${k} ${figures[k].toLocaleString('en')} > ${BUDGET[k].toLocaleString('en')} (view ${worst(k[4].toLowerCase() + k.slice(5)).id})`);
  const over = [...raised, ...Object.keys(figures).filter(limited).filter((k) => figures[k] > BUDGET[k]).map((k) => {
    const v = k.startsWith('view') ? ` (view ${worst(k[4].toLowerCase() + k.slice(5)).id})` : '';
    return `${k} ${figures[k].toLocaleString('en')} > ${BUDGET[k].toLocaleString('en')}${v}`;
  })];
  return { figures, budget: { tier, views: viewMode, ...BUDGET }, over, raised, viewOver, perLight, views };
}

const isMain = process.argv[1] && new URL(import.meta.url).pathname === new URL(`file://${process.argv[1]}`).pathname;
if (isMain) {
  const { readFileSync } = await import('node:fs');
  const args = process.argv.slice(2);
  const file = args.find((a) => a.endsWith('.glb'));
  const bi = args.indexOf('--budget');
  const b = readFileSync(file);
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  const r = sceneBudget(g, bi >= 0 ? JSON.parse(readFileSync(args[bi + 1], 'utf8')) : {});
  for (const [k, v] of Object.entries(r.figures)) console.log(`${v > r.budget[k] ? 'OVER' : 'ok  '} ${k}: ${v.toLocaleString('en')} (budget ${r.budget[k]?.toLocaleString('en') ?? 'none: reported only'})`);
  for (const l of r.perLight) console.log(`  shadow ${l.name} (${l.type}): ${l.draws} draws, ${l.triangles.toLocaleString('en')} triangles`);
  for (const v of r.views) console.log(`  view ${v.id}: ${v.mainDraws} main, ${v.totalDraws} with shadows, ${v.totalTriangles.toLocaleString('en')} triangles, ${v.lights} lit lights`);
  process.exit(r.over.length ? 1 : 0);
}
