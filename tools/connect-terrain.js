"use strict";
const fs=require("fs"),path=require("path");const root=path.join(__dirname,"..");
const sources=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const run=new Function("window",sources+`
World.load(window.WORLD_DATA);
const D=window.WORLD_DATA,R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
D.version=CFG.MAP_VERSION;D.structures=[];
let seq=0, rs=327492;
const rnd=()=>{rs=(Math.imul(rs,1664525)+1013904223)>>>0;return rs/4294967296};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function add(p){p.solid=true;World.platforms.push(p);for(let b=Math.floor((p.y-200)/270);b<=Math.floor((p.y+p.h+200)/270);b++){if(!World.buckets.has(b))World.buckets.set(b,[]);World.buckets.get(b).push(p)}}
function del(p){World.platforms.splice(World.platforms.indexOf(p),1);for(const a of World.buckets.values()){const i=a.indexOf(p);if(i>=0)a.splice(i,1)}}
function reach(a,b,hard=false,need=1){
 const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW),dir=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;let n=0;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const d of [dir,0,-dir])for(const i of [2,0,4,1,3])
 if(Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,d,k/16,200,{bumpers:true,...(hard?{headwind:.9,heavy:.9}:{})}).plat===b&&++n>=need)return true;
 return false;}
function bounds(p){return {x:p.x-(p.range||0),y:p.y,w:p.w+2*(p.range||0),h:p.h}}
function check(y0,y1){for(let i=1;i<R.length;i++)if(R[i].y>=y0-275&&R[i-1].y<=y1+275){if(!reach(R[i-1],R[i],false,2)||!reach(R[i-1],R[i],true))return false}return true;}
function clear(p,host=null){return !World.near(p.y-100,p.y+p.h+100).some(q=>q!==host&&q!==World.floor&&Physics.overlap({x:p.x-2,y:p.y-2,w:p.w+4,h:p.h+4},bounds(q))) &&
 !D.items.some(o=>Physics.overlap({x:o.x-20,y:o.y-20,w:40,h:40},p))&&!D.secrets.some(q=>Physics.overlap(p,q))&&!D.bumpers.some(q=>Physics.overlap({x:q.x-q.r-8,y:q.y-q.r-8,w:q.r*2+16,h:q.r*2+16},p))&&!D.water.some(q=>Physics.overlap(p,{x:q.x,y:q.y0,w:q.w,h:q.y1-q.y0}));}
function make(r,x,y,w,h,form,host){return {id:"structure_"+r+"_"+(++seq),x:Math.round(x),y:Math.round(y),w:Math.round(w),h:Math.round(h),type:"stone",region:r,barrier:"terrain",structure:form,...(host?{join:host.id}:{})}}
function commit(ps,host=null){
 if(ps.some(p=>p.w<18||p.h<16||p.x<0||p.x+p.w>CFG.W||!clear(p,host)))return false;
 ps.forEach(add);
 if(!check(Math.min(...ps.map(p=>p.y)),Math.max(...ps.map(p=>p.y+p.h)))){ps.forEach(del);return false}
 for(const p of ps){let c={...p};delete c.solid;D.platforms.push(c)}return true;
}
const names=["root-shelves","drain-gallery","rampart-shafts","iron-foundry","crystal-grotto","buried-tunnels","sky-arches","sanctuary-pillars"];
let report=[];
for(let r=0;r<8;r++){
 const hosts=R.filter(p=>p.main&&p.region===r&&!p.safe&&!p.goal&&!p.move);
 let ledges=0,caves=0,shafts=0,bridges=0,movers=0;
 // Connect real ledges to the outer walls via solid integrated side mass. Prefer side ledges.
 for(const h of [...hosts].sort((a,b)=>Math.min(a.x,960-a.x-a.w)-Math.min(b.x,960-b.x-b.w))){
  if(ledges>=4)break;
  const side=h.x+h.w/2<480?0:1,edge=side?h.x+h.w:h.x,dist=side?960-edge:edge;
  if(dist<18||dist>230||D.platforms.some(p=>p.join===h.id))continue;
  for(const hh of [120,84,56]){
   const p=make(r,side?edge:0,h.y+7,dist,hh,"ledge",h);
   if(commit([p],h)){h.attached=true;const d=D.platforms.find(p=>p.id===h.id);d.attached=true;ledges++;break}
  }
 }
 // Solid arch/tunnel alcoves: roof and side wall border an open chamber; a matched low floor creates a real passage.
 // Use side-located chambers with distinct regional dimensions, leaving original route clear.
 const regionTop=21600-(r+1)*2700;
 const target=[.13,.30,.47,.64,.81].map(f=>regionTop+Math.round(2700*f));
 for(const yy of target){
  if(caves>=2)break;
  for(const side of (caves%2?[1,0]:[0,1])){
   let done=false;
   for(const ww of [200,168,136,112]){
    const hh=[116,104,122,108,98,102,134,120][r],x=side?960-ww:0;
    const wallW=36+((r*7)%24),wallX=side?960-wallW:0;
    const p1=make(r,x,yy,ww,24,"cave-roof"),p2=make(r,wallX,yy+24,wallW,hh,"cave-side"),p3=make(r,x,yy+24+hh,ww-15,24,"cave-floor");
    if(commit([p1,p2,p3])){D.structures.push({region:r,style:names[r],kind:"cave",x,y:yy,w:ww,h:hh+48,side});caves++;done=true;break}
   }if(done)break;
  }
 }
 // Central narrow corridors: two pillars define a playable vertical gap around the actual climb route.
 for(const h of hosts.filter((_,i)=>i%4===2)){
  if(shafts>=2)break;
  const center=h.x+h.w/2,yy=h.y-60;
  for(const gap of [218,180,145,122]){
   const w=42+r%3*8,hh=95+r%4*15;
   const lx=Math.round(center-gap/2-w),rx=Math.round(center+gap/2);
   if(lx<0||rx+w>960)continue;
   const ps=[make(r,lx,yy,w,hh,"shaft"),make(r,rx,yy,w,hh,"shaft")];
   if(commit(ps)){D.structures.push({region:r,style:names[r],kind:"shaft",x:lx,y:yy,w:rx+w-lx,h:hh,gap});shafts++;break}
  }
 }
 // A sparser centered bracket under a shelf forms a suspended bridge/pier with solid collision.
 for(const h of hosts.filter((_,i)=>i%5===3)){
  if(bridges>=2)break;if(h.attached||h.w<62)continue;
  const x=h.x+(h.w-28)/2;
  for(const hh of [90,58,36]){
   const p=make(r,x,h.y+h.h,28,hh,"pier",h);
   if(commit([p],h)){D.platforms.find(p=>p.id===h.id).pier=true;bridges++;break}
  }
 }
 // Turn existing non-fragile branch/buffer platforms into visibly moving platforms.
 // Test at 3 phases and protect nearby main links; branches keep optional access from real route.
 const candidates=World.platforms.filter(p=>p.region===r&&!p.main&&!p.barrier&&!p.fragile&&!p.move&&(p.branch||p.buffer));
 for(const m of candidates){
  if(movers>=2)break;
  const old=m.x; let ok=false;
  for(const range of [42,30,20]){
   if(old-range<0||old+m.w+range>960)continue;
   const sweep={x:old-range,y:m.y-4,w:m.w+2*range,h:m.h+8};
   if(World.near(m.y-80,m.y+80).some(p=>p!==m&&Physics.overlap(sweep,bounds(p))))continue;
   let valid=true;
   const from=R.filter(p=>p.main&&p.region===r&&p.y>m.y&&p.y-m.y<136&&!p.move);
   const to=R.filter(p=>p.main&&p.region===r&&p.y<m.y&&m.y-p.y<136&&!p.move);
   if(!from.length||!to.length)continue;
   for(const xx of [old-range,old,old+range]){m.x=xx;
    if(!check(m.y,m.y+m.h)||!from.some(p=>reach(p,m))||!to.some(p=>reach(m,p))){valid=false;break}}
   m.x=old;
   if(!valid)continue;
   const move={range,speed:[.73,.55,.75,.85,.65,.61,.8,.72][r],phase:(r+1)*.7+movers*1.2};
   m.move=move;m.baseX=old;m.range=range;m.speed=move.speed;m.phase=move.phase;World.moving.push(m);
   const d=D.platforms.find(p=>p.id===m.id);d.move=move;d.structureMove=true;
   for(const it of D.items)if(Math.abs(it.y-m.y+30)<8&&it.x>=old&&it.x<=old+m.w){it.carrierId=m.id;it.carrierOffset=it.x-old;}
   movers++;ok=true;break;
  }
 }
 report.push({region:r,ledges,caves,shafts,bridges,movers});console.log("region",r,JSON.stringify(report.at(-1)));
}
D.structureReport=report;
return D;
`);
const output=run({});
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v0.7 original connected terrain */\nwindow.WORLD_DATA = "+JSON.stringify(output)+";\n");

