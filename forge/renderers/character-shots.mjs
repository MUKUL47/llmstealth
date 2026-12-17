#!/usr/bin/env node
// Character review sheets in one headless Chromium (NI2-5: the critic's game-zoom sheets as a build artefact).
//   node renderers/character-shots.mjs lineup <out.png> [--from <dir>]   each role in its game gaits, iso 35°, ~55 and ~100 px tall
//   node renderers/character-shots.mjs faces <out.png>                   head close-ups, front and three-quarter
//   node renderers/character-shots.mjs holds <out.png>                   role overlays close up (strap, belt, torch)
//   node renderers/character-shots.mjs cloth <out.png>                   hems, cuffs, belts and crotch in idle and crouch
//   node renderers/character-shots.mjs clips <out.png> --char <id> --clips a,b   four phases of each named clip
//   node renderers/character-shots.mjs loco <out.png> [--char <id>] [--clips a,b]  gait sheet: six side phases, two front, two hand close-ups, two at game zoom
// --from reads <dir>/<id>.glb and <dir>/<rig>.glb instead of out/ (the before shots keep the old files there).
// Gaits and overlays come from targets/ghost-ledger-characters.json, so the sheet shows what the game plays.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, normalize, resolve } from 'node:path';

const PLAYWRIGHT = process.env.FORGE_PLAYWRIGHT ?? '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const CHROME = process.env.FORGE_CHROME ?? '/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
const root = new URL('..', import.meta.url).pathname;
const [mode, outPath] = process.argv.slice(2);
const fromArg = process.argv.indexOf('--from');
const from = fromArg > 0 ? resolve(process.argv[fromArg + 1]) : null;
if (!['lineup', 'faces', 'holds', 'cloth', 'clips', 'loco'].includes(mode) || !outPath) {
  console.error('usage: character-shots.mjs lineup|faces|holds|cloth|clips|loco <out.png> [--from <dir>] [--char id --clips a,b]');
  process.exit(2);
}
const targets = JSON.parse(readFileSync(join(root, 'targets', 'ghost-ledger-characters.json'), 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };

const PAGE = `<!doctype html><html><body style="margin:0;background:#000"><script type="module">
import * as THREE from '/viewer/vendor/three.module.js';
import { createCharacterPlayer } from '/viewer/character-player.js';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xe4ebf5, 0x2a2e36, 1.5));
const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(3, 6, 4); scene.add(key);
const rim = new THREE.DirectionalLight(0x9fb6ff, 1.0); rim.position.set(-4, 3, -5); scene.add(rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ roughness: 0.95 }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);
const cache = new Map();
const buf = async (url) => { if (!cache.has(url)) cache.set(url, await (await fetch(url)).arrayBuffer()); return cache.get(url); };
let cur = null;
window.shot = async ({ char, lib, clip, overlays, time, yaw, elev, dist, target, fov = 30, size, floorColor }) => {
  const k = char + '|' + lib;
  if (!cur || cur.k !== k) {
    if (cur) { scene.remove(cur.p.object); cur.p.dispose(); }
    const p = createCharacterPlayer(THREE, await buf(char), await buf(lib));
    scene.add(p.object); cur = { k, p };
  }
  const p = cur.p;
  p.setClip(clip, { fade: false }); p.setOverlay((overlays ?? []).join(','));
  p.setPlaying(false); p.seek(time);
  floor.material.color.set(floorColor ?? '#3e3429');
  scene.background = new THREE.Color(floorColor ?? '#3e3429');
  renderer.setSize(size[0], size[1], false);
  const cam = new THREE.PerspectiveCamera(fov, size[0] / size[1], 0.05, 100);
  const t = new THREE.Vector3(...target);
  cam.position.set(t.x + dist * Math.cos(elev) * Math.sin(yaw), t.y + dist * Math.sin(elev), t.z + dist * Math.cos(elev) * Math.cos(yaw));
  cam.lookAt(t);
  renderer.render(scene, cam);
  return renderer.domElement.toDataURL('image/png');
};
window.ready = true;
</script></body></html>`;

const charUrl = (id) => (from ? `/__from/${id}.glb` : `/out/${id}.glb`);
// The rig the built characters use (humanoid-v2 since round 3); --from dirs carry their own library file.
const RIG = JSON.parse(readFileSync(join(root, 'out', 'manifest.json'), 'utf8')).characters?.[0]?.rig ?? 'humanoid-v2';
const libUrl = () => (from ? `/__from/${RIG}.glb` : `/out/anim/${RIG}.glb`);
const clipDur = (name) => {
  const p = join(root, 'clips', `${name}.json`);
  if (!existsSync(p)) return 1;
  const c = JSON.parse(readFileSync(p, 'utf8'));
  return c.frames / c.fps;
};

const { chromium } = await import(PLAYWRIGHT);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--renderer-process-limit=1'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.route('http://forge.local/**', (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path === '/__shots.html') return route.fulfill({ status: 200, contentType: 'text/html', body: PAGE });
    const rel = normalize(path).replace(/^\/+/, '');
    if (rel.includes('..')) return route.fulfill({ status: 404, body: 'no' });
    const file = rel.startsWith('__from/') ? join(from, rel.slice(7)) : join(root, rel);
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto('http://forge.local/__shots.html');
  await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });

  const cells = [];
  if (mode === 'lineup') {
    // Each role's mapped gaits, two phases; rendered small (the game's figure heights) then blown up 3x nearest.
    for (const [gait, g] of Object.entries(targets.gaits)) {
      const id = targets.characters[gait.split('.')[0]];
      for (const ph of [0.12, 0.4]) {
        for (const px of [55, 100]) {
          // Figure height px = 1.8 m over the view height at this distance (fov 30°, canvas 2.2x the figure).
          const H = Math.round(px * 2.2), W = Math.round(px * 1.6);
          const dist = 1.8 / (2 * Math.tan((15 * Math.PI) / 180)) * (H / px);
          cells.push({ label: `${gait} ${ph} ${px}px`, scale: Math.round(330 / H * 10) / 10, args: {
            char: charUrl(id), lib: libUrl(), clip: g.clip, overlays: g.overlays ?? [], time: clipDur(g.clip) * ph,
            yaw: Math.PI / 4, elev: (35 * Math.PI) / 180, dist, target: [0, 0.9, 0], size: [W, H],
          } });
        }
      }
    }
  } else if (mode === 'faces') {
    // Front, three-quarter and profile close-ups (critic round 4: the beak showed in profile), then the game camera.
    for (const id of Object.values(targets.characters)) {
      for (const [yaw, lab] of [[0, 'front'], [Math.PI / 4, '3/4'], [Math.PI / 2, 'profile']]) {
        cells.push({ label: `${id} ${lab}`, scale: 1, args: { char: charUrl(id), lib: libUrl(), clip: 'idle', time: 0, yaw, elev: 0.08, dist: 0.95, target: [0, 1.68, 0.02], size: [300, 300], floorColor: '#20252e' } });
      }
      cells.push({ label: `${id} game 100px`, scale: 3, args: { char: charUrl(id), lib: libUrl(), clip: 'idle', time: 0, yaw: Math.PI / 4, elev: (35 * Math.PI) / 180, dist: 7.4, target: [0, 0.95, 0], size: [100, 100] } });
    }
  } else if (mode === 'clips') {
    // Contact sheet of named clips on one character: --clips a,b,c --char id; four phases each.
    const id = process.argv[process.argv.indexOf('--char') + 1] ?? 'player.basic';
    const names = (process.argv[process.argv.indexOf('--clips') + 1] ?? '').split(',').filter(Boolean);
    for (const name of names) {
      for (const ph of [0, 0.33, 0.66, 0.999]) {
        cells.push({ label: `${name} ${ph.toFixed(2)}`, scale: 1, args: { char: charUrl(id), lib: libUrl(), clip: name, time: clipDur(name) * ph, yaw: Math.PI / 4, elev: 0.3, dist: 4.4, target: [0, 0.9, 0.3], size: [220, 260] } });
      }
    }
  } else if (mode === 'loco') {
    const at = (flag, dflt) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : dflt);
    const id = at('--char', 'player.basic');
    const names = at('--clips', 'walk,jog,run,sneak_fast,crouch_walk').split(',').filter(Boolean);
    for (const name of names) {
      const d = clipDur(name);
      for (let k = 0; k < 6; k++) cells.push({ label: `${name} side ${k}/6`, scale: 1, args: { char: charUrl(id), lib: libUrl(), clip: name, time: d * k / 6, yaw: Math.PI / 2, elev: 0.05, dist: 3.6, target: [0, 0.9, 0], size: [200, 260], floorColor: '#20252e' } });
      for (const ph of [0, 0.25]) cells.push({ label: `${name} front ${ph}`, scale: 1, args: { char: charUrl(id), lib: libUrl(), clip: name, time: d * ph, yaw: 0, elev: 0.05, dist: 3.6, target: [0, 0.9, 0], size: [200, 260], floorColor: '#20252e' } });
      // Game zoom: about 100 px tall on the iso angle, blown up 2x nearest.
      // Close on the right hand (about hip height on the camera side), side and three-quarter front.
      for (const [yaw, lab] of [[-Math.PI / 2, 'R hand side'], [-Math.PI / 5, 'R hand 3/4']]) cells.push({ label: `${name} ${lab}`, scale: 1, args: { char: charUrl(id), lib: libUrl(), clip: name, time: d * 0.25, yaw, elev: 0.2, dist: 1.25, target: [-0.25, name.startsWith('crouch') ? 0.7 : 1.0, 0.05], size: [200, 260], floorColor: '#20252e' } });
      for (const ph of [0, 0.25]) cells.push({ label: `${name} game ${ph}`, scale: 2, args: { char: charUrl(id), lib: libUrl(), clip: name, time: d * ph, yaw: Math.PI / 4, elev: (35 * Math.PI) / 180, dist: 7.4, target: [0, 0.95, 0], size: [100, 130] } });
    }
  } else if (mode === 'cloth') {
    for (const id of Object.values(targets.characters)) {
      for (const [clip, yaw, ty] of [['idle', 0.5, 1.05], ['idle', Math.PI + 0.4, 1.05], ['crouch_idle', Math.PI + 0.6, 0.75]]) {
        cells.push({ label: `${id} ${clip}`, scale: 1, args: { char: charUrl(id), lib: libUrl(), clip, time: 0, yaw, elev: 0.15, dist: 1.5, target: [0, ty, 0], size: [320, 360], floorColor: '#20252e' } });
      }
    }
  } else {
    const holds = [
      ['civilian.basic', 'idle', ['hold_strap_L'], Math.PI / 6, 'civ idle + strap'],
      ['civilian.basic', 'walk', ['hold_strap_L'], Math.PI / 2.2, 'civ walk + strap (L side)'],
      ['guard.basic', 'idle', ['hold_torch_R', 'hand_belt_L'], Math.PI / 5, 'guard idle + torch + belt'],
      ['guard.basic', 'idle', ['hold_torch_R', 'hand_belt_L'], -Math.PI / 2.2, 'guard (R side): torch'],
      ['guard.basic', 'walk_guard', ['hold_torch_R', 'hand_belt_L'], Math.PI / 2.2, 'guard walk (L side): belt'],
      ['guard.basic', 'run', ['hold_torch_R'], -Math.PI / 4, 'guard run + torch'],
    ];
    for (const [id, clip, overlays, yaw, label] of holds) {
      cells.push({ label, scale: 1, args: { char: charUrl(id), lib: libUrl(), clip: existsSync(join(root, 'clips', `${clip}.json`)) ? clip : 'walk', overlays, time: clipDur(clip) * 0.25, yaw, elev: 0.25, dist: 1.6, target: [0, 1.2, 0], size: [320, 380], floorColor: '#20252e' } });
    }
  }
  const shots = [];
  for (const c of cells) shots.push(await page.evaluate((a) => window.shot(a), c.args));
  const png = await page.evaluate(async ({ shots, cells, mode }) => {
    const imgs = [];
    for (const s of shots) { const i = new Image(); i.src = s; await i.decode(); imgs.push(i); }
    const cols = mode === 'lineup' ? 8 : mode === 'faces' ? 4 : mode === 'clips' ? 8 : mode === 'loco' ? 12 : 3;
    const cw = Math.max(...imgs.map((im, k) => im.width * cells[k].scale)), ch = Math.max(...imgs.map((im, k) => im.height * cells[k].scale)) + 20;
    const out = document.createElement('canvas');
    out.width = cw * cols; out.height = ch * Math.ceil(imgs.length / cols);
    const g = out.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#11141a'; g.fillRect(0, 0, out.width, out.height);
    imgs.forEach((im, k) => {
      const x = (k % cols) * cw, y = Math.floor(k / cols) * ch;
      g.drawImage(im, x, y + 20, im.width * cells[k].scale, im.height * cells[k].scale);
      g.fillStyle = '#d5dae2'; g.font = '13px system-ui, sans-serif'; g.fillText(cells[k].label, x + 6, y + 15);
    });
    return out.toDataURL('image/png');
  }, { shots, cells, mode });
  writeFileSync(outPath, Buffer.from(png.split(',')[1], 'base64'));
  console.log('wrote', outPath, `${cells.length} cells`);
} finally {
  await browser.close();
}
