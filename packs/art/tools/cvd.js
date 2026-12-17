// Colour-vision simulation (Machado, Oliveira and Fernandes 2009, severity 1.0, applied in linear RGB) and CIE76 delta E,
// the same method QA used in team/qa/ACCESSIBILITY.md, so validator numbers match the QA table.
const M = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]
};
const toLin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const toSrgb = v => { v = Math.min(1, Math.max(0, v)); return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function simulate(rgb, type) {
  if (!M[type]) return rgb;
  const l = rgb.map(toLin), m = M[type];
  return m.map(r => toSrgb(r[0] * l[0] + r[1] * l[1] + r[2] * l[2]));
}
function lab(rgb) {
  const [r, g, b] = rgb.map(toLin);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = t => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const TYPES = ['normal', 'protan', 'deutan', 'tritan'];
// smallest delta E of two hex colours over normal vision and the three full dichromacies
function minDE(h1, h2) { return Math.min(...TYPES.map(t => dE(simulate(rgbOf(h1), t), simulate(rgbOf(h2), t)))); }
function contrast(h1, h2) {
  const L = h => { const [r, g, b] = rgbOf(h).map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const a = L(h1), b = L(h2); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
module.exports = { M, simulate, dE, minDE, contrast, rgbOf, TYPES };
