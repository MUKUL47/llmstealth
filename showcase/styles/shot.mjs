import { chromium } from '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const [, , page, out] = process.argv;
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
p.on('console', m => console.log('console:', m.text())); p.on('pageerror', e => console.log('err:', e.message));
await p.goto('http://localhost:8841/showcase/styles/' + page);
await p.waitForFunction(() => document.title === 'done', null, { timeout: 30000 });
await p.waitForTimeout(300);
await p.screenshot({ path: out });
await b.close();
