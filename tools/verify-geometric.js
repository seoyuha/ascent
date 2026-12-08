"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
new Function("window",code+`
World.load(window.WORLD_DATA);const R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H,routes=World.geometricRoutes;
function find(a,b,hard=false,rebound=null,disable=false){
 const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3]){
  const q=Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,dir,k/16,220,{bumpers:true,disableRebound:disable,...(hard?{headwind:.9,heavy:.9}:{})});
  if(q.plat===b&&(!rebound||q.rebounds.includes(rebound)))return {...q,launchX:x0+(x1-x0)*i/4,direction:dir,charge:k/16};
 }return null;
}
function slide(s,t,q){const p=Physics.newPlayer(q.x,q.y);p.onGround=true;p.ground=s;p.vx=s.slope.dir*1.6;let x=p.x;for(let i=0;i<300;i++){Physics.step(p,{}, {near:World.near.bind(World),floor:World.floor},{},i/60);if(p.ground===t&&p.onGround)return Math.abs(p.x-x);if(p.y>t.y+90)break}return 0}
function link(a,b,hard){
 const z=routes.find(z=>z.source===a.id&&z.target===b.id);if(!z)return !!find(a,b,hard);
 const o=World.byId.get(z.tech);
 if(z.kind==="rebound")return !!find(a,b,hard,o.id);
 const q=find(a,o,hard);return !!q&&slide(o,b,q)>20;
}
const fails=[];for(let i=1;i<R.length;i++)for(const hard of [false,true])if(!link(R[i-1],R[i],hard))fails.push({from:R[i-1].id,to:R[i].id,hard});
console.log(JSON.stringify({main:R.length-1,failures:fails}));
function bypass(z,windTime=null){
 const src=World.byId.get(z.source),target=World.byId.get(z.target),tech=World.byId.get(z.tech),lo=World.byId.get(z.lower),cut=target.y+1;
 if(z.kind==="slope")tech.solid=false;
 const starts=[lo,...World.platforms.filter(p=>p.solid&&!p.slope&&p.y>=lo.y&&p.y<lo.y+280)],seen=new Set(starts),queue=[...starts];let escaped=null;
 while(queue.length&&!escaped){const p=queue.shift();if(p.y<=cut){escaped=p.id;break;}
  const x0=Math.max(0,p.x),x1=Math.min(960-PW,p.x+p.w-PW);
  outer:for(const dir of [-1,0,1])for(let k=0;k<=24;k++)for(const i of [0,1,2,3,4,5,6]){
   const q=Physics.simulate(World,x0+(x1-x0)*i/6,p.y-PH,dir,k/24,220,{bumpers:true,disableRebound:z.kind==="rebound",wind:windTime!==null,t:windTime||0}).plat;
   if(q&&q.y<=cut&&q!==tech){escaped=q.id;break outer;}
   if(q&&q.solid&&!seen.has(q)&&q!==World.floor&&q.y>=lo.y-1250&&q.y<lo.y+340){seen.add(q);queue.push(q);}
  }
 }
 tech.solid=true;return {escaped,reached:seen.size};
}
function timed(z,t,sx,dir,k,hard=false){
 const source=World.byId.get(z.source),target=World.byId.get(z.target),tech=World.byId.get(z.tech);
 World.update(t);const p=Physics.newPlayer(sx,source.y-PH);p.vy=-(CFG.JV_MIN+k*(CFG.JV_MAX-CFG.JV_MIN))*(hard?.9:1);p.vx=dir*(CFG.JH_MIN+k*(CFG.JH_MAX-CFG.JH_MIN))*(hard?.9:1);p.onGround=false;p.skipG=true;p.airT=-1;
 let hit=false,f0=0,landed=null;
 for(let i=0;i<260;i++){World.update(t+i/60,p);const e=Physics.step(p,{},World,{},t+i/60);if(e.rebound===tech.id)hit=true;if(e.landed){landed=e.landed.plat;f0=i;break}}
 if(z.kind==="rebound")return hit&&landed===target;
 if(landed!==tech)return false;
 for(let i=1;i<300;i++){World.update(t+(f0+i)/60,p);Physics.step(p,{},World,{},t+(f0+i)/60);if(p.ground===target&&p.onGround)return true;if(p.y>target.y+90)return false}
 return false;
}
const tests=[];
for(const z of routes){
 // reset dynamic poses for static no-tech graph; then execute a genuine timed route with wind/water/moving geometry.
 for(const p of World.moving){p.x=p.baseX;p.y=p.baseY;p.dx=p.dy=0;}for(const p of [...World.fragile,...World.crumble])p.solid=true;
 const proof=bypass(z); const windChecks=z.region===2||z.region===7?[bypass(z,1.3),bypass(z,5.3)]:[];const a=World.byId.get(z.source),b=World.byId.get(z.target),o=World.byId.get(z.tech);
 let n=null,h=null;
 for(const hard of [false,true]){
  let pass=null;
  for(const t of [0,.6,1.2,2.3,3.4,4.6,6,7.5,9,11]){
   if(timed(z,t,z.launchX,z.direction,z.charge,hard)){pass={t,x:z.launchX,dir:z.direction,k:z.charge};break}
  }
  if(!pass){const x0=Math.max(0,a.x),x1=Math.min(960-PW,a.x+a.w-PW);
   outer:for(const t of [0,1,2,3,4.5,6,8,10])for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [z.direction,0,-z.direction])for(const i of [2,0,4,1,3]){
    const x=x0+(x1-x0)*i/4;if(timed(z,t,x,dir,k/16,hard)){pass={t,x,dir,k:k/16};break outer}
   }
  }
  if(hard)h=pass;else n=pass;
 }
 tests.push({region:z.region,kind:z.kind,proof,windChecks,normal:n,hard:h,span:z.kind==="slope"?o.w:a.y-b.y});console.log(JSON.stringify(tests.at(-1)));
}
const count={total:World.platforms.length-1,main:R.length-1,safe:World.safes.length,routes:routes.length,movers:World.moving.length,scenario:World.scenarios.length};
console.log(JSON.stringify(count));
if(fails.length||tests.some(z=>z.proof.escaped||z.windChecks.some(q=>q.escaped)||!z.normal||!z.hard))throw Error("geometric route test failed");
`)({});

