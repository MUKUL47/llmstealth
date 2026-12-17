#!/usr/bin/env node
// Writes the room kit specs (wall runs, ends, corners, T and cross pieces, and the 11 floor tiles) from one
// trim recipe, so every piece carries the same skirting, wainscot, rail, coping and panel seams.
// Trim learned from Kenney Building Kit (coping that overhangs, stepped plinth, proud frames) and KayKit Dungeon
// (timber trims, tile and plank variants). Usage: node tools/make-room-kit.mjs
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatSpec } from './format-spec.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const T = 0.125, H = 2.8;
const r4 = (v) => Math.round(v * 1e4) / 1e4;

// Across-wall widths: trims stand proud of the face on both sides.
// Chunky (art round 3): taller skirting, a fat rail and a thick coping, KayKit Dungeon's timber-trim proportions.
const TRIM = [
  { name: 'skirting', y0: 0, y1: 0.16, w: T + 0.05, slot: 'wall.edge' },
  { name: 'wainscot', y0: 0.16, y1: 0.88, w: T + 0.016, slot: 'wall.panel' },
  { name: 'rail', y0: 0.88, y1: 0.95, w: T + 0.044, slot: 'wall.edge' },
  { name: 'coping', y0: H - 0.1, y1: H, w: T + 0.07, slot: 'wall.cap' },
];

// An arm runs along `axis` (x or z) from a to b on the wall's centre line.
function arm(name, axis, a, b, { trimFrom = a, seam = false } = {}) {
  const parts = [];
  const box = (n, from, to, y0, y1, w, slot) => {
    const len = to - from, c = (from + to) / 2;
    const size = axis === 'x' ? [r4(len), r4(y1 - y0), r4(w)] : [r4(w), r4(y1 - y0), r4(len)];
    const at = axis === 'x' ? [r4(c), r4((y0 + y1) / 2), 0] : [0, r4((y0 + y1) / 2), r4(c)];
    parts.push({ name: n, type: 'box', size, at, slot });
  };
  // Two faces split at the rail: baked shading is per vertex, so the upper face needs its own bottom row to get
  // lighter at the rail and darker toward the coping (A3-6).
  box(`${name}`, a, b, 0, 0.88, T, 'wall.face');
  box(`${name}-upper`, a, b, 0.88, H - 0.1, T, 'wall.face');
  for (const t of TRIM) {
    // Arms meeting another member start their trim where that member's trim ends, so no faces overlap.
    const from = trimFrom === 'outer' ? t.w / 2 : trimFrom === 'inner' ? -t.w / 2 : a;
    box(`${name}-${t.name}`, from, b, t.y0, t.y1, t.w, t.slot);
  }
  // The thin panel seam read as noise at game zoom; the chunky kit leaves it out (fewer small parts).
  void seam;
  return parts;
}

const header = (id, label, tags, footprint, budget, extra = {}) => ({
  $schema: '../schema/spec.schema.json', specVersion: 2, id, label, tags, palette: 'llm-stealth', style: 'chunky',
  class: 'kit', ...extra, footprint, budget: { triangles: budget },
});
// low: the walls-down band (art round 4): camera-side walls stand at 0.9 m level-wide, the focus room drops to 0.3.
const WALL_CUT = { cut: { at: 0.3, low: 0.9, cap: 'wall.cap' } };
const half = 0.5, post = T / 2;

const walls = {
  'wall.straight': header('wall.straight', 'Wall, straight run (1 m, on a grid point or an edge midpoint; may be scaled along X for diagonal or arc chords). Skirting, two-tone wainscot, chair rail, overhanging coping and a mid panel seam; the cut stub is capped in wall.cap, one step darker than the wall face (the coping tone).',
    ['kit', 'wall', 'structure'], { w: 1, d: 0.2, h: H }, 420, { snap: { grid: 1, pivot: 'edge' }, ...WALL_CUT }),
  'wall.end': header('wall.end', 'Wall run end (free end or door gap): arm +X, extended 0.0625 m past the point with a dark jamb face, as the 2D walls end.',
    ['kit', 'wall', 'structure'], { w: 1, d: 0.2, h: H, fill: 0.5 }, 420, { snap: { grid: 1, pivot: 'vertex' }, ...WALL_CUT }),
  'wall.corner': header('wall.corner', 'Wall corner: arms +X and +Z. Vertex pieces: placed on a grid point; arms reach the edge midpoints, so pieces of neighbouring points meet half way.',
    ['kit', 'wall', 'structure'], { w: 1, d: 1, h: H, fill: 0.5 }, 1000, { snap: { grid: 1, pivot: 'vertex' }, ...WALL_CUT }),
  'wall.t': header('wall.t', 'Wall T-junction: arms -X, +X and +Z. Vertex pieces: placed on a grid point; arms reach the edge midpoints, so pieces of neighbouring points meet half way.',
    ['kit', 'wall', 'structure'], { w: 1, d: 1, h: H, fill: 0.5 }, 1000, { snap: { grid: 1, pivot: 'vertex' }, ...WALL_CUT }),
  'wall.cross': header('wall.cross', 'Wall crossing: four arms. Vertex pieces: placed on a grid point; arms reach the edge midpoints, so pieces of neighbouring points meet half way.',
    ['kit', 'wall', 'structure'], { w: 1, d: 1, h: H }, 1300, { snap: { grid: 1, pivot: 'vertex' }, ...WALL_CUT }),
};
// Keep each piece's existing snap and label where the spec already had them.
for (const [id, spec] of Object.entries(walls)) {
  const old = JSON.parse(readFileSync(join(ROOT, 'specs', `${id}.json`), 'utf8'));
  if (old.snap) spec.snap = old.snap;
  if (id !== 'wall.straight') spec.label = old.label;
}
walls['wall.straight'].parts = arm('run', 'x', -half, half, { seam: true });
walls['wall.end'].parts = [
  ...arm('run', 'x', -post, half),
  { name: 'jamb', type: 'decal', size: [T, H - 0.1], at: [-post, r4((H - 0.1) / 2), 0], slot: 'wall.edge', rot: [0, -90, 0] },
];
walls['wall.corner'].parts = [
  { name: 'post', type: 'box', size: [T, H - 0.1, T], at: [0, r4((H - 0.1) / 2), 0], slot: 'wall.face' },
  ...arm('arm-px', 'x', post, half, { trimFrom: 'inner' }),
  ...arm('arm-pz', 'z', post, half, { trimFrom: 'outer' }),
];
walls['wall.t'].parts = [...arm('run', 'x', -half, half), ...arm('arm-pz', 'z', post, half, { trimFrom: 'outer' })];
walls['wall.cross'].parts = [
  ...arm('run', 'x', -half, half),
  ...arm('arm-pz', 'z', post, half, { trimFrom: 'outer' }),
  ...arm('arm-nz', 'z', -half, -post),
];
// The -Z arm's trims stop where the run's trims start.
for (const p of walls['wall.cross'].parts) {
  if (!p.name.startsWith('arm-nz-') || p.name.endsWith('seam') || p.name.endsWith('-upper')) continue;
  const t = TRIM.find((x) => p.name.endsWith(x.name));
  const from = -half, to = -t.w / 2;
  p.size[2] = r4(to - from); p.at[2] = r4((from + to) / 2);
}

