import {readFileSync,writeFileSync} from "node:fs";
// Rebuilds maps/harbour-full.json from harbour-full.base.json: tile ownership in, merged edge runs out.
const P=new URL("../../maps/harbour-full.json",import.meta.url);
const src=JSON.parse(readFileSync(new URL("./harbour-full.base.json",import.meta.url),"utf8"));
const W=48,H=32,f=src.floors[0];
const grid=[...Array(H)].map(()=>Array(W).fill(null));
for(const z of f.zones) for(const r of z.rects) for(let y=r.y;y<r.y+r.h;y++) for(let x=r.x;x<r.x+r.w;x++) grid[y][x]=z.id;
const at=(x,y)=>x<0||y<0||x>=W||y>=H?"OFF":grid[y][x];
// Old open pairs: zone pairs with a boundary unit that had no wall and no door.
const oldWall=new Set();
for(const e of f.edges) for(let i=0;i<e.len;i++) oldWall.add(e.axis==="h"?`h${e.x+i},${e.y}`:`v${e.x},${e.y+i}`);
const doorUnit=(e)=>e.rot%180===0?`h${e.at.x},${e.at.y}`:`v${e.at.x},${e.at.y}`;
const oldDoors=new Set(f.entities.filter(e=>e.asset==="door.basic").map(doorUnit));
const open=new Set();
const pk=(a,b)=>[a,b].sort().join("|");
for(let y=0;y<H;y++) for(let x=0;x<W;x++){
  if(x>0&&at(x-1,y)!==at(x,y)&&!oldWall.has(`v${x},${y}`)&&!oldDoors.has(`v${x},${y}`)) open.add(pk(at(x-1,y),at(x,y)));
  if(y>0&&at(x,y-1)!==at(x,y)&&!oldWall.has(`h${x},${y}`)&&!oldDoors.has(`h${x},${y}`)) open.add(pk(at(x,y-1),at(x,y)));
}
const set=(x0,y0,w,h,id)=>{for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)grid[y][x]=id;};
// ---- reshape (grid only)
set(6,7,3,3,"stair-west");            // exec becomes an L; the stair landing wraps under it
set(16,0,7,10,"manager-a"); set(23,0,10,10,"meeting-1"); set(33,0,7,10,"manager-b"); // uneven widths 7/10/7
set(0,12,2,1,"#"); set(0,18,1,1,"#"); set(0,19,2,1,"#"); // stepped lobby corners
set(10,18,1,2,"lobby");               // lobby bump; west link pinches to 1 tile
set(34,12,2,1,"#"); set(12,19,1,1,"#"); // open-plan corner cut-offs
set(44,12,4,1,"corridor-north");      // north corridor widens at the east stair
set(25,22,2,2,"storage-closet");      // fuse closet off storage
set(27,31,4,1,"service-alley"); set(30,30,4,1,"service-alley"); set(31,31,3,1,"#"); // 1-wide dog-leg alley
const newZones={
 "storage-closet":{"id":"storage-closet","name":"Fuse closet","kind":"storage","access":"public","light":0.15,"roles":[]},
 "service-alley":{"id":"service-alley","name":"Service alley","kind":"corridor","access":"public","light":0.15,"roles":[]},
};
open.add(pk("storage-closet","storage")); open.delete(pk("storage-closet","storage")); // closet is walled, door only
const glass=new Set(); for(let x=23;x<=32;x++) if(x!==27) glass.add(`h${x},10`); for(const x of [27,28,30,31,32,33]) glass.add(`h${x},22`);
const extraWalls=["v14,29","v14,30","v14,31","h14,29","h15,29"]; // kitchenette nook stub
// ---- entities
let ents=f.entities.map(e=>({...e}));
const key=e=>`${e.asset}@${e.at.x},${e.at.y}`;
const drop=new Set(["crate.small@7,10","table@7,7","chair.basic@7,6","chair.basic@8,8","plant.pot@6,9","plant.pot@23,9","shelf.basic@22,0","shelf.basic@32,0",
 "crate.small@22,10","plant.pot@0,12","plant.pot@0,19","shelf.basic@0,17","plant.pot@11,18","plant.pot@35,12","server.rack@47,12","shelf.basic@27,31","plant.pot@33,31","crate.small@26,22"]);
