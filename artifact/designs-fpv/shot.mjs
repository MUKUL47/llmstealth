import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
import { chromium } from '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const root=new URL('../../',import.meta.url).pathname,outDir=new URL('./',import.meta.url).pathname;
const only=process.argv.slice(2).map(Number);
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'};
const srv=http.createServer((q,r)=>{const p=path.join(root,decodeURIComponent(q.url.split('?')[0]));
 if(!p.startsWith(root)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}
 r.writeHead(200,{'content-type':types[path.extname(p)]||'application/octet-stream'});fs.createReadStream(p).pipe(r)});
await new Promise(ok=>srv.listen(8821,'127.0.0.1',ok));
let b;try{
 b=await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const pg=await b.newPage({viewport:{width:1300,height:800}});
 pg.on('console',m=>console.log('[page]',m.text()));pg.on('pageerror',e=>console.log('[err]',e.message));
 await pg.goto('http://127.0.0.1:8821/artifact/designs-fpv/gen.html');await pg.waitForFunction('window.ready',null,{timeout:20000});
 const styles=await pg.evaluate('window.STYLES');
 for(let i=0;i<styles.length;i++){if(only.length&&!only.includes(i+1))continue;
  const url=await pg.evaluate(i=>window.renderStyle(i),i);
  fs.writeFileSync(outDir+styles[i].file,Buffer.from(url.split(',')[1],'base64'));console.log('wrote',styles[i].file)}
}finally{await b?.close();srv.close()}
