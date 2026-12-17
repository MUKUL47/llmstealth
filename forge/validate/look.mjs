// Brightness spread of one asset under the neutral preset (lights/neutral.json), the visual critic's measure:
// HSV value p10-p90 over the asset's visible surface from the game camera, weighted by projected area.
// Mirrors Three.js r187 lighting (Lambert /π for the key and the hemisphere) and its ACES filmic fit.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readGlb } from './glb-read.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
// Game camera: 35° down, 45° around, looking at the origin from +X +Z.
const E = (35 * Math.PI) / 180, Y = (45 * Math.PI) / 180;
const VIEW = [Math.cos(E) * Math.sin(Y), Math.sin(E), Math.cos(E) * Math.cos(Y)];

function aces(c, exposure) {
  const v = c.map((x) => (x * exposure) / 0.6);
  const i = [0.59719 * v[0] + 0.35458 * v[1] + 0.04823 * v[2], 0.076 * v[0] + 0.90834 * v[1] + 0.01566 * v[2], 0.0284 * v[0] + 0.13383 * v[1] + 0.83777 * v[2]];
  const f = i.map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
  const o = [1.60475 * f[0] - 0.53108 * f[1] - 0.07367 * f[2], -0.10208 * f[0] + 1.10813 * f[1] - 0.00605 * f[2], -0.00327 * f[0] - 0.07276 * f[1] + 1.07602 * f[2]];
  return o.map((x) => Math.min(1, Math.max(0, x)));
}
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function trs(n) {
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], t = n.translation ?? [0, 0, 0], [a, b, c] = n.scale ?? [1, 1, 1];
  return [a * (1 - 2 * (y * y + z * z)), a * 2 * (x * y + z * w), a * 2 * (x * z - y * w), 0, b * 2 * (x * y - z * w), b * (1 - 2 * (x * x + z * z)), b * 2 * (y * z + x * w), 0,
    c * 2 * (x * z + y * w), c * 2 * (y * z - x * w), c * (1 - 2 * (x * x + y * y)), 0, t[0], t[1], t[2], 1];
}
const mul = (A, B) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k]; return o; };

// opts.points: extra point lights { at, color, intensity (cd), range } as Three r187 draws them (inverse square
// times its range window); opts.at moves the asset; opts.samples returns the weighted samples too, so several
// assets can be pooled into one frame.
export function valueSpread(file, preset = JSON.parse(readFileSync(join(ROOT, 'lights', 'neutral.json'), 'utf8')), opts = {}) {
  const { json: g, accessor, floats } = readGlb(readFileSync(file));
  const amb = preset.ambient;
  const sky = hex(amb.sky).map((v) => v * amb.illuminance), ground = hex(amb.ground).map((v) => v * amb.illuminance);
  const points = (opts.points ?? []).map((pl) => ({ ...pl, c: hex(pl.color) }));
  const keys = preset.lights.filter((d) => d.type === 'directional').map((d) => ({ dir: norm(d.at.map((v, k) => v - (d.aim ?? [0, 0, 0])[k])), c: hex(d.color).map((v) => v * d.intensity) }));
  const samples = [];
  const walk = (i, m) => {
    const n = g.nodes[i], mm = mul(m, trs(n));
    // Cut-away upper nodes show in the standing view, so they count; sockets carry no mesh.
    if (n.mesh !== undefined) for (const p of g.meshes[n.mesh].primitives) {
      const mat = g.materials[p.material], bc = mat.pbrMetallicRoughness.baseColorFactor, em = mat.emissiveFactor ?? [0, 0, 0];
      const pos = accessor(p.attributes.POSITION).data, nrm = accessor(p.attributes.NORMAL).data, idx = accessor(p.indices).data;
      const col = p.attributes.COLOR_0 !== undefined ? { meta: accessor(p.attributes.COLOR_0).meta, data: floats(p.attributes.COLOR_0) } : null;
      const cs = col ? (col.meta.type === 'VEC4' ? 4 : 3) : 0;
      const P = (k) => [0, 1, 2].map((r) => mm[r] * pos[3 * k] + mm[4 + r] * pos[3 * k + 1] + mm[8 + r] * pos[3 * k + 2] + mm[12 + r]);
      const N = (k) => norm([0, 1, 2].map((r) => mm[r] * nrm[3 * k] + mm[4 + r] * nrm[3 * k + 1] + mm[8 + r] * nrm[3 * k + 2]));
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
        const pa = P(a), pb = P(b), pc = P(c);
        const u = pb.map((v, k) => v - pa[k]), w = pc.map((v, k) => v - pa[k]);
        const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const proj = (cr[0] * VIEW[0] + cr[1] * VIEW[1] + cr[2] * VIEW[2]) / 2;
        if (proj <= 1e-9) continue;
        const nn = norm([a, b, c].map(N).reduce((s, v) => s.map((x, k) => x + v[k]), [0, 0, 0]));
        const vc = col ? [0, 1, 2].map((k) => (col.data[cs * a + k] + col.data[cs * b + k] + col.data[cs * c + k]) / 3) : [1, 1, 1];
        const alb = [0, 1, 2].map((k) => bc[k] * vc[k]);
        const h = 0.5 * nn[1] + 0.5;
        const irr = [0, 1, 2].map((k) => ground[k] + (sky[k] - ground[k]) * h);
        for (const kl of keys) { const d = Math.max(0, nn[0] * kl.dir[0] + nn[1] * kl.dir[1] + nn[2] * kl.dir[2]); for (let k = 0; k < 3; k++) irr[k] += kl.c[k] * d; }
        if (points.length) {
          const c = [0, 1, 2].map((k) => (pa[k] + pb[k] + pc[k]) / 3);
          for (const pl of points) {
            const v = pl.at.map((x, k) => x - c[k]), dist = Math.hypot(...v) || 1e-6;
            const cos = Math.max(0, (nn[0] * v[0] + nn[1] * v[1] + nn[2] * v[2]) / dist);
            const win = pl.range ? Math.max(0, 1 - (dist / pl.range) ** 4) ** 2 : 1;
            const e = (pl.intensity / (dist * dist)) * win * cos;
            for (let k = 0; k < 3; k++) irr[k] += pl.c[k] * e;
          }
        }
        const lin = [0, 1, 2].map((k) => (alb[k] * irr[k]) / Math.PI + em[k] * (preset.emissiveScale ?? 1));
        const v = Math.max(...aces(lin, preset.exposure).map(toSrgb));
        samples.push([v, proj]);
      }
    }
    for (const c of n.children ?? []) walk(c, mm);
  };
  walk(g.scenes[0].nodes[0], trs({ translation: opts.at ?? [0, 0, 0], rotation: opts.rotation }));
  if (opts.samples) return { samples };
  return spreadOf(samples);
}

export function spreadOf(samples) {
  samples.sort((x, y) => x[0] - y[0]);
  const total = samples.reduce((s, x) => s + x[1], 0);
  const q = (f) => { let acc = 0; for (const [v, w] of samples) { acc += w; if (acc >= f * total) return v; } return samples.at(-1)?.[0] ?? 0; };
  const p10 = q(0.1), p90 = q(0.9);
  return { p10: +p10.toFixed(3), p90: +p90.toFixed(3), spread: +(p90 - p10).toFixed(3) };
}