const before=ents.length; ents=ents.filter(e=>!drop.has(key(e))); if(before-ents.length!==drop.size) throw new Error("drop miss "+(before-ents.length));
const mv=(k,x,y)=>{const e=ents.find(e=>key(e)===k); if(!e) throw new Error("mv "+k); e.at={x,y};};
mv("door.basic@24,5",23,5);
mv("keycard.basic@36,2",11,25); mv("keycard.basic@44,25",45,25); mv("note.readable@36,3",12,25);
{const g=ents.find(e=>e.id==="guard-exec-post"); g.at={x:13,y:11}; g.overrides={"routine.route":"r-exec"};}
{const g=ents.find(e=>e.id==="guard-north"); g.at={x:24,y:11}; g.rot=180;}
{const g=ents.find(e=>e.id==="guard-ring"); g.at={x:11,y:17}; g.rot=90;}
{const g=ents.find(e=>e.id==="captain"); g.overrides={...g.overrides,"routine.route":"r-captain"};}
const ids={"printer.basic@24,0":"printer-meeting-1","printer.basic@24,12":"printer-open-n","printer.basic@14,19":"printer-open-s","printer.basic@34,22":"printer-copy-w","printer.basic@38,22":"printer-copy-e"};
for(const [k,id] of Object.entries(ids)){const e=ents.find(e=>key(e)===k); e.id=id; }
const grp={4:"manager-a",5:"manager-a",6:"meeting-1",7:"meeting-1",8:"manager-b",9:"manager-b",26:"server",27:"server",33:"restroom-a",34:"restroom-b",36:"kitchen",37:"kitchen",38:"storage",41:"copy"};
for(const [n,g] of Object.entries(grp)){const e=ents.find(e=>e.id===`lamp-${n}`); e.overrides={...e.overrides,"light.group":g};}
{const e=ents.find(e=>e.id==="lamp-16"); e.overrides={...e.overrides,"light.on":false};} // L-1 dark pocket where the corridor widens by the exit stair
const A=(asset,x,y,rot=0,id,ov)=>({asset,at:{x,y},rot,...(id?{id}:{}),...(ov?{overrides:ov}:{})});
const add=[
 A("door.basic",16,4,90,"door-exec-side"),
 A("door.basic",26,24,180,"door-closet"),
 A("door.basic",27,31,90,"door-storage-alley"),
 A("door.basic",34,30,90,"door-alley-copy"),
 // Quiet line behind the north corridor: meeting room 1 -> manager B -> east stair, out of guard-north's sweep.
 A("door.basic",40,5,90,"door-manager-b-stair"),
 A("stairs.basic",1,1,0,"exit-west"),
 A("table",12,7),A("chair.basic",12,6,90),A("chair.basic",13,8,270),
 A("shelf.basic",21,0),A("plant.pot",22,9),A("shelf.basic",33,0,90),
 A("shelf.basic",0,16,90),A("desk.basic",2,14,90),A("shelf.basic",27,29),
 A("partition.panel",1,22,90),A("partition.panel",3,22,90),A("partition.panel",1,30,90),A("partition.panel",3,30,90),
 A("cabinet.hide",8,12,0,"cabinet-lobby"),A("cabinet.hide",39,29,90,"cabinet-copy"),A("cabinet.hide",26,22,0,"cabinet-closet"),A("cabinet.hide",15,29,0,"cabinet-pantry"),A("cabinet.hide",47,19,0,"cabinet-server-e"),A("cabinet.hide",46,12,0,"cabinet-stair-e"),
 A("light.switch",20,9,0,"switch-manager-a",{"switch.group":"manager-a"}),
 A("light.switch",28,9,0,"switch-meeting-1",{"switch.group":"meeting-1"}),
 A("light.switch",34,9,0,"switch-manager-b",{"switch.group":"manager-b"}),
 A("light.switch",42,13,0,"switch-server",{"switch.group":"server"}),
 A("light.switch",14,23,0,"switch-kitchen",{"switch.group":"kitchen"}),
 A("light.switch",22,23,0,"switch-storage",{"switch.group":"storage"}),
 A("light.switch",37,23,0,"switch-copy",{"switch.group":"copy"}),
 A("light.switch",6,24,0,"switch-restroom-a",{"switch.group":"restroom-a"}),
 A("light.switch",6,29,0,"switch-restroom-b",{"switch.group":"restroom-b"}),
 A("note.readable",5,15,0,"note-exec-hint"),A("note.readable",37,29,0,"note-server-hint"),
];
const firstLamp=ents.findIndex(e=>e.asset==="lamp.ceiling"); ents.splice(firstLamp,0,...add);
const wp=(x,y,pause,face)=>({floor:0,at:{x,y},...(pause?{pause,face}:{})});
// A short look at the east stair end leaves the escape there a gap; the cabinet by the stair covers the wait.
for(const r of src.routes) if(r.id==="r-north") r.waypoints=[{floor:0,at:{x:24,y:11},pause:32,face:180},{floor:0,at:{x:46,y:11},pause:8,face:0}];
for(const r of src.routes) if(r.id==="r-ring") Object.assign(r,{mode:"pingpong",waypoints:[wp(11,17,40,90),wp(11,21),wp(37,21,24,90),wp(36,13,40,270)]});
const extraRoutes=[
 {id:"r-exec",mode:"pingpong",waypoints:[wp(13,11,40,180),wp(16,11,80,90)]},
 {id:"r-captain",mode:"pingpong",waypoints:[wp(45,27,600,180),wp(43,21),wp(37,20),wp(37,12),wp(44,11,600,90)]},
];
// ---- geometry out
const zoneIds=[...f.zones.map(z=>z.id),...Object.keys(newZones)];
const rectsOf=(id)=>{const used=[...Array(H)].map(()=>Array(W).fill(false));const out=[];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){ if(grid[y][x]!==id||used[y][x])continue; let w=0; while(x+w<W&&grid[y][x+w]===id&&!used[y][x+w])w++;
  let h=1; for(;y+h<H;h++){ let ok=true; for(let i=0;i<w;i++) if(grid[y+h][x+i]!==id||used[y+h][x+i]){ok=false;break;} if(!ok)break;}
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)used[y+j][x+i]=true; out.push({x,y,w,h});}
 return out;};
