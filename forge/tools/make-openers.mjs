#!/usr/bin/env node
// Writes the opening-maker props (team/missions/CAMPAIGN-BIBLE.md 3a.3b and 3a.5): things the player uses to change what
// a guard sees, hears or does. Each has a `use` socket, a lure-origin socket (noise, sight, light or steam) and states as
// pivots or material swaps, readable from the 35-degree game camera. Chapter 2 set only; chapters 3-5 come later.
// Real proportions (read-scaled about 1.15-1.3x for the camera, as pickup.can):
//   sign.floor: A-frame wet-floor signs are 24-25 in tall, about 11.8 in wide (webstaurantstore.com Lavex 274AFRAMEYL).
//   kettle.office: 1.7 l jug kettles are about 23-27 cm tall, 21-23 cm wide, 15-17 cm deep (currys.co.uk Bosch TWK3M123GB).
//   radio.portable: a handled AM/FM portable is 234 x 122 x 82 mm (panasonic.com RF-2400DEG-K specs).
//   pickup.bottle: 330 ml long-necks are 209-227 mm tall, 58-61 mm across (productcatalogue.visy.com; croxsons.com).
//   blinds.window: sized to wall.window's glass (1.0 x 1.15 m, sill 0.9 m).
// Usage: node tools/make-openers.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatSpec } from './format-spec.mjs';

const ROOT = new URL('..', import.meta.url).pathname;

const spec = (id, label, tags, cls, footprint, budget, rest, parts) => ({
  $schema: '../schema/spec.schema.json', specVersion: 2, id, label, tags, palette: 'llm-stealth', style: 'chunky',
  class: cls, ...rest.head, snap: { grid: 1, pivot: rest.pivot ?? 'tile' }, footprint, budget: { triangles: budget },
  ...rest.tail, parts,
});

