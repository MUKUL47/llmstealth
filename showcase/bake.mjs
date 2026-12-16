// One-off sprite bake: renders Kenney GLBs from above and writes showcase/sprites/*.png + sizes.json.
import { chromium } from '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';

const HERE = new URL('.', import.meta.url).pathname;
const ROOTS = {
  '/vendor/': '/home/mukul/mukul/llm-stealth/prototype/game3d/vendor/',
  '/furn/': '/tmp/claude-1000/s/849064033906/scratchpad/furn/Models/GLTF format/',
  '/': HERE,
};
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.glb': 'model/gltf-binary', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  for (const [p, dir] of Object.entries(ROOTS)) {
    if (!u.startsWith(p) || u.includes('..')) continue;
    try { const b = await readFile(dir + u.slice(p.length)); res.writeHead(200, { 'content-type': MIME[extname(u)] || 'application/octet-stream' }); return res.end(b); } catch {}
  }
  res.writeHead(404); res.end();
}).listen(8840);

const MODELS = ['desk','deskCorner','table','tableRound','chairDesk','chair','bookcaseClosedDoors','bookcaseOpen','kitchenCabinet','radio','computerScreen','laptop','loungeSofa','loungeSofaLong','loungeChair','lampRoundFloor','lampRoundTable','pottedPlant','cardboardBoxClosed','cardboardBoxOpen','rugRectangle','rugRound','trashcan','doorway','doorwayOpen','coatRack','tableCoffee','bench','sideTable','books','computerKeyboard'];
const sizes = {};
const browser = await chromium.launch({ executablePath: '/home/mukul/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();

page.on('pageerror', e => console.log('pageerror:', e.message));
await page.goto('http://localhost:8840/bake.html');
await page.waitForFunction('window.ready', null, { timeout: 30000 });
for (const m of MODELS) for (const rot of [0, 90, 180, 270]) {
  try {
    const r = await page.evaluate(([n, q]) => window.bake(n, q), [m, rot]);
    await writeFile(`${HERE}sprites/${m}@${rot}.png`, Buffer.from(r.url.split(',')[1], 'base64'));
    sizes[`${m}@${rot}`] = { pw: r.pw, ph: r.ph, ay: +r.ay.toFixed(4) };
  } catch (e) { console.log('fail', m, e.message); }
}
await writeFile(`${HERE}sprites/sizes.json`, JSON.stringify(sizes, null, 1));
await browser.close(); server.close();
console.log(Object.keys(sizes).length, 'sprites');
