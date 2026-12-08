"use strict";
const fs=require("fs"),path=require("path");const root=path.join(__dirname,"..");
const sources=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const run=new Function("window",sources+`
World.load(window.WORLD_DATA);
const D=window.WORLD_DATA,R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
D.version=CFG.MAP_VERSION;D.structures=D.structures||[];
let seq=1000, rs=178192;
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
const styles=["root-shelves","drain-gallery","rampart-shafts","iron-foundry","crystal-grotto","buried-tunnels","sky-arches","sanctuary-pillars"];
const out=[];
for(let r=0;r<8;r++){
 let alcoves=0,passages=0,mainMoves=0,extraMoves=0;
 const hs=R.filter(p=>p.main&&p.region===r&&!p.safe&&!p.goal&&!p.move);
 // Main-route ledge alcoves. Existing ledge is its real floor, ceiling is offset from path.
 for(const h of hs){
  if(alcoves>=2)break; if(h.w<54||h.y<150||h.x<30||h.x+h.w>930)continue;
  for(const side of [h.x<480?-1:1,h.x<480?1:-1]){
   let done=false;
   const edge=side<0?h.x:h.x+h.w;
   for(const d of [76,94,112,130]){
    const w=side<0?34:34,hh=d-20;
    const x=side<0?edge-w:edge;
    const roofx=side<0?x:x-34,roofw=68;
    const ps=[make(r,x,h.y-d+20,w,hh,"alcove-wall",h),make(r,roofx,h.y-d,roofw,20,"alcove-roof",h)];
    if(ps.some(p=>p.x<0||p.x+p.w>960))continue;
    if(commit(ps,h)){D.structures.push({region:r,style:styles[r],kind:"alcove",x:Math.min(x,roofx),y:h.y-d,w:roofw,h:d,host:h.id,side:side<0?0:1});D.platforms.find(p=>p.id===h.id).alcove=true;alcoves++;done=true;break}
   }if(done)break;
  }
 }
 // Place a gate around a stretch of the actual route. Two columns can be staggered, giving an S-shaped throat.
 for(let i=4;i<R.length-3;i++){
  const h=R[i];if(h.region!==r||h.safe||h.move||passages>=2)continue;
  const cx=h.x+h.w/2;
  for(const gap of [164,202,238]){
   const w=28,hh=50+(r%3)*12;
   const x1=cx-gap/2-w,x2=cx+gap/2,y1=h.y-18,y2=h.y-64;
   if(x1<0||x2+w>960)continue;
   const ps=[make(r,x1,y1,w,hh,"passage"),make(r,x2,y2,w,hh,"passage")];
   if(commit(ps)){D.structures.push({region:r,style:styles[r],kind:"passage",x:x1,y:y2,w:x2+w-x1,h:hh+46,gap});passages++;break}
  }
 }
 // Introduce safely testable short-range main route lifts, including early regions.
 for(const m of hs.filter((_,i)=>i%3===0)){
  if(mainMoves>=1)break;if(m.attached||m.alcove||m.move||m.w<54||D.platforms.some(p=>p.join===m.id)||D.items.some(it=>Math.abs(it.y-m.y)<55&&it.x>=m.x-10&&it.x<=m.x+m.w+10))continue;
  const old=m.x;
  for(const range of [28,18,12]){
   if(old-range<0||old+m.w+range>960)continue;
   const sweep={x:old-range-4,y:m.y-5,w:m.w+2*range+8,h:m.h+10};
   if(World.near(m.y-80,m.y+80).some(p=>p!==m&&Physics.overlap(sweep,bounds(p))))continue;
   let ok=true;
   for(const xx of [old-range,old,old+range]){m.x=xx;if(!check(m.y,m.y+m.h)){ok=false;break}}
   m.x=old;if(!ok)continue;
   const move={range,speed:.54+r*.035,phase:r*.81};
   Object.assign(m,{move,baseX:old,range,speed:move.speed,phase:move.phase});World.moving.push(m);
   const d=D.platforms.find(p=>p.id===m.id);d.move=move;d.structureMove=true;mainMoves++;break;
  }
 }
 out.push({region:r,alcoves,passages,mainMoves});console.log(JSON.stringify(out.at(-1)));
}
D.routeStructures=out;
return D;
`);
const output=run({});
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v0.7 original connected terrain */\nwindow.WORLD_DATA = "+JSON.stringify(output)+";\n");