// Floors: the slab ends at y = 0 (conventions.floorTop); per-tile value jitter comes from the baked shading.
const floorKinds = {
  corridor: 'tile', lounge: 'tile', restroom: 'tile', vault: 'tile',
  office: 'carpet', lobby: 'plank', server: 'raised',
  stacks: 'concrete', stairwell: 'concrete', storage: 'concrete', yard: 'concrete',
};
const floorLabel = {
  tile: '2 x 2 bevelled tiles of 0.5 m over dark grout',
  carpet: '2 x 2 carpet tiles of 0.5 m, each a slightly different value',
  plank: '4 rows of planks with staggered butt joints',
  raised: '2 x 2 raised access panels with corner pins over a dark grid',
  concrete: 'two poured bays with a saw-cut joint and a few pits',
};
const floors = {};
for (const [kind, type] of Object.entries(floorKinds)) {
  const id = `floor.${kind}`, slot = `floor.${kind}`;
  const old = JSON.parse(readFileSync(join(ROOT, 'specs', `${id}.json`), 'utf8'));
  const parts = [];
  const grout = { name: 'grout', type: 'box', size: [1, 0.012, 1], at: [0, -0.014, 0], slot: 'floor.grid', bevel: 0, chunk: false };
  if (type === 'tile' || type === 'raised') {
    parts.push(grout, { name: 'tiles', type: 'bevelBox', size: [0.49, 0.02, 0.49], bevel: 0.01, chunk: false, at: [-0.25, -0.01, -0.25], slot, repeat: { count: 2, step: [0.5, 0, 0] }, mirror: 'z' });
    if (type === 'raised') parts.push({ name: 'pins', type: 'decal', size: [0.02, 0.02], at: [-0.48, 0, -0.48], rot: [-90, 0, 0], shape: 'circle', segments: 6, slot: 'metal', repeat: { count: 3, step: [0.48, 0, 0] }, mirror: 'z' });
  } else if (type === 'carpet') {
    parts.push({ name: 'tiles', type: 'box', size: [0.5, 0.02, 0.5], at: [-0.25, -0.01, -0.25], slot, bevel: 0, chunk: false, repeat: { count: 2, step: [0.5, 0, 0] }, mirror: 'z' });
  } else if (type === 'plank') {
    parts.push(grout);
    const joints = [0.32, 0.71, 0.18, 0.55];
    joints.forEach((j, row) => {
      const z = -0.375 + row * 0.25, xj = -0.5 + j;
      parts.push({ name: `plank-${row}a`, type: 'bevelBox', size: [r4(j - 0.006), 0.02, 0.242], bevel: 0.006, chunk: false, at: [r4(-0.5 + j / 2), -0.01, z], slot });
      parts.push({ name: `plank-${row}b`, type: 'bevelBox', size: [r4(1 - j - 0.006), 0.02, 0.242], bevel: 0.006, chunk: false, at: [r4(xj + (1 - j) / 2), -0.01, z], slot });
    });
  } else {
    parts.push(grout, { name: 'bay', type: 'bevelBox', size: [0.49, 0.02, 1], bevel: 0.008, chunk: false, at: [-0.25, -0.01, 0], slot, mirror: 'x' });
    parts.push({ name: 'pits', type: 'decal', size: [0.04, 0.03], at: [0.21, 0, -0.17], slot: 'floor.grid', rot: [-90, 0, 0], shape: 'circle', segments: 5, radial: { count: 3, axis: 'y', startDeg: 20 } });
  }
  floors[id] = {
    ...header(id, `Floor tile, ${kind} (${type}), 1 x 1 m: ${floorLabel[type]}. The top is the floor surface at y = 0; the slab lies below it.`,
      old.tags, { w: 1, d: 1, h: 0.025 }, type === 'plank' ? 400 : 260, { snap: old.snap }),
    parts,
  };
}

for (const [id, spec] of Object.entries({ ...walls, ...floors })) {
  writeFileSync(join(ROOT, 'specs', `${id}.json`), formatSpec(spec));
}
console.log(`wrote ${Object.keys(walls).length} wall and ${Object.keys(floors).length} floor specs`);
