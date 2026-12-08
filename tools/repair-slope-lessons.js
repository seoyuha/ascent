"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const D=new Function("window",code+`
World.load(window.WORLD_DATA);
const D=window.WORLD_DATA,R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
D.version=CFG.MAP_VERSION;let seq=7000,seed=383973;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const ri=(a,b)=>Math.floor(a+rand()*(b-a+1));
function add(p){p.solid=true;World.platforms.push(p);const vr=p.rangeY||0;for(let b=Math.floor((p.y-vr-200)/270);b<=Math.floor((p.y+p.h+vr+200)/270);b++){if(!World.buckets.has(b))World.buckets.set(b,[]);World.buckets.get(b).push(p)}}
function del(p){World.platforms.splice(World.platforms.indexOf(p),1);for(const a of World.buckets.values()){const i=a.indexOf(p);if(i>=0)a.splice(i,1)}}
function bound(p){return {x:p.x-(p.range||0),y:p.y-(p.rangeY||0),w:p.w+2*(p.range||0),h:p.h+2*(p.rangeY||0)}}
function find(a,b,opt={},need=1){
 const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;let n=0;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3]){
  const res=Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,dir,k/16,200,{bumpers:true,...(opt.hard?{headwind:.9,heavy:.9}:{}),disableRebound:opt.disableRebound});
  if(res.plat===b&&(!opt.rebound||res.rebounds.includes(opt.rebound))&&++n>=need)return {...res,launchX:x0+(x1-x0)*i/4,dir,charge:k/16};
 }return null;
}
function check(y0,y1){for(let i=1;i<R.length;i++)if(R[i].y>=y0-300&&R[i-1].y<=y1+300){if(!find(R[i-1],R[i],{},2)||!find(R[i-1],R[i],{hard:true}))return false}return true;}
function clear(b,ignore=null){
 if(b.x<5||b.x+b.w>955||b.y<50||b.y+b.h>21600)return false;
 return !World.near(b.y-120,b.y+b.h+120).some(q=>q!==ignore&&q!==World.floor&&Physics.overlap({x:b.x-3,y:b.y-3,w:b.w+6,h:b.h+6},bound(q)))&&!D.items.some(o=>Physics.overlap({x:o.x-20,y:o.y-20,w:40,h:40},b))&&!D.secrets.some(q=>Physics.overlap(b,q))&&!D.bumpers.some(q=>Physics.overlap({x:q.x-q.r-6,y:q.y-q.r-6,w:q.r*2+12,h:q.r*2+12},b))&&!D.water.some(q=>Physics.overlap(b,{x:q.x,y:q.y0,w:q.w,h:q.y1-q.y0}));
}
const lessons=D.climbLessons.filter(q=>q.type==="slope");
function sample(sl,target,source){
 const x0=Math.max(0,source.x),x1=Math.min(CFG.W-PW,source.x+source.w-PW),dir=Math.sign(sl.x+sl.w/2-source.x-source.w/2)||1;
 let best=null;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const d of [dir,0,-dir])for(const i of [0,2,4,1,3]){
  const x=x0+(x1-x0)*i/4,res=Physics.simulate(World,x,source.y-PH,d,k/16,200,{bumpers:true});if(res.plat!==sl)continue;
  const p=Physics.newPlayer(res.x,res.y);p.ground=sl;p.onGround=true;p.vx=sl.slope.dir*1.6;const ox=p.x;
  for(let f=0;f<120;f++){Physics.step(p,{}, {near:World.near.bind(World),floor:World.floor},{},f/60);if(p.onGround&&p.ground===target){const dist=Math.round(Math.abs(p.x-ox));if(!best||dist>best.dist)best={dist,source:source.id,launchX:x,direction:d,charge:k/16};break}if(p.y>target.y+65)break;}
  if(best&&best.dist>=sl.w*.64)return best;
 }
 return best;
}
for(const l of lessons){
 const sl=World.platforms.find(p=>p.id===l.id),target=World.platforms.find(p=>p.id===l.target);
 const hs=R.filter(p=>p.main&&p.region===l.region&&p!==target&&!p.move&&!p.safe&&!p.goal&&Math.abs(p.y-sl.y)<210&&Math.abs(p.x+p.w/2-sl.x-sl.w/2)<295).sort((a,b)=>Math.abs(a.y-sl.y)-Math.abs(b.y-sl.y));
 let best=null;for(const p of hs){const res=sample(sl,target,p);if(res&&(!best||res.dist>best.dist))best=res;if(best&&best.dist>=sl.w*.64)break}
 if(best){Object.assign(l,best);console.log(l.id,best.dist);}
 else console.log("FAILED",l.id);
}
return D;
`)({});
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v0.9 terrain skills */\nwindow.WORLD_DATA = "+JSON.stringify(D)+";\n");
