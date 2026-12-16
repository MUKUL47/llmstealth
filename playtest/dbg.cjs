const { chromium } = require('/home/mukul/mukul/narascreen/narascreen-app/node_modules/playwright-core');
(async()=>{const b=await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome'});
const pg=await b.newPage();pg.on('pageerror',e=>console.log(e.message));await pg.route(/fonts\./,r=>r.abort());
await pg.goto('file://'+__dirname+'/.work/layer1.html');await pg.waitForTimeout(300);
await pg.evaluate(()=>document.getElementById('bPause').click());
await pg.evaluate(()=>{window.__dbgT=25.4});
const r=await pg.evaluate(()=>window.__play('S1',1,{layer2:false,maxT:30}));
console.log(await pg.evaluate(()=>[window.__dbgOut2]));await b.close()})();
