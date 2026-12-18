// Baked lamp occlusion for scenes (light-merge fix, 2026-12-18): set lamps cast no real-time shadow (the budget is two
// shadow lights, the moon and one torch), so without this their light reaches the floor behind the service lift and
// the tall shelves, where the sim's light map says dark.
//
// The answer is the shadowmask idea (Unity Mixed Lighting, Shadowmask mode): occlusion per light baked into a texture,
// one light per channel, lights whose ranges never overlap sharing a channel. Ours is top-down in world XZ instead of
// lightmap UV, because the sim's light rule is 2D too (a tall solid on the line from the lamp's tile blocks it), so
// the floor, the props and the characters all read one texel by their world XZ. Each lamp also carries its 2D
// visibility polygon (Red Blob Games, "2d Visibility"), the vector form any engine or a CPU light meter can use.
//
// Blockers: every placement whose asset stands on the floor and reaches BLOCK_H, or is tagged blocks-sight. Doors,
// shutters and gates are left out (they open at run time), so are glass, mesh partitions, exits and dressing items.
// Footprints come from the asset's physics boxes (columns stay columns), else its bounds.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

export const LIGHT_MASK = { texelsPerMetre: 8, supersample: 2, blockHeight: 1.8, rays: 720, simplify: 0.02 };
const SEE_THROUGH = ['door', 'glass', 'mesh'];

const r3 = (v) => Math.round(v * 1000) / 1000 + 0;

// World-XZ convex quads, one per physics box (or the bounds) of each blocking placement.
export function lightBlockers(spec, manifest, outDir, opts = {}) {
  const { blockHeight } = { ...LIGHT_MASK, ...opts };
  const assets = new Map(manifest.assets.map((a) => [a.id, a]));
  const quads = [];
  const files = new Set();
  for (const p of spec.placements ?? []) {
    if (!p.at) continue;
    const a = assets.get(p.asset);
    if (!a?.bounds || a.class === 'item') continue;
    const tags = a.tags ?? [];
    if (tags.some((t) => SEE_THROUGH.includes(t)) || (tags.includes('exit') && a.class !== 'vehicle')) continue;
    const s = Array.isArray(p.scale) ? p.scale : [p.scale ?? 1, p.scale ?? 1, p.scale ?? 1];
    const top = a.bounds.max[1] * s[1], foot = a.bounds.min[1] * s[1];
    if (foot > 0.3 || !(tags.includes('blocks-sight') || top >= blockHeight)) continue;
    let boxes = [];
    const phys = join(outDir, a.file.replace(/\.glb$/, '.physics.json'));
    if (existsSync(phys)) {
      files.add(phys);
      const nodes = new Map((a.nodes ?? []).map((n) => [n.name, n]));
      const offset = (name) => { const o = [0, 0, 0]; for (let n = nodes.get(name); n; n = nodes.get(n.parent)) n.translation.forEach((v, k) => { o[k] += v; }); return o; };
      for (const sh of JSON.parse(readFileSync(phys, 'utf8')).shapes ?? []) {
        if (sh.shape !== 'box') continue;
        const o = offset(sh.node);
        boxes.push({ cx: sh.translation[0] + o[0], cz: sh.translation[2] + o[2], hx: sh.size[0] / 2, hz: sh.size[2] / 2 });
      }
    }
    if (!boxes.length) boxes = [{ cx: (a.bounds.min[0] + a.bounds.max[0]) / 2, cz: (a.bounds.min[2] + a.bounds.max[2]) / 2, hx: (a.bounds.max[0] - a.bounds.min[0]) / 2, hz: (a.bounds.max[2] - a.bounds.min[2]) / 2 }];
    const t = ((p.rotY ?? 0) * Math.PI) / 180, c = Math.cos(t), sn = Math.sin(t);
    // rotY turns +Z to +X: x' = x cos + z sin, z' = -x sin + z cos (scene schema).
    const xf = (x, z) => [p.at[0] + (x * s[0]) * c + (z * s[2]) * sn, p.at[2] - (x * s[0]) * sn + (z * s[2]) * c];
    for (const b of boxes) {
      quads.push({ id: p.id, pts: [xf(b.cx - b.hx, b.cz - b.hz), xf(b.cx + b.hx, b.cz - b.hz), xf(b.cx + b.hx, b.cz + b.hz), xf(b.cx - b.hx, b.cz + b.hz)] });
    }
  }
  for (const q of quads) {
    const xs = q.pts.map((p) => p[0]), zs = q.pts.map((p) => p[1]);
    q.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  }
  quads.files = [...files].sort();
  return quads;
}

const cross = (ax, az, bx, bz) => ax * bz - az * bx;
function inside(q, x, z) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, az] = q.pts[i], [bx, bz] = q.pts[(i + 1) % 4];
    const c = cross(bx - ax, bz - az, x - ax, z - az);
    if (Math.abs(c) < 1e-9) continue;
    if (sign === 0) sign = Math.sign(c); else if (Math.sign(c) !== sign) return false;
  }
  return true;
}
// Parameter t in (0, 1] where segment p -> p + d first enters quad q, or Infinity.
function hitT(q, px, pz, dx, dz) {
  let best = Infinity;
  for (let i = 0; i < 4; i++) {
    const [ax, az] = q.pts[i], [bx, bz] = q.pts[(i + 1) % 4];
    const ex = bx - ax, ez = bz - az, den = cross(dx, dz, ex, ez);
    if (Math.abs(den) < 1e-12) continue;
    const t = cross(ax - px, az - pz, ex, ez) / den, u = cross(ax - px, az - pz, dx, dz) / den;
    if (t > 1e-9 && t <= 1 && u >= 0 && u <= 1 && t < best) best = t;
  }
  return best;
}