const items = [
  spec('sign.floor', 'Floor sign: a chunky yellow A-frame caution sign on a pivot node (states straight, crooked: knocked 40 degrees off square and shoved aside). A sight cue for a tidy guard; it needs light to be seen.',
    ['opener', 'sign', 'interactive', 'lure', 'sight'], 'prop', { w: 0.4, d: 0.36, h: 0.7 }, 320,
    {
      head: { state: 'straight', states: { straight: {}, crooked: { sign: { at: [0.1, 0, 0.06], rot: [0, 40, 0] } } } },
      tail: {
        signal: 'lure',
        sockets: [
          { name: 'use', at: [0, 0, 0.55], facing: '-z', note: 'Where a guard stands to straighten it.' },
          { name: 'sight', at: [0, 0.45, 0], facing: '+y', note: 'Origin of the sign_crooked sight cue.' },
        ],
        colliders: [{ name: 'frame', shape: 'box', size: [0.34, 0.66, 0.3], at: [0, 0.33, 0], node: 'sign' }],
      },
    }, [
      { name: 'sign', type: 'group', at: [0, 0, 0], pivot: 'sign', parts: [
        { name: 'panels', type: 'bevelBox', size: [0.32, 0.64, 0.035], bevel: 0.02, at: [0, 0.315, 0.075], rot: [-13, 0, 0], slot: 'cable.amber', mirror: 'z' },
        { name: 'handle', type: 'bevelBox', size: [0.34, 0.05, 0.08], bevel: 0.015, at: [0, 0.645, 0], slot: 'plastic.dark' },
        { name: 'band', type: 'decal', size: [0.26, 0.07], at: [0, 0.44, 0.066], rot: [-13, 0, 0], slot: 'plastic.dark', mirror: 'z' },
        { name: 'mark', type: 'decal', shape: 'circle', segments: 8, size: [0.13, 0.13], at: [0, 0.25, 0.11], rot: [-13, 0, 0], slot: 'plastic.dark', mirror: 'z' },
        { name: 'lure-strip', type: 'decal', size: [0.26, 0.04], at: [0, 0.6705, 0], rot: [-90, 0, 0], slot: 'sig.lure' },
      ] },
    ]),

  spec('kettle.office', 'Office kettle: a fat white jug on a dark base, chunky handle and a lit switch. The lid is a pivot node (states idle, boiling: lid lifted and rattling, switch amber; a steam socket at the spout for the puff effect).',
    ['opener', 'kitchen', 'interactive', 'lure', 'noise'], 'item', { w: 0.34, d: 0.22, h: 0.31 }, 300,
    {
      head: { state: 'idle', states: { idle: {}, boiling: { lid: { at: [0.01, 0.29, 0], rot: [0, 0, 12] } } } },
      tail: {
        materialStates: { boiling: { 'lit.off': 'lit.warn' } },
        signal: 'lure',
        sockets: [
          { name: 'use', at: [0, 0, 0.5], facing: '-z', note: 'Stand spot at the counter; the kettle sits on a counter top, so drop this to the floor.' },
          { name: 'noise', at: [0, 0.15, 0], facing: '+y', note: 'Origin of the kettle_boil lure.' },
          { name: 'steam', at: [0.15, 0.27, 0], facing: '+y', note: 'Spout tip: where the steam puff effect plays while boiling.' },
        ],
        colliders: [{ name: 'jug', shape: 'cylinder', radius: 0.11, height: 0.3, at: [0, 0.15, 0] }],
      },
    }, [
      { name: 'base', type: 'cylinder', radius: 0.105, height: 0.03, segments: 8, at: [0, 0.015, 0], slot: 'plastic.dark' },
      { name: 'jug', type: 'lathe', profile: [[0, 0.03], [0.1, 0.03], [0.095, 0.22], [0.075, 0.265], [0, 0.265]], segments: 8, at: [0, 0, 0], slot: 'plastic.light.edge' },
      { name: 'spout', type: 'bevelBox', size: [0.07, 0.05, 0.06], bevel: 0.015, at: [0.11, 0.235, 0], rot: [0, 0, 25], slot: 'plastic.light.edge' },
      { name: 'handle', type: 'bevelBox', size: [0.045, 0.2, 0.05], bevel: 0.015, at: [-0.135, 0.15, 0], slot: 'plastic.dark' },
      { name: 'handle-top', type: 'box', size: [0.06, 0.04, 0.045], at: [-0.11, 0.245, 0], slot: 'plastic.dark' },
      { name: 'handle-foot', type: 'box', size: [0.05, 0.035, 0.045], at: [-0.11, 0.065, 0], slot: 'plastic.dark' },
      { name: 'switch', type: 'bevelBox', size: [0.06, 0.03, 0.05], bevel: 0.008, at: [-0.13, 0.28, 0], slot: 'lit.off' },
      { name: 'lid', type: 'group', at: [0, 0.265, 0], pivot: 'lid', parts: [
        { name: 'cap', type: 'cylinder', radius: 0.07, height: 0.025, segments: 8, at: [0, 0.0125, 0], slot: 'plastic.dark' },
        { name: 'lure-dot', type: 'decal', shape: 'circle', segments: 8, size: [0.07, 0.07], at: [0, 0.026, 0], rot: [-90, 0, 0], slot: 'sig.lure' },
      ] },
    ]),

  spec('blinds.window', 'Window blinds for wall.window: a headrail with a slat sheet on a pivot node (states open: drawn up into a stack under the headrail; shut: dropped over the glass). Place at the same edge spot as the wall.window it covers. A floor patch shows the window light while open. Sight blocker when shut; no lure.',
    ['opener', 'window', 'interactive', 'sight-blocker'], 'prop', { w: 1, d: 1.2, h: 2.1, fill: 0.02 }, 300,
    {
      pivot: 'edge',
      // Groups take no scale, so the rest pose is the drawn-up stack and `shut` stretches it 10x down the glass.
      head: { state: 'open', states: { open: {}, shut: { slats: { scale: [1, 10, 1] } } } },
      tail: {
        materialStates: { shut: { 'window.line': 'lit.off' } },
        signal: 'use',
        cut: { at: 0.3, low: 0.9 },
        sockets: [
          { name: 'use', at: [0, 0, 0.55], facing: '-z', note: 'Where a character stands to work the cord.' },
          { name: 'cord', at: [0.43, 1.25, 0.13], facing: '+z' },
          { name: 'light', at: [0, 1.5, 0.1], facing: '+z', note: 'The window light the blinds gate (daylight, E47): on while open.' },
        ],
        colliders: [],
      },
    }, [
      { name: 'headrail', type: 'bevelBox', size: [0.98, 0.07, 0.07], bevel: 0.015, at: [0, 2.035, 0.125], slot: 'plastic.light' },
      { name: 'slats', type: 'group', at: [0, 2.0, 0.12], pivot: 'slats', parts: [
        { name: 'sheet', type: 'bevelBox', size: [0.94, 0.1, 0.03], bevel: 0.004, at: [0, -0.05, 0], slot: 'plastic.light.edge' },
        { name: 'lines', type: 'decal', size: [0.9, 0.007], at: [0, -0.02, 0.0155], slot: 'plastic.light.dark', repeat: { count: 3, step: [0, -0.028, 0] } },
      ] },
      { name: 'cord', type: 'cylinder', radius: 0.008, height: 0.72, segments: 6, at: [0.43, 1.64, 0.13], slot: 'plastic.light.dark', chunk: false },
      { name: 'tassel', type: 'bevelBox', size: [0.04, 0.08, 0.04], bevel: 0.01, at: [0.43, 1.25, 0.13], slot: 'plastic.light' },
      { name: 'light-patch', type: 'decal', size: [0.9, 0.4], at: [0, 0.004, 0.38], rot: [-90, 0, 0], slot: 'window.line' },
      { name: 'badge', type: 'decal', size: [0.5, 0.05], at: [0, 0.006, 0.12], rot: [-90, 0, 0], slot: 'sig.use' },
    ]),

  spec('pickup.bottle', 'Glass bottle (pick-up, throwable): read-scaled to 0.29 m, green glass, paper label, lure-mint cap. Smashed, it becomes pickup.bottle.shards.',
    ['item', 'pickup', 'throwable', 'interactive', 'opener'], 'item', { w: 0.09, d: 0.09, h: 0.3 }, 160,
    {
      head: { state: 'whole' },
      tail: {
        signal: 'lure',
        sockets: [
          { name: 'use', at: [0, 0, 0.4], facing: '-z' },
          { name: 'noise', at: [0, 0.05, 0], facing: '+y', note: 'Origin of the bottle_smash lure where it lands.' },
        ],
        colliders: [{ name: 'bottle', shape: 'cylinder', radius: 0.04, height: 0.29, at: [0, 0.145, 0] }],
      },
    }, [
      { name: 'bottle', type: 'lathe', profile: [[0, 0], [0.036, 0], [0.04, 0.012], [0.04, 0.17], [0.032, 0.2], [0.016, 0.235], [0.016, 0.272], [0, 0.272]], segments: 10, at: [0, 0, 0], slot: 'olive' },
      { name: 'cap', type: 'cylinder', radius: 0.02, height: 0.014, segments: 8, at: [0, 0.279, 0], slot: 'sig.lure' },
      { name: 'label', type: 'decal', size: [0.05, 0.07], at: [0, 0.1, 0.0405], slot: 'paper' },
    ]),

  spec('pickup.bottle.shards', 'Smashed bottle: a wet patch, scattered green shards and the broken neck. A permanent trace (bottle_smash leaves evidence); not a pick-up.',
    ['item', 'trace', 'opener', 'decal'], 'item', { w: 0.44, d: 0.4, h: 0.04 }, 160,
    {
      head: { variantOf: 'pickup.bottle', state: 'smashed' },
      tail: {
        sockets: [
          { name: 'use', at: [0, 0, 0.4], facing: '-z' },
          { name: 'noise', at: [0, 0.05, 0], facing: '+y', note: 'Origin of the bottle_smash lure where it lands.' },
        ],
        colliders: [],
      },
    }, [
      { name: 'wet', type: 'decal', shape: 'circle', segments: 10, size: [0.38, 0.3], at: [0, 0.003, 0], rot: [-90, 0, 0], slot: 'putty.dark' },
      { name: 'neck', type: 'cylinder', radius: 0.02, height: 0.1, segments: 8, axis: 'x', at: [0.12, 0.02, 0.06], rot: [0, 30, 0], slot: 'olive', chunk: false },
      { name: 'shard-a', type: 'box', size: [0.07, 0.016, 0.05], at: [-0.08, 0.008, 0.03], rot: [0, 25, 0], slot: 'olive', chunk: false },
      { name: 'shard-b', type: 'box', size: [0.06, 0.016, 0.04], at: [0.02, 0.008, -0.09], rot: [0, -40, 0], slot: 'olive', chunk: false },
      { name: 'shard-c', type: 'box', size: [0.05, 0.016, 0.035], at: [-0.13, 0.008, -0.07], rot: [0, 70, 0], slot: 'olive.edge', chunk: false },
      { name: 'shard-d', type: 'box', size: [0.045, 0.016, 0.03], at: [0.16, 0.008, -0.04], rot: [0, 10, 0], slot: 'olive.edge', chunk: false },
      { name: 'base-ring', type: 'cylinder', radius: 0.04, height: 0.03, segments: 10, at: [-0.02, 0.015, 0.1], slot: 'olive', chunk: false },
      { name: 'label-scrap', type: 'decal', size: [0.05, 0.04], at: [0.06, 0.017, -0.02], rot: [-90, 20, 0], slot: 'paper' },
    ]),

  spec('radio.portable', 'Portable radio: a chunky brick-red set with a carry handle, a big speaker grille and a tuning window on top. The aerial is a pivot node (states off: folded flat, dial dark; on: aerial up, dial lit warm).',
    ['opener', 'radio', 'interactive', 'lure', 'noise'], 'item', { w: 0.38, d: 0.16, h: 0.29 }, 300,
    {
      head: { state: 'off', states: { off: {}, on: { antenna: { rot: [0, 0, 25] } } } },
      tail: {
        materialStates: { on: { 'lit.off': 'lit.office' } },
        signal: 'lure',
        sockets: [
          { name: 'use', at: [0, 0, 0.45], facing: '-z', note: 'Stand spot; on a shelf or table, drop this to the floor.' },
          { name: 'noise', at: [-0.08, 0.1, 0.07], facing: '+z', note: 'Speaker: origin of the radio_on lure.' },
        ],
        colliders: [{ name: 'body', shape: 'box', size: [0.34, 0.2, 0.12], at: [0, 0.1, 0] }],
      },
    }, [
      { name: 'body', type: 'bevelBox', size: [0.34, 0.2, 0.12], bevel: 0.025, at: [0, 0.1, 0], slot: 'paint.red' },
      { name: 'grille', type: 'decal', shape: 'circle', segments: 10, size: [0.15, 0.15], at: [-0.08, 0.1, 0.0605], slot: 'metal.dark' },
      { name: 'cone', type: 'decal', shape: 'circle', segments: 8, size: [0.06, 0.06], at: [-0.08, 0.1, 0.0625], slot: 'steel' },
      { name: 'dial-face', type: 'decal', size: [0.11, 0.05], at: [0.09, 0.13, 0.0605], slot: 'lit.off' },
      { name: 'knobs', type: 'cylinder', radius: 0.018, height: 0.02, segments: 8, axis: 'z', at: [0.06, 0.06, 0.07], slot: 'plastic.dark', repeat: { count: 2, step: [0.06, 0, 0] } },
      { name: 'tuning', type: 'decal', size: [0.16, 0.045], at: [0.05, 0.2005, 0.02], rot: [-90, 0, 0], slot: 'lit.off' },
      { name: 'posts', type: 'box', size: [0.035, 0.06, 0.035], at: [-0.12, 0.23, -0.02], slot: 'plastic.dark', mirror: 'x' },
      { name: 'handle', type: 'bevelBox', size: [0.28, 0.035, 0.04], bevel: 0.012, at: [0, 0.27, -0.02], slot: 'plastic.dark' },
      { name: 'lure-strip', type: 'decal', size: [0.18, 0.025], at: [0, 0.2885, -0.02], rot: [-90, 0, 0], slot: 'sig.lure' },
      // Rest pose (off) folds the aerial flat along the top, pointing -X; `on` swings it up.
      { name: 'antenna', type: 'group', at: [0.15, 0.215, -0.045], rot: [0, 0, 90], pivot: 'antenna', parts: [
        { name: 'rod', type: 'cylinder', radius: 0.008, height: 0.3, segments: 6, at: [0, 0.15, 0], slot: 'steel.edge', chunk: false },
        { name: 'tip', type: 'cylinder', radius: 0.014, height: 0.02, segments: 6, at: [0, 0.3, 0], slot: 'steel.edge', chunk: false },
      ] },
    ]),
];

for (const s of items) writeFileSync(join(ROOT, 'specs', `${s.id}.json`), formatSpec(s));
console.log(`wrote ${items.length} opener specs`);
