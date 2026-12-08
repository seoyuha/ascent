"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
new Function("window",code+`
World.load(window.WORLD_DATA);
const R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H,map=World.byId;
function find(a,b,opt={},need=1){
 const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;let n=0;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3]){
  const res=Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,dir,k/16,200,{bumpers:true,...(opt.hard?{headwind:.9,heavy:.9}:{}),disableRebound:opt.disableRebound});
  if(res.plat===b&&(!opt.rebound||res.rebounds.includes(opt.rebound))&&++n>=need)return {...res,launchX:x0+(x1-x0)*i/4,dir,charge:k/16};
 }return null;
}
const slopes=[],bounces=[];
for(const l of World.climbLessons){
 const source=map.get(l.source),target=map.get(l.target),p=map.get(l.id);
 const res=Physics.simulate(World,l.launchX,source.y-PH,l.direction,l.charge,200,{bumpers:true});
 if(l.type==="slope"){
  const hit=res.plat===p;let reaches=false,proper=true,ignored=true,dist=0;
  if(hit){const q=Physics.newPlayer(res.x,res.y);q.onGround=true;q.ground=p;q.vx=p.slope.dir*1.6;const original=q.x;
   for(let f=0;f<120;f++){
    Physics.step(q,{charge:true,left:p.slope.dir>0,right:p.slope.dir<0},{near:World.near.bind(World),floor:World.floor},{},f/60);
    if(q.ground===p){proper=proper&&Math.abs(q.y+q.h-Physics.slopeY(p,q.x+q.w/2))<.01;ignored=ignored&&!q.charging;}
    if(q.ground===target&&q.onGround){reaches=true;dist=Math.round(Math.abs(q.x-original));break}
    if(q.y>target.y+70)break;
   }
  }
  slopes.push({id:p.id,region:l.region,hit,reaches,proper,ignored,dist});
 }else{
  const hit=res.plat===target&&res.rebounds.includes(p.id),direct=find(source,target,{disableRebound:true})!==null,exit=!!find(target,map.get(l.exit));
  bounces.push({id:p.id,region:l.region,hit,direct,exit,rebounds:res.rebounds.length,charge:l.charge});
 }
}
const brakes=[];
for(const p of World.main.filter(p=>p.surface)){
 const i=R.indexOf(p),a=R[i-1],x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW),d=Math.sign(p.x+p.w/2-a.x-a.w/2)||1;
 let brake=false,landSpeed=0;
 outer:for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const j of [2,0,4,1,3]){
 const res=Physics.simulate(World,x0+(x1-x0)*j/4,a.y-PH,dir,k/16,200,{bumpers:true});
 if(res.plat!==p)continue;
 const q=Physics.newPlayer(res.x,res.y);q.onGround=true;q.ground=p;q.vx=res.vx;let stable=true;
 for(let f=0;f<25;f++){const v=q.vx,input=f<12&&Math.abs(v)>.30?(v>0?{left:true}:{right:true}):{};Physics.step(q,input,{near:World.near.bind(World),floor:World.floor},{},f/60);if(!q.onGround||q.ground!==p){stable=false;break}}
 if(stable&&Math.abs(q.vx)<1.1){brake=true;landSpeed=Math.round(Math.abs(res.vx)*100)/100;break outer}
 }
 brakes.push({id:p.id,region:p.region,surface:p.surface,brake,landSpeed});
}
// Isolate traction physics on large surfaces so comparison isn't influenced by the map shape.
const traction={};
for(const type of ["stone","moss","slime","oil","glaze","mud","polish"]){
 const plat={x:0,y:1000,w:960,h:30,solid:true,type:"stone",surface:type};const w={near:()=>[plat],floor:World.floor};
 const p=Physics.newPlayer(400,950);p.vx=4;p.vy=8;let landed=false;
 for(let i=0;i<15&&!landed;i++){const ev=Physics.step(p,{},w,{},i/60);landed=!!ev.landed}
 const landV=p.vx;let start=p.x;for(let i=0;i<20;i++)Physics.step(p,{},w,{},i/60);
 const drift=p.x-start;p.vx=0;start=p.x;for(let i=0;i<20;i++)Physics.step(p,{right:true},w,{},i/60);
 traction[type]={landed,landV:Math.round(landV*100)/100,drift:Math.round(drift*100)/100,walk:Math.round((p.x-start)*100)/100};
}
// A marked wall imparts upward thrust once per jump. A second wall in the same airborne chain may only reflect normally.
const p=Physics.newPlayer(75,930);p.vx=4;p.vy=1;p.airT=3;const wall={id:"test",x:100,y:900,w:24,h:160,solid:true,rebound:{factor:.94,lift:10}};
const w={near:()=>[wall],floor:World.floor};let ev=Physics.step(p,{},w,{},0);const first=ev.rebound==="test"&&p.vy<0;
p.x=75;p.y=930;p.vx=4;p.vy=1;ev=Physics.step(p,{},w,{},.1);const second=!ev.rebound;
console.log(JSON.stringify({counts:{total:World.platforms.length-1,slopes:slopes.length,surfaces:brakes.length,rebounds:bounces.length},slopes,bounces,brakes,traction,bounceOnce:first&&second},null,2));
if(slopes.some(x=>!x.hit||!x.reaches||!x.proper||!x.ignored)||bounces.some(x=>!x.hit||x.direct||!x.exit)||brakes.some(x=>!x.brake)||!first||!second||!(traction.glaze.drift>traction.oil.drift&&traction.oil.drift>traction.moss.drift&&traction.mud.walk<traction.stone.walk))throw Error("terrain tests failed");
`)({});