// Static point lights only: attached ones (torches) move and keep real-time rules.
export function maskedLights(spec) {
  return (spec.lights ?? []).filter((l) => l.type === 'point' && !l.attach && l.at && l.range > 0);
}

// Greedy channel colouring: lamps whose range circles overlap never share a channel (Unity's shadowmask rule).
function assignChannels(lights) {
  const slots = [];
  for (const l of lights) {
    let k = 0;
    while (slots.some((o) => o.k === k && Math.hypot(o.l.at[0] - l.at[0], o.l.at[2] - l.at[2]) < o.l.range + l.range)) k++;
    slots.push({ l, k });
  }
  return new Map(slots.map((s) => [s.l.id, { layer: Math.floor(s.k / 3), channel: 'rgb'[s.k % 3] }]));
}

function visibilityPolygon(l, quads, { rays, simplify }) {
  const [lx, , lz] = l.at, R = l.range;
  const near = quads.filter((q) => !inside(q, lx, lz) && q.box[2] > lx - R && q.box[0] < lx + R && q.box[3] > lz - R && q.box[1] < lz + R);
  const pts = [];
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2, dx = Math.cos(a) * R, dz = Math.sin(a) * R;
    let t = 1;
    for (const q of near) t = Math.min(t, hitT(q, lx, lz, dx, dz));
    pts.push({ p: [lx + dx * t, lz + dz * t], open: t === 1 });
  }
  // Open arcs keep one point in 8; blocked runs drop points on a straight line (a wall face hit by many rays).
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[(i - 1 + pts.length) % pts.length], c = pts[i], n = pts[(i + 1) % pts.length];
    if (c.open && p.open && n.open) { if (i % 8) continue; } else if (!c.open && !p.open && !n.open) {
      const len = Math.hypot(n.p[0] - p.p[0], n.p[1] - p.p[1]);
      if (len > 0 && Math.abs(cross(n.p[0] - p.p[0], n.p[1] - p.p[1], c.p[0] - p.p[0], c.p[1] - p.p[1])) / len < simplify) continue;
    }
    out.push([r3(c.p[0]), r3(c.p[1])]);
  }
  return out;
}

// 8-bit RGB PNG, no filter, deterministic.
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(w, h, rgb) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Returns { png, info, perLight } or null when the scene has no static point light.
export function bakeLightMask(spec, manifest, outDir, opts = {}) {
  const o = { ...LIGHT_MASK, ...opts };
  const lights = maskedLights(spec);
  if (!lights.length) return null;
  const quads = lightBlockers(spec, manifest, outDir, o);
  const slot = assignChannels(lights);
  const layers = Math.max(...[...slot.values()].map((s) => s.layer)) + 1;
  const x0 = Math.floor(Math.min(...lights.map((l) => l.at[0] - l.range))), z0 = Math.floor(Math.min(...lights.map((l) => l.at[2] - l.range)));
  const x1 = Math.ceil(Math.max(...lights.map((l) => l.at[0] + l.range))), z1 = Math.ceil(Math.max(...lights.map((l) => l.at[2] + l.range)));
  const T = o.texelsPerMetre, W = (x1 - x0) * T, H = (z1 - z0) * T, S = o.supersample;
  const rgb = new Uint8Array(W * H * layers * 3).fill(255);
  const perLight = new Map();
  for (const l of lights) {
    const [lx, , lz] = l.at, R = l.range;
    const { layer, channel } = slot.get(l.id);
    const ch = 'rgb'.indexOf(channel);
    const near = quads.filter((q) => !inside(q, lx, lz) && q.box[2] > lx - R && q.box[0] < lx + R && q.box[3] > lz - R && q.box[1] < lz + R);
    const i0 = Math.max(0, Math.floor((lx - R - x0) * T)), i1 = Math.min(W - 1, Math.ceil((lx + R - x0) * T));
    const j0 = Math.max(0, Math.floor((lz - R - z0) * T)), j1 = Math.min(H - 1, Math.ceil((lz + R - z0) * T));
    let lit = 0, dark = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      let seen = 0;
      for (let sj = 0; sj < S; sj++) for (let si = 0; si < S; si++) {
        const x = x0 + (i + (si + 0.5) / S) / T, z = z0 + (j + (sj + 0.5) / S) / T;
        const dx = x - lx, dz = z - lz;
        let open = true;
        // A point inside a blocker is lit if the lamp reaches that blocker's face: the face toward the lamp shows the
        // light, and N.L already darkens the far faces.
        for (const q of near) if (!inside(q, x, z) && hitT(q, lx, lz, dx, dz) < 1) { open = false; break; }
        if (open) seen++;
      }
      const v = Math.round((255 * seen) / (S * S));
      rgb[((layer * H + j) * W + i) * 3 + ch] = v;
      if (Math.hypot(x0 + (i + 0.5) / T - lx, z0 + (j + 0.5) / T - lz) <= R) { if (v < 128) dark++; else lit++; }
    }
    perLight.set(l.id, { layer, channel, polygon: visibilityPolygon(l, quads, o), darkShare: r3(dark / Math.max(1, dark + lit)) });
  }
  const info = {
    origin: [x0, z0], size: [x1 - x0, z1 - z0], texelsPerMetre: T, pixels: [W, H * layers], layers, channels: 'rgb',
    blockHeight: o.blockHeight, blockers: quads.length,
  };
  return { png: png(W, H * layers, rgb), info, perLight, files: quads.files };
}
