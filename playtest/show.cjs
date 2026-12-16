// node show.cjs file [index] [tail]: print timeline + last trace lines of a run
const L=require('fs').readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse);
const r=L[+(process.argv[3]??L.length-1)];
console.log(r.sid,r.seed,r.layer,r.mode,r.won?'WON':r.caught,r.time);console.log(r.tl.join('\n'));console.log(r.goals.join('\n'));console.log(r.notes.join('\n'));
if(r.ev&&process.argv[5])console.log(r.ev.filter(l=>+l.split(" ")[0]>=+process.argv[5]).join("\n"));
if(r.trace)console.log(r.trace.slice(-(+process.argv[4]||30)).join('\n'));
