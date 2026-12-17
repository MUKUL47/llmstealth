// Shared by the tools/export-hub*.mjs scripts. The hub's artifact server refuses .glb, so each model goes to the hub
// as a standard embedded .gltf: the GLB's JSON chunk with its BIN chunk as a base64 data-URI buffer (glTF 2.0 core,
// any loader opens it; round-4 tech TI4-5). `--wrap` on a hub tool writes the old {sha256, glbBase64} JSON wrapper
// instead, for a server that refuses .gltf too.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';

export function glbToGltf(glb) {
  const jsonLen = glb.readUInt32LE(12);
  const g = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
  const at = 20 + jsonLen;
  if (at < glb.length && g.buffers?.length) {
    const bin = glb.subarray(at + 8, at + 8 + glb.readUInt32LE(at));
    g.buffers[0] = { ...g.buffers[0], uri: `data:application/octet-stream;base64,${bin.toString('base64')}` };
  }
  return JSON.stringify(g);
}

export const wrapMode = () => process.argv.includes('--wrap');

// Writes out/<file> to the hub as <name>.gltf (or <name>.glb.json with --wrap); returns the hub-relative path and size.
export function toHub(root, hub, file) {
  const glb = readFileSync(join(root, 'out', file));
  const outFile = wrapMode() ? `${file}.json` : file.replace(/\.glb$/, '.gltf');
  const text = wrapMode() ? JSON.stringify({ sha256: createHash('sha256').update(glb).digest('hex'), glbBase64: glb.toString('base64') }) : glbToGltf(glb);
  mkdirSync(dirname(join(hub, 'out', outFile)), { recursive: true });
  writeFileSync(join(hub, 'out', outFile), text);
  return { file: outFile, bytes: text.length };
}
