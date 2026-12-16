// Scripted probes for the four suspected director bugs (a to d). Runs against generated copies in .work/ (run.cjs builds them).
const { chromium } = require(process.env.PW || '/home/mukul/mukul/narascreen/narascreen-app/node_modules/playwright-core');
const path = require('path');
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
(async () => {
  const b = await chromium.launch({ executablePath: CHROME });
  const pg = await b.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/fonts\./, r => r.abort());
  await pg.goto('file://' + path.join(__dirname, '.work/layer2.html')); await pg.waitForTimeout(300);
  await pg.evaluate(() => { document.getElementById('bPause').click(); });
  const X = s => pg.evaluate(s => window.__eval(s), s);
  await X(`L2.on=true;L2.mode='tiny';window.EV=[];bus.on('*',e=>{if(!['tick','sight','noise','check'].includes(e.type))EV.push(e)});
    window.run=(sec,f)=>{for(let i=0;i<sec*30;i++){S.p.x=-300;S.p.y=-300;f&&f(i);step()}};
    window.down=id=>{const v=G(id);S.p.x=v.x-Math.cos(v.a)*14;S.p.y=v.y-Math.sin(v.a)*14;dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE'}));step()};
    window.settle=async()=>{for(let i=0;i<200&&L2.inflight;i++){await new Promise(r=>setTimeout(r,10));}};0`);
  const out = {};
  // (a) G2 goes down; G1 (not his partner G4) finds the body at once. After 15 s G4 still reports G2 missing.
  await X(`reset();L2.on=true;L2.mode='tiny';EV.length=0;L2.lastCall=-99;0`);
  await X(`(()=>{down('G2');const b=S.bodies[0];b.x=300;b.y=110;const f=G('G1');f.x=250;f.y=110;f.a=0;f.want=0;f.wait=0;0})()`);
  await X(`run(1)`); await X(`settle()`);
  await X(`run(100)`); await X(`settle()`);
  out.a = await X(`({bodyFoundBy:EV.filter(e=>e.type==='body_found').map(e=>e.g+'@'+e.t.toFixed(1)+(e.known?' known':'')),missing:EV.filter(e=>e.type==='guard_missing').map(e=>e.g+' '+e.missing+'@'+e.t.toFixed(1)),partnerKnew:G('G4').known.has(S.bodies[0].id),states:S.guards.map(g=>g.id+':'+g.state+(g.l2?'/'+g.l2.kind:'')),partnerHeardOfBody:[...L2.known]})`);
  out.aDec = await X(`L2.dec.map(d=>d.trigger+':'+d.result+(d.pick?' '+d.pick:'')+(d.why?' ('+d.why+')':'')+' @'+(d.t??''))`);
  // (b) body found, then 3 s later power cut and a door left open: both dropped by the shared cooldown and never retried.
  await X(`reset();L2.on=true;L2.mode='tiny';EV.length=0;L2.lastCall=-99;0`);
  await X(`(()=>{down('G1');const b=S.bodies[0];b.x=300;b.y=110;const f=G('G3');f.x=250;f.y=110;f.a=0;f.want=0;f.wait=0;0})()`);
  await X(`run(1)`); await X(`run(2)`);
  await X(`useSource(lights.fuse,'player')`);
  await X(`run(1)`); await X(`settle()`);
  out.b1 = await X(`L2.dec.map(d=>d.trigger+':'+d.result+(d.why?' ('+d.why+')':''))`);
  await X(`run(40)`); await X(`settle()`);
  out.b2 = await X(`({stillDark:lights.fuse.cut,decAfter40s:L2.dec.map(d=>d.trigger+':'+d.result),causeStaysBlocked:[...L2.causes].filter(c=>c.startsWith('power'))})`);
  // (c) order lengths: collect posts through the director force switch.
  await X(`reset();L2.on=true;L2.mode='tiny';EV.length=0;L2.lastCall=-99;L2.force='post_exit';0`);
  await X(`(()=>{down('G1');const b=S.bodies[0];b.x=300;b.y=110;const f=G('G3');f.x=250;f.y=110;f.a=0;f.want=0;f.wait=0;0})()`);
  await X(`run(1)`); await X(`settle()`); await X(`L2.force='';0`);
  out.c = await X(`(()=>{const g=S.guards.find(g=>g.l2&&g.l2.kind==='post');if(!g)return 'no post';const t0=g.l2.t0;return {g:g.id,planned:+(g.l2.until-g.l2.t0).toFixed(2),t0}})()`);
  out.c2 = await X(`(()=>{const g=S.guards.find(g=>g.l2&&g.l2.kind==='post');if(!g)return 'none';const t0=g.l2.t0;let t=null;for(let i=0;i<30*80;i++){S.p.x=-300;S.p.y=-300;step();if(!g.l2){t=S.t-t0;break}}return {g:g.id,endedAfter:t}})()`);
  // (d) history after the cause is resolved: power cut then restored, door left open then closed.
  await X(`reset();L2.on=true;L2.mode='tiny';EV.length=0;L2.lastCall=-99;0`);
  await X(`useSource(lights.fuse,'player')`); await X(`run(1)`); await X(`settle()`);
  await X(`useSource(lights.fuse,'guard')`); await X(`run(1)`);
  const dd = await X(`(()=>{const c={power:lights.fuse.cut};L2.lastCall=-99;down('G1');const b=S.bodies[0];b.x=300;b.y=110;const f=G('G3');f.x=250;f.y=110;f.a=0;f.want=0;f.wait=0;step();return c})()`);
  await X(`run(1)`); await X(`settle()`);
  out.d = { ...dd, snapHistory: await X(`L2.lastSnap&&L2.lastSnap.history`) };
  // (b, stale) power cut and a door left open queue behind a body; power is restored by hand before the cooldown ends, so it is dropped with a reason.
  await X(`reset();L2.on=true;L2.mode='tiny';EV.length=0;L2.lastCall=-99;0`);
  await X(`(()=>{down('G1');const b=S.bodies[0];b.x=300;b.y=110;const f=G('G3');f.x=250;f.y=110;f.a=0;f.want=0;f.wait=0;0})()`);
  await X(`run(1)`); await X(`settle()`);
  await X(`useSource(lights.fuse,'player')`); await X(`run(1)`);
  await X(`useSource(lights.fuse,'guard')`); await X(`run(20)`); await X(`settle()`);
  out.bStale = await X(`L2.dec.map(d=>d.trigger+':'+d.result+(d.why?' ('+d.why+')':''))`);
  // (c, extend) a new trigger during a post adds 15 s.
  await X(`reset();L2.on=true;L2.mode='tiny';EV.length=0;L2.lastCall=-99;L2.force='post_exit';0`);
  await X(`(()=>{down('G1');const b=S.bodies[0];b.x=300;b.y=110;const f=G('G3');f.x=250;f.y=110;f.a=0;f.want=0;f.wait=0;0})()`);
  await X(`run(1)`); await X(`settle()`); await X(`L2.force='';0`);
  out.cExtend = await X(`(()=>{const g=S.guards.find(g=>g.l2&&g.l2.kind==='post');const u0=g.l2.until;L2.lastCall=-99;useSource(lights.fuse,'player');step();return {before:+(u0-g.l2.t0).toFixed(2),after:+(g.l2.until-g.l2.t0).toFixed(2)}})()`);
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
