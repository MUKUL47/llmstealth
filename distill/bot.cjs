// Data bot: plays layer2.html headless with varied styles; at every director call the in-page rule labeler
// answers (no LLM, the game keeps flowing) and one JSONL line is logged. Usage: node bot.cjs [lines] [out]
const { chromium } = require(process.env.PW || '/home/mukul/mukul/narascreen/narascreen-app/node_modules/playwright-core');
const fs = require('fs'), path = require('path');
const CHROME = process.env.CHROME || process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
const WANT = +process.argv[2] || 2500, OUT = process.argv[3] || path.join(__dirname, 'raw.jsonl');
const PER_TRIGGER = +process.env.PER_TRIGGER || 150;

// Injected into the game's own block scope, so the bot can use its internals directly.
const INJECT = String.raw`
pageMock=s=>{
  const x=situation(s),pick=window.rulePick(x);
  // A one-option shortlist (everyone down) teaches nothing.
  if(!s.retry_reason&&s.options.length>1)window.__rows.push({sit:x,snap:JSON.parse(JSON.stringify(s)),rule:pick,ep:window.__ep});
  return{pick,radio:'rule',reason:'rule labeler',model:'rule'};
};
window.__episode=(seed,maxT,forced)=>{
  let a=seed>>>0;
  const rnd=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const pick=arr=>arr[Math.floor(rnd()*arr.length)];
  reset();L2.on=true;L2.mode='mock';L2.force='';
  const W={
    sneaky:{wait:6,down:1,power:1,door:2,switch:1,expose:0.3,disguise:0.5,obj:1.5,hide:1},
    killer:{wait:3,down:5,power:0.5,door:1,switch:0.5,expose:0.5,disguise:0.5,obj:1,hide:1},
    power:{wait:4,down:1,power:4,door:1,switch:3,expose:0.5,disguise:0.3,obj:1,hide:0.5},
    doors:{wait:4,down:1,power:0.5,door:6,switch:0.5,expose:0.5,disguise:0.3,obj:1,hide:0.5},
    disguise:{wait:3,down:2,power:0.5,door:1,switch:0.5,expose:0.5,disguise:5,obj:1,hide:0.3},
    reckless:{wait:2,down:3,power:1,door:1,switch:1,expose:3,disguise:1,obj:1.5,hide:0.2},
    mixed:{wait:3,down:2,power:2,door:2,switch:1,expose:1,disguise:2,obj:1,hide:0.7}};
  const style=forced||pick(Object.keys(W)),w=W[style],acts=Object.keys(w),tot=acts.reduce((s,k)=>s+w[k],0);
  const live=()=>S.guards.filter(g=>g.alive),over=()=>S.caught||ms.won;
  const park=[[-300,-300]];
  const hide=()=>{S.p.x=park[0][0];S.p.y=park[0][1]};
  const run=(sec,f)=>{for(let i=0,n=Math.round(sec*30);i<n&&!over();i++){(f||hide)(i);step()}};
  const front=(g,d)=>{S.p.x=g.x+Math.cos(g.a)*d;S.p.y=g.y+Math.sin(g.a)*d};
  while(S.t<maxT&&!over()){
    let r=rnd()*tot,act=acts[0];for(const k of acts){r-=w[k];if(r<=0){act=k;break}}
    S.p.mode='walk';
    switch(act){
    case'wait':run(2+rnd()*12);break;
    case'down':{
      const g=live().length>2-(rnd()<0.15)&&pick(live());if(!g)break;S.p.mode='crouch';S.p.x=g.x-Math.cos(g.a)*14;S.p.y=g.y-Math.sin(g.a)*14;S.p.cd=0;takeDown();
      const b=S.bodies.find(b=>b.victim===g.id);
      if(b&&!g.alive){const q=rnd();
        if(q<0.25){const c=cabs.find(c=>!c.body);if(c){S.bodies.splice(S.bodies.indexOf(b),1);c.body=b}}
        else if(q<0.45){const rm=pick(rooms);b.x=rm[1]+20+rnd()*(rm[3]-40);b.y=rm[2]+20+rnd()*(rm[4]-40)}}
      run(0.5+rnd()*4);break}
    case'hide':{const b=S.bodies.find(b=>!b.dragged),c=cabs.find(c=>!c.body);if(b&&c){S.bodies.splice(S.bodies.indexOf(b),1);c.body=b}run(1);break}
    case'power':S.p.x=lights.fuse.x;S.p.y=lights.fuse.y+12;if(!lights.fuse.cut||rnd()<0.3)useSource(lights.fuse,'player');run(0.5+rnd()*3);break;
    case'switch':useSource(pick(lights.sw),'player');run(0.5+rnd()*2);break;
    case'door':{const d=pick(doors.filter(d=>!d.locked));if(d)setDoor(d,!d.open||rnd()<0.2,'player','bot');run(0.5+rnd()*2);break}
    case'disguise':{
      if(!dg.on){const b=S.bodies.find(b=>!b.stripped&&!b.dragged);if(!b)break;takeUniform(b)}
      const g=pick(live());if(!g)break;const d=30+rnd()*90,odd=rnd()<0.3;
      run(1+rnd()*4,()=>{S.p.mode=odd?'crouch':'walk';front(g,d)});break}
    case'expose':{const g=pick(live());if(!g)break;const d=rnd()<0.15?12:60+rnd()*150;run(0.3+rnd()*3,()=>front(g,d));break}
    case'obj':if(S.t<40)break;L1.keys.add('vault');if(!ms.has){S.p.x=900;S.p.y=400;takeDoc();run(1+rnd()*3)}else if(S.t>maxT*0.5&&rnd()<0.3){S.p.x=270;S.p.y=574;step();step()}break;
    }
  }
  return{style,t:+S.t.toFixed(1),caught:!!S.caught,won:!!ms.won};
};
`;

