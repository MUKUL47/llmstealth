#!/usr/bin/env node
// Writes the set-dressing pack (specs/dress.*.json): chunky small clutter for desks, shelves, floors and walls,
// placed by `scatter_*` sockets on furniture (desk, table, shelf tops) or by hand on walls.
// Learned from KayKit Furniture Bits and Dungeon Remastered (clutter on every surface, wall hangings, one chunky
// shape per item) and Synty POLYGON Office (paper stacks, binders, mugs, phones, lamps, signs, clocks).
// Usage: node tools/make-dressing.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatSpec } from './format-spec.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
// Wall pieces: the back sits on the wall face at the tile's -Z edge (as light.switch), above the wainscot rail.
const WALL = -0.4375;

const spec = (id, label, tags, footprint, budget, parts, extra = {}) => ({
  $schema: '../schema/spec.schema.json', specVersion: 2, id, label, tags: ['dressing', ...tags], palette: 'llm-stealth', style: 'chunky',
  class: 'item', snap: { grid: 1, pivot: 'tile' }, footprint, budget: { triangles: budget }, ...extra, parts,
});

const items = [
  spec('dress.paper.stack', 'Paper stack: three fat sheets, slightly turned, with a clip on top. Desk or shelf scatter.', ['desk', 'paper'],
    { w: 0.36, d: 0.28, h: 0.1 }, 200, [
      { name: 'sheets', type: 'bevelBox', size: [0.3, 0.02, 0.22], bevel: 0.006, at: [0, 0.01, 0], slot: 'paper', repeat: { count: 3, step: [0, 0.022, 0] } },
      { name: 'skew', type: 'bevelBox', size: [0.3, 0.02, 0.22], bevel: 0.006, at: [0.01, 0.075, 0.005], rot: [0, 7, 0], slot: 'paper' },
      { name: 'clip', type: 'box', size: [0.08, 0.012, 0.05], at: [0, 0.09, -0.085], slot: 'metal.edge', chunk: false },
    ]),
  spec('dress.binder.row', 'Binder row: four chunky ring binders standing on a shelf, one leaning, labels on the spines.', ['shelf', 'binder'],
    { w: 0.44, d: 0.3, h: 0.34 }, 200, [
      { name: 'binders', type: 'bevelBox', size: [0.07, 0.3, 0.28], bevel: 0.012, at: [-0.16, 0.15, 0], slot: 'fabric', repeat: { count: 3, step: [0.08, 0, 0] } },
      { name: 'leaning', type: 'bevelBox', size: [0.07, 0.3, 0.28], bevel: 0.012, at: [0.12, 0.155, 0], rot: [0, 0, -16], slot: 'olive' },
      { name: 'labels', type: 'decal', size: [0.04, 0.08], at: [-0.16, 0.2, 0.141], slot: 'paper', repeat: { count: 3, step: [0.08, 0, 0] } },
    ]),
  spec('dress.mug', 'Mug: a fat cylinder with a ring handle. Desk scatter.', ['desk', 'mug'],
    { w: 0.2, d: 0.12, h: 0.12 }, 200, [
      { name: 'body', type: 'cylinder', radius: 0.05, height: 0.11, bevel: 0.012, bevelSegments: 2, segments: 10, at: [0, 0.055, 0], slot: 'clay' },
      { name: 'coffee', type: 'decal', shape: 'circle', segments: 10, size: [0.08, 0.08], at: [0, 0.111, 0], rot: [-90, 0, 0], slot: 'putty.dark' },
      { name: 'handle', type: 'torus', radius: 0.028, tube: 0.011, segments: 8, tubeSegments: 4, axis: 'z', at: [0.06, 0.06, 0], slot: 'clay' },
    ]),
  spec('dress.lamp.desk', 'Desk lamp: weighted base, one bent arm and a cone shade with a lit bulb; a pool source for scenes. The shade is a pivot node (states on, off: bulb and top glow dark; turned: the head tipped forward to light the room instead of the desk).', ['desk', 'lamp', 'light'],
    { w: 0.3, d: 0.34, h: 0.46 }, 260, [
      { name: 'base', type: 'cylinder', radius: 0.1, height: 0.04, bevel: 0.015, bevelSegments: 2, segments: 10, at: [0, 0.02, 0], slot: 'steel' },
      { name: 'arm', type: 'box', size: [0.04, 0.32, 0.04], at: [0, 0.19, -0.03], rot: [-12, 0, 0], slot: 'steel.edge' },
      { name: 'head', type: 'group', at: [0, 0.38, 0.05], pivot: 'head', parts: [
        { name: 'shade', type: 'lathe', profile: [[0.02, 0.33], [0.11, 0.33], [0.05, 0.44], [0.02, 0.44]], segments: 10, at: [0, -0.38, 0], slot: 'cable.amber' },
        { name: 'bulb', type: 'decal', shape: 'circle', segments: 10, size: [0.16, 0.16], at: [0, -0.051, 0], rot: [90, 0, 0], slot: 'lit.office' },
        // The bulb faces down, so the fixed camera reads on/off from this glow over the shade's top vent.
        { name: 'glow', type: 'decal', shape: 'circle', segments: 8, size: [0.05, 0.05], at: [0, 0.061, 0], rot: [-90, 0, 0], slot: 'lit.office' },
      ] },
    ], {
      state: 'on', states: { on: {}, off: {}, turned: { head: { rot: [-70, 0, 0] } } },
      materialStates: { off: { 'lit.office': 'lit.off' } },
      sockets: [
        { name: 'light', at: [0, 0.32, 0.05], facing: '-y', note: 'Where a scene puts the lamp\'s point light (about 6-10 cd), states on.' },
        { name: 'light_turned', at: [0, 0.363, 0.098], facing: '+z', note: 'The lamp\'s light in the turned state: a spot aimed across the room (lamp_moved).' },
        { name: 'use', at: [0, 0, 0.5], facing: '-z', note: 'Stand spot in front of the desk; the lamp sits on the desk top, so drop this to the floor.' },
      ],
    }),
  spec('dress.phone.desk', 'Desk phone: wedge body, fat handset and a lit line key. The handset is a pivot node (states idle, ringing: line key amber; offhook: handset laid on the desk beside the phone).', ['desk', 'phone'],
    { w: 0.24, d: 0.22, h: 0.12 }, 160, [
      { name: 'body', type: 'extrude', depth: 0.2, rot: [0, 90, 0], profile: [[-0.1, 0], [0.1, 0], [0.1, 0.05], [-0.1, 0.08]], at: [0, 0, 0], slot: 'plastic.dark' },
      { name: 'handset', type: 'group', at: [0, 0.09, -0.04], pivot: 'handset', parts: [
        { name: 'grip', type: 'bevelBox', size: [0.2, 0.035, 0.06], bevel: 0.015, at: [0, 0, 0], rot: [6, 0, 0], slot: 'plastic' },
      ] },
      { name: 'keys', type: 'decal', size: [0.12, 0.06], at: [-0.02, 0.071, 0.05], rot: [-81, 0, 0], slot: 'plastic.edge' },
      { name: 'line', type: 'decal', size: [0.045, 0.045], at: [0.07, 0.072, 0.05], rot: [-81, 0, 0], slot: 'lit.ok' },
    ], {
      state: 'idle', states: { idle: {}, ringing: {}, offhook: { handset: { at: [0.2, 0.018, 0.02], rot: [0, 64, 0] } } },
      materialStates: { ringing: { 'lit.ok': 'lit.warn' } },
      sockets: [
        { name: 'use', at: [0, 0, 0.5], facing: '-z', note: 'Stand spot in front of the desk; the phone sits on the desk top, so drop this to the floor.' },
        { name: 'noise', at: [0, 0.08, 0], facing: '+y', note: 'Origin of the phone_ring lure.' },
      ],
    }),
  spec('dress.box.archive', 'Archive box: cardboard box with an overhanging lid, a hand hole and a white label. Shelf or floor scatter.', ['shelf', 'ground', 'box'],
    { w: 0.44, d: 0.34, h: 0.3 }, 140, [
      { name: 'box', type: 'bevelBox', size: [0.4, 0.26, 0.3], bevel: 0.015, at: [0, 0.13, 0], slot: 'cardboard' },
      { name: 'lid', type: 'bevelBox', size: [0.42, 0.05, 0.32], bevel: 0.015, at: [0, 0.27, 0], slot: 'cardboard.edge' },
      { name: 'label', type: 'decal', size: [0.16, 0.08], at: [-0.06, 0.15, 0.151], slot: 'paper' },
      { name: 'hole', type: 'decal', size: [0.09, 0.035], at: [0.11, 0.17, 0.151], slot: 'putty.dark' },
    ]),
  spec('dress.box.stack', 'Archive box stack: two boxes, the top one turned, for floors and corners.', ['ground', 'box'],
    { w: 0.52, d: 0.44, h: 0.58 }, 280, [
      { name: 'low', type: 'bevelBox', size: [0.4, 0.28, 0.3], bevel: 0.015, at: [0, 0.14, 0], slot: 'cardboard' },
      { name: 'low-label', type: 'decal', size: [0.16, 0.08], at: [-0.06, 0.15, 0.151], slot: 'paper' },
      { name: 'high', type: 'bevelBox', size: [0.4, 0.28, 0.3], bevel: 0.015, at: [0.02, 0.42, 0.02], rot: [0, 18, 0], slot: 'cardboard.edge' },
      { name: 'tape', type: 'decal', size: [0.42, 0.05], at: [0.02, 0.561, 0.02], rot: [-90, 18, 0], slot: 'putty' },
    ]),
  spec('dress.clipboard', 'Clipboard with a sheet and a fat clip, lying flat. Desk scatter.', ['desk', 'paper'],
    { w: 0.28, d: 0.36, h: 0.05 }, 100, [
      { name: 'board', type: 'bevelBox', size: [0.24, 0.015, 0.32], bevel: 0.006, at: [0, 0.0075, 0], slot: 'wood', chunk: false },
      { name: 'sheet', type: 'decal', size: [0.2, 0.26], at: [0, 0.016, 0.02], rot: [-90, 0, 0], slot: 'paper' },
      { name: 'clip', type: 'bevelBox', size: [0.1, 0.03, 0.05], bevel: 0.01, at: [0, 0.025, -0.14], slot: 'steel.edge' },
    ]),
  spec('dress.plant.small', 'Small desk plant: clay pot and three chunky leaves.', ['desk', 'plant'],
    { w: 0.2, d: 0.2, h: 0.28 }, 200, [
      { name: 'pot', type: 'lathe', profile: [[0, 0], [0.06, 0], [0.075, 0.11], [0, 0.11]], segments: 10, at: [0, 0, 0], slot: 'clay' },
      { name: 'leaves', type: 'bevelBox', size: [0.05, 0.14, 0.03], bevel: 0.012, at: [0, 0.17, 0.03], rot: [20, 0, 0], radial: { count: 3, axis: 'y' }, slot: 'foliage' },
    ]),
  spec('dress.cable.run', 'Floor cable run: two fat cables under a taped cover strip, 1 m. Floor scatter along walls.', ['ground', 'cable'],
    { w: 1, d: 0.16, h: 0.04 }, 80, [
      { name: 'cover', type: 'bevelBox', size: [0.96, 0.025, 0.12], bevel: 0.01, at: [0, 0.0125, 0], slot: 'plastic.dark', chunk: false },
      { name: 'stripe', type: 'decal', size: [0.9, 0.03], at: [0, 0.026, 0], rot: [-90, 0, 0], slot: 'cable.amber' },
    ]),
  spec('dress.sign.exit', 'Exit sign: a lit box on the wall over a door, a green running figure field. Wall-mounted at 2.2 m.', ['wall', 'sign', 'light'],
    { w: 0.44, d: 1, h: 2.4, fill: 0.05 }, 80, [
      { name: 'box', type: 'bevelBox', size: [0.4, 0.18, 0.08], bevel: 0.02, at: [0, 2.2, WALL + 0.04], slot: 'plastic.light' },
      { name: 'face', type: 'decal', size: [0.34, 0.12], at: [0, 2.2, WALL + 0.081], slot: 'lit.exit' },
    ]),
  spec('dress.clock.wall', 'Wall clock: fat rim, pale face and two dark hands. Wall-mounted at 2.0 m.', ['wall', 'clock'],
    { w: 0.4, d: 1, h: 2.2, fill: 0.05 }, 200, [
      { name: 'rim', type: 'cylinder', radius: 0.17, height: 0.06, bevel: 0.02, bevelSegments: 2, segments: 14, axis: 'z', at: [0, 2.0, WALL + 0.03], slot: 'steel' },
      { name: 'face', type: 'decal', shape: 'circle', segments: 14, size: [0.27, 0.27], at: [0, 2.0, WALL + 0.061], slot: 'paper' },
      { name: 'hour', type: 'decal', size: [0.03, 0.08], at: [0.02, 2.03, WALL + 0.062], rot: [0, 0, -35], layer: 1, slot: 'putty.dark' },
      { name: 'minute', type: 'decal', size: [0.025, 0.11], at: [-0.01, 1.95, WALL + 0.062], rot: [0, 0, 160], layer: 1, slot: 'putty.dark' },
    ]),
  spec('dress.board.notice', 'Notice board: cork panel in a wood frame with pinned sheets. Wall-mounted, centre at 1.5 m.', ['wall', 'board'],
    { w: 0.9, d: 1, h: 1.85, fill: 0.04 }, 120, [
      { name: 'frame', type: 'bevelBox', size: [0.86, 0.6, 0.04], bevel: 0.015, at: [0, 1.5, WALL + 0.02], slot: 'wood.edge' },
      { name: 'cork', type: 'decal', size: [0.78, 0.52], at: [0, 1.5, WALL + 0.041], slot: 'cardboard' },
      { name: 'sheets', type: 'decal', size: [0.16, 0.22], at: [-0.25, 1.53, WALL + 0.042], layer: 1, slot: 'paper', repeat: { count: 3, step: [0.24, -0.03, 0] } },
      { name: 'memo', type: 'decal', size: [0.12, 0.12], at: [0.05, 1.33, WALL + 0.042], rot: [0, 0, 8], layer: 2, slot: 'cable.amber' },
    ]),
  spec('dress.extinguisher', 'Fire extinguisher on a wall bracket: a fat red cylinder with a black hose. Floor or wall.', ['wall', 'safety'],
    { w: 0.3, d: 1, h: 0.75, fill: 0.05 }, 280, [
      { name: 'body', type: 'cylinder', radius: 0.08, height: 0.5, bevel: 0.03, bevelSegments: 2, segments: 10, at: [0, 0.4, WALL + 0.1], slot: 'paint.red' },
      { name: 'head', type: 'box', size: [0.06, 0.08, 0.06], at: [0, 0.69, WALL + 0.1], slot: 'plastic.dark' },
      { name: 'hose', type: 'box', size: [0.04, 0.3, 0.04], at: [0.09, 0.52, WALL + 0.13], rot: [0, 0, 8], slot: 'plastic.dark' },
      { name: 'bracket', type: 'box', size: [0.12, 0.04, 0.04], at: [0, 0.48, WALL + 0.02], slot: 'steel' },
    ]),
  spec('dress.vent.wall', 'Wall vent: a chunky grille with four slats, high on the wall.', ['wall', 'vent'],
    { w: 0.6, d: 1, h: 2.5, fill: 0.05 }, 120, [
      { name: 'frame', type: 'bevelBox', size: [0.56, 0.34, 0.05], bevel: 0.015, at: [0, 2.25, WALL + 0.025], slot: 'steel.edge' },
      { name: 'slats', type: 'box', size: [0.48, 0.04, 0.03], at: [0, 2.13, WALL + 0.055], rot: [30, 0, 0], slot: 'steel', repeat: { count: 4, step: [0, 0.08, 0] } },
    ]),
];

for (const s of items) writeFileSync(join(ROOT, 'specs', `${s.id}.json`), formatSpec(s));
console.log(`wrote ${items.length} dressing specs`);
