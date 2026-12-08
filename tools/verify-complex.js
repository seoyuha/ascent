"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
new Function("window",code+`
World.load(window.WORLD_DATA);const R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H,routes=World.geometricRoutes;
const reset=()=>{for(const p of World.moving){p.x=p.baseX;p.y=p.baseY;p.dx=p.dy=0;}for(const p of [...World.fragile,...World.crumble])p.solid=true;};
function find(a,b,hard=false,rebound=null){
 const x0=Math.max(0,a.x),x1=Math.min(960-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3]){
  const q=Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,dir,k/16,220,{bumpers:true,...(hard?{headwind:.9,heavy:.9}:{})});
  if(q.plat===b&&(!rebound||q.rebounds.includes(rebound)))return {...q,x0:x0+(x1-x0)*i/4,dir,k:k/16};
 }return null;
}
function slide(s,t,q){const p=Physics.newPlayer(q.x,q.y);p.onGround=true;p.ground=s;p.vx=s.slope.dir*1.6;for(let i=0;i<300;i++){Physics.step(p,{}, {near:World.near.bind(World),floor:World.floor},{},i/60);if(p.ground===t&&p.onGround)return true;if(p.y>t.y+90)break}return false;}
function link(a,b,hard){
 const z=routes.find(z=>z.source===a.id&&z.target===b.id);if(!z)return !!find(a,b,hard);
 const tech=World.byId.get(z.tech);
 if(z.kind==="rebound")return !!find(a,b,hard,tech.id);
 if(z.kind==="slope"){const q=find(a,tech,hard);return !!q&&slide(tech,b,q);}
 const ox=tech.x,oy=tech.y;let enter=false,exit=false;
 for(const k of [1,0,-1]){tech.x=tech.baseX+k*(tech.range||0);tech.y=tech.baseY+k*(tech.rangeY||0);enter=enter||!!find(a,tech,hard);exit=exit||!!find(tech,b,hard);}
 tech.x=ox;tech.y=oy;return enter&&exit;
}
const failures=[];for(let i=1;i<R.length;i++)for(const hard of [false,true])if(!link(R[i-1],R[i],hard))failures.push({from:R[i-1].id,to:R[i].id,hard});
console.log(JSON.stringify({main:R.length-1,failures}));
function jump(a,b,t,x,dir,k,hard=false,wall=null){
 World.update(t);const p=Physics.newPlayer(x,a.y-PH);p.vy=-(CFG.JV_MIN+k*(CFG.JV_MAX-CFG.JV_MIN))*(hard?.9:1);p.vx=dir*(CFG.JH_MIN+k*(CFG.JH_MAX-CFG.JH_MIN))*(hard?.9:1);p.onGround=false;p.skipG=true;p.airT=-1;let hit=false;
 for(let f=0;f<260;f++){const now=t+f/60;World.update(now,p);const e=Physics.step(p,{},World,{},now);if(e.rebound===wall)hit=true;if(e.landed)return e.landed.plat===b&&(!wall||hit)?{p,t:now,x,dir,k}:null;}
 return null;
}
function timedSlope(z,t,x,d,k,hard){const a=World.byId.get(z.source),b=World.byId.get(z.target),s=World.byId.get(z.tech),j=jump(a,s,t,x,d,k,hard);if(!j)return false;const p=j.p;
 for(let f=1;f<300;f++){const now=j.t+f/60;World.update(now,p);Physics.step(p,{},World,{},now);if(p.onGround&&p.ground===b)return true;if(p.y>b.y+85)return false}return false;
}
function normalSkill(z,hard){
 const a=World.byId.get(z.source),b=World.byId.get(z.target),times=[0,.6,1.2,2.3,3.4,4.6,6,7.5,9,11];
 const act=(t,x,d,k)=>z.kind==="slope"?timedSlope(z,t,x,d,k,hard):!!jump(a,b,t,x,d,k,hard,z.tech);
 for(const t of times)if(act(t,z.launchX,z.direction,z.charge))return {t,x:z.launchX,dir:z.direction,k:z.charge};
 const x0=Math.max(0,a.x),x1=Math.min(960-PW,a.x+a.w-PW);
 for(const t of times)for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [z.direction,0,-z.direction])for(const i of [2,0,4,1,3]){
 const x=x0+(x1-x0)*i/4;if(act(t,x,dir,k/16))return {t,x,dir,k:k/16};}
 return null;
}
function liftSkill(z,hard){
 const a=World.byId.get(z.source),b=World.byId.get(z.target),m=World.byId.get(z.tech),times=[0,.6,1.2,2.3,3.4,4.6,6,7.5,9,11];
 const x0=Math.max(0,a.x),x1=Math.min(960-PW,a.x+a.w-PW),dir0=Math.sign(m.baseX+m.w/2-a.x-a.w/2)||1;
 const launches=[[z.launchX,z.direction,z.charge]];for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [dir0,0,-dir0])for(const i of [2,0,4,1,3])launches.push([x0+(x1-x0)*i/4,dir,k/16]);
 for(const t of times)for(const [sx,dir,k] of launches){
  const j=jump(a,m,t,sx,dir,k,hard);if(!j)continue;
  const offset=j.p.x-m.x,landY=m.y,landTime=j.t,landV=j.p.vx;
  for(const wait of [.8,1.2,1.7,2.3,3,4,5,6,7]){
   World.update(landTime);m.dx=m.dy=0;const p=Physics.newPlayer(m.x+offset,m.y-PH);p.onGround=true;p.ground=m;p.vx=landV;
   let safe=true;
   for(let f=1;f<=Math.round(wait*60);f++){
    const now=landTime+f/60;World.update(now,p);const input=f<=14&&Math.abs(p.vx)>.3?(p.vx>0?{left:true}:{right:true}):{};Physics.step(p,input,{near:World.near.bind(World),floor:World.floor},{},now);
    if(!p.onGround||p.ground!==m){safe=false;break}
   }
   if(!safe||m.y>landY-22)continue;
   const tt=landTime+Math.round(wait*60)/60,exitX=p.x,ride=Math.round(landY-m.y),d0=Math.sign(b.x+b.w/2-m.x-m.w/2)||1;
   for(const ek of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const ed of [d0,0,-d0]){
    const out=jump(m,b,tt,exitX,ed,ek/16,hard);
    if(out)return {t,x:sx,dir,k,landTime,wait,exitTime:tt,exitX,exitDir:ed,exitK:ek/16,ride};
   }
  }
 }
 return null;
}
const tests=[];
for(const z of routes){reset();const n=z.kind==="lift"?liftSkill(z,false):normalSkill(z,false),h=z.kind==="lift"?liftSkill(z,true):normalSkill(z,true);
 tests.push({id:z.id,region:z.region,kind:z.kind,span:z.span,normal:n,hard:h,proof:z.proof});console.log(JSON.stringify(tests.at(-1)));}
const count={total:World.platforms.length-1,main:R.length-1,safe:World.safes.length,regions:World.complexRegions.length,stages:routes.length,movers:World.moving.length,scenario:World.scenarios.length};
console.log(JSON.stringify(count));if(failures.length||tests.some(x=>!x.normal||!x.hard||x.proof?.escaped))throw Error("complex route test failed");
`)({});
