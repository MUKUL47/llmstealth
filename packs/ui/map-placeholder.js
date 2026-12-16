// Stand-in for the game canvas so HUD contrast can be judged over a realistic dark floor plan.
export function drawMap(canvas) {
  const dpr = devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const g = canvas.getContext('2d'); g.scale(dpr, dpr);
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
  g.fillStyle = v('--c-bg-0'); g.fillRect(0, 0, W, H);
  const s = Math.min(W / 16, H / 9);
  const ox = (W - 16 * s) / 2, oy = (H - 9 * s) / 2, X = x => ox + x * s, Y = y => oy + y * s;
  g.lineWidth = 2; g.strokeStyle = '#3a4a68'; g.fillStyle = '#0e131c';
  for (const [x, y, w, h] of [[1, 1, 6, 4], [7, 1, 8, 3], [1, 5, 5, 3], [6, 4, 9, 4]]) {
    g.fillRect(X(x), Y(y), w * s, h * s); g.strokeRect(X(x), Y(y), w * s, h * s);
  }
  g.fillStyle = '#1a2230';
  for (const [x, y, w, h] of [[2, 2, 1.4, .8], [4.2, 3, .8, .8], [9, 5.2, 2.5, .8], [12.5, 1.6, 1.6, .8]]) g.fillRect(X(x), Y(y), w * s, h * s);
  const cone = (x, y, a, col) => {
    g.beginPath(); g.moveTo(X(x), Y(y)); g.arc(X(x), Y(y), 2.6 * s, a - .5, a + .5); g.closePath();
    g.fillStyle = col; g.fill();
  };
  cone(10, 2.5, 2.2, 'rgba(255,107,125,.16)'); cone(11, 6.4, Math.PI, 'rgba(255,107,125,.16)');
  const dot = (x, y, col) => { g.beginPath(); g.arc(X(x), Y(y), .28 * s, 0, 7); g.fillStyle = '#0a0d13'; g.fill(); g.lineWidth = 3; g.strokeStyle = col; g.stroke(); };
  dot(10, 2.5, v('--c-guard')); dot(11, 6.4, v('--c-guard')); dot(3.5, 6.5, v('--c-civ')); dot(8, 6.2, v('--c-player'));
}
