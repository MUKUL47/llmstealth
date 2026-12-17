// Third-party provenance carried into the outputs: glTF asset.copyright in each glb that holds third-party
// data, SPDX-style `provenance` in the manifest, and out/CREDITS.md generated from the manifest.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const shaOf = (rel) => (existsSync(join(ROOT, rel)) ? createHash('sha256').update(readFileSync(join(ROOT, rel))).digest('hex') : null);

// CMU's terms are not an SPDX licence, so they get a LicenseRef (SPDX 2.3 clause 10.1).
export const LIBRARIES = {
  'cmu-mocap': {
    match: /^CMU/,
    name: 'CMU Graphics Lab Motion Capture Database (BVH conversion by B. Hahne)',
    spdx: 'LicenseRef-CMU-Mocap',
    url: 'http://mocap.cs.cmu.edu/',
    terms: 'Free for all uses; may be included in commercial products; may not be resold as data, even converted.',
    credit: 'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.',
  },
  'quaternius-ual': {
    match: /^Quaternius Universal Animation Library/,
    name: 'Quaternius Universal Animation Library (Standard)',
    spdx: 'CC0-1.0',
    url: 'https://quaternius.com/packs/universalanimationlibrary.html',
    credit: 'Animation: Quaternius, Universal Animation Library (CC0 1.0).',
  },
  'kaykit-anim': {
    match: /^KayKit/,
    name: 'KayKit Character Animations 1.1 (Kay Lousberg)',
    spdx: 'CC0-1.0',
    url: 'https://kaylousberg.itch.io/kaykit-character-animations',
    credit: 'Animation: Kay Lousberg, KayKit Character Animations, www.kaylousberg.com (CC0 1.0).',
  },
  '100style': {
    match: /^100STYLE/,
    name: '100STYLE locomotion dataset (I. Mason, S. Starke, T. Komura, 2022)',
    spdx: 'CC-BY-4.0',
    url: 'https://zenodo.org/records/8127870',
    credit: 'Motion: 100STYLE dataset by Ian Mason, Sebastian Starke and Taku Komura, "Real-Time Style Modelling of Human Locomotion via Feature-Wise Transformations and Local Motion Phases" (2022), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/); retargeted and trimmed for this project.',
  },
  'quaternius-ubc': {
    match: /^Quaternius Universal Base Characters/,
    name: 'Quaternius Universal Base Characters (Standard)',
    spdx: 'CC0-1.0',
    url: 'https://quaternius.com/packs/universalbasecharacters.html',
    credit: 'Base body: Quaternius, Universal Base Characters (CC0 1.0).',
  },
};
const libraryId = (name) => Object.entries(LIBRARIES).find(([, l]) => l.match.test(name))?.[0] ?? null;

let importIndex;
const importedEntry = (name) => {
  importIndex ??= readJson(join(ROOT, 'clips-imported', 'index.json')).clips;
  return importIndex.find((c) => c.name === name) ?? null;
};

function fromImported(entry) {
  const library = libraryId(entry.library);
  if (!library) throw new Error(`clips-imported/${entry.name}: unknown library "${entry.library}"; add it to engine/provenance.mjs`);
  return { origin: 'third-party', library, spdx: LIBRARIES[library].spdx, file: entry.file, sha256: shaOf(entry.file), take: entry.original };
}

// `imported` clips come from clips-imported/; a clips/ clip is third-party when it was derived from one.
export function clipProvenance(clip, { imported = false } = {}) {
  if (imported) {
    const e = importedEntry(clip.name);
    if (!e) throw new Error(`clips-imported/${clip.name}: not in clips-imported/index.json`);
    return fromImported(e);
  }
  const derived = (clip.references ?? []).join(' ').match(/clips-imported\/(\w+)\.json/)?.[1];
  if (!derived) return { origin: 'forge' };
  const e = importedEntry(derived);
  if (!e) throw new Error(`clip ${clip.name}: derived from clips-imported/${derived}.json, which index.json does not list`);
  return fromImported(e);
}

