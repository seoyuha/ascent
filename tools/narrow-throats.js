"use strict";
const fs=require("fs"),path=require("path");const root=path.join(__dirname,"..");
const sources=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const run=new Function("window",sources+`
World.load(window.WORLD_DATA);
const D=window.WORLD_DATA,R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
D.version=CFG.MAP_VERSION;D.structures=D.structures||[];
let seq=4000, rs=34491;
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
let report=[];
for(let r=0;r<8;r++){
 let n=0;const hosts=R.filter(p=>p.main&&!p.safe&&!p.goal&&!p.move&&p.region===r&&p.w<88);
 for(const h of hosts){
  if(n>=2)break;
  const cx=h.x+h.w/2;
  // Short staggered inward lips force a narrower opening near one existing step.
  for(const gap of [84,100,116,132]){
   if(gap<h.w+12)continue;
   let done=false;
   for(const sign of [1,-1]){
    const w=20,hh=38,xa=Math.round(cx-gap/2-w),xb=Math.round(cx+gap/2),ya=h.y-55+(sign<0?26:0),yb=h.y-55+(sign>0?26:0);
    const ps=[make(r,xa,ya,w,hh,"throat"),make(r,xb,yb,w,hh,"throat")];
    if(commit(ps)){D.structures.push({region:r,kind:"throat",x:xa,y:Math.min(ya,yb),w:xb+w-xa,h:hh+26,gap,host:h.id});n++;done=true;break}
   }if(done)break;
  }
 }
 report.push({region:r,throats:n});console.log(JSON.stringify(report.at(-1)));
}
D.throatReport=report;return D;
`);
const output=run({});
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v0.7 original connected terrain */\nwindow.WORLD_DATA = "+JSON.stringify(output)+";\n");
