#!/usr/bin/env node
// Writes previews/<id>.png (isometric still mid-walk) and previews/<id>.poses.png (sheet of key poses) for each
// character, by driving viewer/index.html in one headless Chromium. Usage: node renderers/character-preview.mjs [ids...] [--lineup]
// --lineup also writes previews/_characters.png: every character side by side at the same isometric zoom.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const PLAYWRIGHT = process.env.FORGE_PLAYWRIGHT ?? '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const CHROME = process.env.FORGE_CHROME ?? '/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const root = new URL('..', import.meta.url).pathname;
const ISO_PHI = ((90 - 35) * Math.PI) / 180;

const manifest = JSON.parse(readFileSync(join(root, 'out', 'manifest.json'), 'utf8'));
const args = process.argv.slice(2);
const lineup = args.includes('--lineup');
const ids = new Set(args.filter((a) => !a.startsWith('--')));
const entries = (manifest.characters ?? []).filter((c) => !ids.size || ids.has(c.id));
const lib = (e) => manifest.animationLibraries.find((l) => l.file === e.animations);
const dur = (e, name) => lib(e).clips.find((c) => c.name === name).duration;

const { chromium } = await import(PLAYWRIGHT);
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--renderer-process-limit=1'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.route('http://forge.local/**', (route) => {
    const rel = normalize(decodeURIComponent(new URL(route.request().url()).pathname)).replace(/^\/+/, '');
    const file = join(root, rel);
    if (rel.includes('..') || !existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  mkdirSync(join(root, 'previews'), { recursive: true });
  for (const e of entries) {
    await page.goto(`http://forge.local/viewer/index.html#char:${encodeURIComponent(e.id)}`);
    await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 60000 });
    const walk = dur(e, 'walk');
    // Only characters that carry a torch hold it; others keep the base clip's arm swing.
    const torch = e.clips.includes('hold_torch_R') ? 'hold_torch_R' : null;
    const still = await page.evaluate((a) => window.viewerPose(a), {
      id: e.id, clip: 'walk', overlay: torch, time: walk * 0.3, theta: Math.PI / 4, phi: ISO_PHI, dist: 3.4, size: [900, 900],
    });
    writeFileSync(join(root, 'previews', `${e.id}.png`), Buffer.from(still.split(',')[1], 'base64'));
    // Key poses: gait poses at contact (frame 0, left heel down) and passing (a quarter cycle on), plus stances.
    const poses = [
      ['rest (T-pose)', null, 0, null],
      ['idle', 'idle', 0, torch],
      ['walk · contact', 'walk', 0, torch],
      ['walk · passing', 'walk', walk * 0.25, torch],
      ['sneak · passing', 'sneak', dur(e, 'sneak') * 0.3, null],
      ...(e.clips.includes('sneak_fast') ? [['sneak fast · reach', 'sneak_fast', dur(e, 'sneak_fast') * 0.08, null]] : []),
      ['jog · flight', 'jog', dur(e, 'jog') * 0.46, null],
      ['run · flight', 'run', dur(e, 'run') * 0.42, null],
      ['crouch idle', 'crouch_idle', 0, torch],
      ['crouch walk', 'crouch_walk', dur(e, 'crouch_walk') * 0.25, null],
      ['look around · left', 'look_around', dur(e, 'look_around') * 0.38, torch],
    ];
    const sheet = await page.evaluate(async ({ id, poses }) => {
      const W = 300, H = 400, cols = 5;
      const out = document.createElement('canvas');
      out.width = W * cols; out.height = H * Math.ceil(poses.length / cols);
      const g = out.getContext('2d');
      g.fillStyle = '#1b2029'; g.fillRect(0, 0, out.width, out.height);
      for (let i = 0; i < poses.length; i++) {
        const [label, clip, time, overlay] = poses[i];
        const url = await window.viewerPose({ id, clip, overlay, time, theta: Math.PI / 2.6, phi: 1.35, dist: clip === null ? 4.4 : 3.6, size: [W, H] });
        const img = new Image();
        img.src = url;
        await img.decode();
        const x = (i % cols) * W, y = Math.floor(i / cols) * H;
        g.drawImage(img, x, y);
        g.fillStyle = '#d5dae2'; g.font = '15px system-ui, sans-serif'; g.fillText(label, x + 10, y + 22);
      }
      return out.toDataURL('image/png');
    }, { id: e.id, poses });
    writeFileSync(join(root, 'previews', `${e.id}.poses.png`), Buffer.from(sheet.split(',')[1], 'base64'));
    console.log('wrote', `previews/${e.id}.png`, `previews/${e.id}.poses.png`);
  }
  if (lineup) {
    const all = manifest.characters ?? [];
    const shots = [];
    for (const e of all) {
      await page.goto(`http://forge.local/viewer/index.html#char:${encodeURIComponent(e.id)}`);
      await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 60000 });
      const torch = e.clips.includes('hold_torch_R') ? 'hold_torch_R' : null;
      // Same camera for all: the game's iso angle at play distance, so silhouettes compare as the player sees them.
      shots.push(await page.evaluate((a) => window.viewerPose(a), {
        id: e.id, clip: 'walk', overlay: torch, time: dur(e, 'walk') * 0.3, theta: Math.PI / 4, phi: ISO_PHI, dist: 5.5, size: [420, 520],
      }));
    }
    const png = await page.evaluate(async ({ shots, labels }) => {
      const W = 420, H = 520;
      const out = document.createElement('canvas');
      out.width = W * shots.length; out.height = H;
      const g = out.getContext('2d');
      for (let i = 0; i < shots.length; i++) {
        const img = new Image();
        img.src = shots[i];
        await img.decode();
        g.drawImage(img, i * W, 0);
        g.fillStyle = '#d5dae2'; g.font = '17px system-ui, sans-serif'; g.fillText(labels[i], i * W + 12, 26);
      }
      return out.toDataURL('image/png');
    }, { shots, labels: all.map((e) => e.id) });
    writeFileSync(join(root, 'previews', '_characters.png'), Buffer.from(png.split(',')[1], 'base64'));
    console.log('wrote previews/_characters.png');
  }
} finally {
  await browser.close();
}