const zones=[],rooms=[],blocks=rectsOf("#");
const kindFix={"lobby":"lobby","restroom-a":"restroom","restroom-b":"restroom"};
const oldRoom=Object.fromEntries(f.rooms.map(r=>[r.id,r]));
for(const id of zoneIds){const rs=rectsOf(id); if(!rs.length) throw new Error("empty "+id);
 const z=f.zones.find(z=>z.id===id)??newZones[id]; zones.push({...z,...(kindFix[id]?{kind:kindFix[id]}:{}),rects:rs});
 const base=oldRoom[id]??{label:z.name,lit:z.light>0.3};
 rs.sort((a,b)=>b.w*b.h-a.w*a.h).forEach((r,i)=>rooms.push({id:i?`${id}-${i+1}`:id,label:i?`${base.label} (${i+1})`:base.label,rect:r,lit:base.lit}));}
const doorUnits=new Set(ents.filter(e=>e.asset==="door.basic").map(doorUnit));
const solidT=t=>t==="OFF"||t==="#";
const units=[];
const wallKind=(u,a,b)=>{ if(solidT(a)&&solidT(b)) return null; if(a==="#"||b==="#") return null; if(doorUnits.has(u)) return null;
 if(extraWalls.includes(u)) return "both"; if(a===b) return null; if(a!=="OFF"&&b!=="OFF"&&open.has(pk(a,b))) return null; return glass.has(u)?"move":"both";};
const runs=[];
for(let y=0;y<=H;y++){let cur=null;for(let x=0;x<=W;x++){const k=x<W?wallKind(`h${x},${y}`,at(x,y-1),at(x,y)):null;
 if(cur&&cur.k===k){cur.len++;continue;} if(cur&&cur.k) runs.push({x:cur.x,y,len:cur.len,axis:"h",...(cur.k!=="both"?{blocks:cur.k}:{})}); cur={x,k,len:1};}}
for(let x=0;x<=W;x++){let cur=null;for(let y=0;y<=H;y++){const k=y<H?wallKind(`v${x},${y}`,at(x-1,y),at(x,y)):null;
 if(cur&&cur.k===k){cur.len++;continue;} if(cur&&cur.k) runs.push({x,y:cur.y,len:cur.len,axis:"v",...(cur.k!=="both"?{blocks:cur.k}:{})}); cur={y,k,len:1};}}
const J=o=>JSON.stringify(o).replace(/":/g,'": ').replace(/,"/g,', "').replace(/,\{/g,", {");
const L=(arr,ind)=>arr.map(o=>ind+J(o)).join(",\n");
const out=`{
  "schemaVersion": 3,
  "name": ${JSON.stringify(src.name)},
  "tile": ${src.tile},
  "size": {"w": ${W}, "h": ${H}},
  "seed": ${src.seed},
  "floors": [
    {
      "id": 0,
      "label": ${JSON.stringify(f.label)},
      "rooms": [
${L(rooms,"        ")}
      ],
      "blocks": [
${L(blocks,"        ")}
      ],
      "edges": [
${L(runs,"        ")}
      ],
      "zones": [
${L(zones,"        ")}
      ],
      "entities": [
${L(ents,"        ")}
      ]
    }
  ],
  "routes": [
${L([...src.routes,...extraRoutes],"    ")}
  ]
}
`;
JSON.parse(out); writeFileSync(P,out); console.log("rooms",rooms.length,"blocks",blocks.length,"edges",runs.length,"ents",ents.length,"open",[...open].join(" "));