export function characterProvenance(spec) {
  if (!spec.base) return [{ origin: 'forge' }];
  const baseName = typeof spec.base === 'string' ? spec.base : spec.base.name;
  const base = readJson(join(ROOT, 'bases', `${baseName}.json`));
  const library = libraryId(base.label ?? '') ?? 'quaternius-ubc';
  const spdx = base.licence ?? LIBRARIES[library].spdx;
  const extras = (spec.base.extras ?? []).map((x) => base.extras?.[x.name]).filter(Boolean);
  return [
    { origin: 'third-party', library, spdx, file: base.source, sha256: shaOf(base.source), take: base.meshes.map((m) => m.name).join(', ') },
    ...extras.map((x) => ({ origin: 'third-party', library, spdx, file: x.source, sha256: shaOf(x.source), take: x.mesh })),
    { origin: 'forge', note: `fit onto ${base.rig}, reshaped, decimated, outfits, attachments` },
  ];
}

// The libraries behind a list of provenance records, in a stable order.
export const librariesOf = (records) => [...new Set(records.filter((p) => p.origin === 'third-party').map((p) => p.library))].sort();

export function copyrightFor(records) {
  const libs = librariesOf(records);
  if (!libs.length) return null;
  return `Contains third-party data: ${libs.map((l) => `${LIBRARIES[l].name} (${LIBRARIES[l].spdx}, ${LIBRARIES[l].url})`).join('; ')}. `
    + (libs.includes('cmu-mocap') ? `${LIBRARIES['cmu-mocap'].credit} ` : '')
    + 'See CREDITS.md.';
}

// Rewrites only the glb JSON chunk; the binary chunk is untouched. null removes the field.
export function stampCopyright(path, text) {
  const bytes = readFileSync(path);
  const jsonLen = bytes.readUInt32LE(12);
  const g = JSON.parse(bytes.subarray(20, 20 + jsonLen).toString('utf8'));
  const asset = { ...g.asset };
  delete asset.copyright;
  if (text) asset.copyright = text;
  if (JSON.stringify(asset) === JSON.stringify(g.asset)) return false;
  g.asset = asset;
  const bin = bytes.subarray(20 + jsonLen);
  let json = Buffer.from(JSON.stringify(g), 'utf8');
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + json.length + bin.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  writeFileSync(path, Buffer.concat([head, json, bin]));
  return true;
}

export function creditsText(manifest) {
  const users = new Map();
  const takes = new Map();
  const note = (records, who) => {
    for (const p of records) {
      if (p.origin !== 'third-party') continue;
      users.set(p.library, new Set([...(users.get(p.library) ?? []), who]));
      const file = p.file.split('/').pop();
      takes.set(p.library, new Set([...(takes.get(p.library) ?? []), p.take === file ? file : `${p.take} (${file})`]));
    }
  };
  for (const c of manifest.characters ?? []) note(c.provenance ?? [], c.file);
  for (const l of manifest.animationLibraries ?? []) for (const c of l.clips) note(c.provenance ? [c.provenance] : [], `${l.file} ${c.name}`);
  const lines = [
    '# Credits',
    '',
    'Generated from out/manifest.json by engine/provenance.mjs; do not edit by hand. Everything not listed here is original to asset-forge.',
    '',
  ];
  for (const id of [...users.keys()].sort()) {
    const l = LIBRARIES[id];
    lines.push(`## ${l.name}`, '', `- Licence: ${l.spdx}${l.terms ? ` (${l.terms})` : ''}`, `- Source: ${l.url}`, `- Credit line: ${l.credit}`,
      `- Used in: ${[...users.get(id)].sort().join(', ')}`, `- Takes: ${[...takes.get(id)].sort().join('; ')}`, '');
  }
  lines.push('## Tools', '', '- Three.js r187 (MIT), vendored in viewer/, renderers/three-preview/ and validate/vendor/ with its licence. Not part of any output.', '');
  return lines.join('\n');
}

export function writeCredits(manifestPath = join(ROOT, 'out', 'manifest.json')) {
  const text = creditsText(readJson(manifestPath));
  writeFileSync(join(ROOT, 'out', 'CREDITS.md'), text);
  return text;
}
