import { chromium } from '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('console', m => console.log('console:', m.text())); p.on('pageerror', e => console.log('err:', e.message));
await p.goto('http://localhost:8842/showcase/chars/build.html');
await p.waitForFunction(() => document.title === 'done', null, { timeout: 20000 });
await (await p.$('#cv')).screenshot({ path: process.argv[2] || 'sheet.png' });
await b.close();
