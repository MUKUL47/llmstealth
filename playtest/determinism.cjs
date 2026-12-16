// Same seed + same inputs must replay identically; a different seed must differ; with Layer 1 off the seed changes nothing.
// Needs .work/ copies (run.cjs builds them). Usage: node determinism.cjs
const { chromium } = require(process.env.PW || '/home/mukul/mukul/narascreen/narascreen-app/node_modules/playwright-core');
const path = require('path');
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
(async () => {
  const b = await chromium.launch({ executablePath: CHROME });
  const res = {};
  for (const name of ['layer1', 'layer2']) {
    const pg = await b.newPage();
    await pg.route(/fonts\./, r => r.abort());
    await pg.goto('file://' + path.join(__dirname, `.work/${name}.html`)); await pg.waitForTimeout(300);
    await pg.evaluate(() => document.getElementById('bPause').click());
    const X = s => pg.evaluate(s => window.__eval(s), s);
    const sim = (seed, l1) => X(`(()=>{
      setSeed(${seed});L1.on=${l1};${name === 'layer2' ? "L2.on=true;L2.mode='tiny';" : ''}reset();
      const codes=['KeyW','KeyD','KeyS','KeyA'];let h=[];
      for(let i=0;i<3600;i++){
        if(i%90===0){for(const c of codes)dispatchEvent(new KeyboardEvent('keyup',{code:c}));dispatchEvent(new KeyboardEvent('keydown',{code:codes[(i/90*7)%4|0]}));}
        if(i===1500)dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));
        step();
        if(i%60===0)h.push(S.guards.map(g=>g.x.toFixed(3)+','+g.y.toFixed(3)+','+g.state+','+g.wait.toFixed(3)).join(';'));
      }
      for(const c of codes)dispatchEvent(new KeyboardEvent('keyup',{code:c}));
      return h.join('|')+'#'+S.guards.map(g=>(g.spd||1).toFixed(4)).join(',');
    })()`);
    const a1 = await sim(7, true), a2 = await sim(7, true), b1 = await sim(8, true);
    // Reset in place keeps the seed: run, reset, run again.
    const r1 = await sim(7, true); const rr = await X(`(()=>{reset();return 0})()`); const r2 = await sim(7, true);
    const o1 = await sim(7, false), o2 = await sim(99, false);
    res[name] = { sameSeedTwice: a1 === a2, afterReset: r1 === r2, differentSeedDiffers: a1 !== b1, l1OffIgnoresSeed: o1 === o2, speeds7: a1.split('#')[1], speeds8: b1.split('#')[1] };
    await pg.close();
  }
  console.log(JSON.stringify(res, null, 1));
  await b.close();
})();