(async () => {
  const { renderSnapshot } = await import('../director/lib.mjs');
  const work = path.join(__dirname, '.work'); fs.mkdirSync(work, { recursive: true });
  let html = fs.readFileSync(path.join(__dirname, '../prototype/layer2.html'), 'utf8');
  const mark = 'window.claude?.hot?.snapshot';
  if (!html.includes(mark)) throw new Error('inject point missing');
  html = html.replace(mark, INJECT + mark);
  fs.writeFileSync(path.join(work, 'bot.html'), html);
  const b = await chromium.launch({ executablePath: CHROME });
  const pg = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/fonts\.(googleapis|gstatic)|localhost/, r => r.abort());
  await pg.goto('file://' + path.join(work, 'bot.html'));
  await pg.addScriptTag({ path: path.join(__dirname, 'rule.js') });
  await pg.evaluate(() => { document.getElementById('bPause').click(); window.__rows = []; });
  const out = fs.createWriteStream(OUT);
  const cov = {}, eps = []; let n = 0, seed = 1;
  const styles = ['sneaky', 'killer', 'power', 'doors', 'disguise', 'reckless', 'mixed'];
  const t0 = Date.now();
  while (n < WANT || Object.keys(cov).length < 5 || Object.values(cov).some(c => c.n < PER_TRIGGER)) {
    if (seed > 6000) break;
    // Once the line target is met, steer styles toward triggers still under quota.
    const low = Object.entries(cov).filter(([, c]) => c.n < PER_TRIGGER).map(([k]) => k);
    const steer = n >= WANT * 0.6 && low.length ? { door_open: 'doors', disguise_suspected: 'disguise', power_out: 'power', guard_missing: 'killer', body_found: 'killer' }[low[0]] : null;
    const r = await pg.evaluate(([s, st]) => { window.__ep = s; window.__rows = []; const m = window.__episode(s, 150 + (s % 7) * 25, st); return { m, rows: window.__rows }; }, [seed, steer]);
    eps.push(r.m);
    for (const row of r.rows) {
      const c = cov[row.sit.trigger] ??= { n: 0, kinds: {} };
      c.n++; const k = row.sit.options.find(o => o.id === row.rule).kind; c.kinds[k] = (c.kinds[k] || 0) + 1;
      out.write(JSON.stringify({ i: n++, ep: seed, style: r.m.style, sit: row.sit, snap: row.snap, text: renderSnapshot(row.snap), ids: row.snap.options.map(o => o.id), rule: row.rule }) + '\n');
    }
    if (seed % 25 === 0) console.log(`ep ${seed} lines ${n} ${((Date.now() - t0) / 1000).toFixed(0)}s`, JSON.stringify(Object.fromEntries(Object.entries(cov).map(([k, v]) => [k, v.n]))));
    seed++;
  }
  await new Promise(r => out.end(r));
  const offered = {};
  for (const l of fs.readFileSync(OUT, 'utf8').trim().split('\n')) { const r = JSON.parse(l); for (const o of r.sit.options) { const t = offered[r.sit.trigger] ??= {}; t[o.kind] = (t[o.kind] || 0) + 1; } }
  const sum = { lines: n, episodes: eps.length, caught: eps.filter(e => e.caught).length, won: eps.filter(e => e.won).length, styles: eps.reduce((a, e) => (a[e.style] = (a[e.style] || 0) + 1, a), {}), perTrigger: cov, offered, errors: errs.slice(0, 5) };
  fs.writeFileSync(path.join(__dirname, 'coverage.json'), JSON.stringify(sum, null, 1));
  console.log(JSON.stringify(sum, null, 1));
  await b.close();
})();
