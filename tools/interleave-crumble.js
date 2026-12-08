"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,".."),file=path.join(root,"js/world-data.js"),code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const data=new Function("window","save","resume",code+`
const D=window.WORLD_DATA,PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
function reload(){for(const k of ["platforms","moving","fragile","crumble","main","safes"])World[k].length=0;World.buckets.clear();World.goal=null;World.lastT=null;World.load(D);}
const md=hard=>hard?{headwind:.9,heavy:.9}:{},frame=1/60;
function resetAt(t){World.update(t-20);World.update(t);for(const f of World.crumble){f.solid=true;f.breakAt=null;f.rebuildAt=null;f.crumblePhase="ready";}}
function fly(p,t,b,hard,wall=null,hit=false,initial=null){if(initial?.rebound===wall)hit=true;if(initial?.landed)return initial.landed.plat===b&&(!wall||hit)?{p,t}:null;
 for(let f=1;f<=250;f++){const now=t+f/60;World.update(now,p);const e=Physics.step(p,{},World,md(hard),now);if(e.rebound===wall)hit=true;if(e.landed)return e.landed.plat===b&&(!wall||hit)?{p,t:now}:null;}return null;}
function ballistic(a,b,t,x,d,k,hard,wall=null){World.update(t);const p=Physics.newPlayer(x,a.y-PH);p.vy=-(CFG.JV_MIN+k*(CFG.JV_MAX-CFG.JV_MIN))*(hard?.9:1);p.vx=d*(CFG.JH_MIN+k*(CFG.JH_MAX-CFG.JH_MIN))*(hard?.9:1);p.onGround=false;p.skipG=true;p.airT=-1;
 const ev=Physics.step(p,{},World,md(hard),t);return fly(p,t,b,hard,wall,false,ev);}
function followSlope(j,b,hard){if(!j)return null;for(let f=1;f<300;f++){const now=j.t+f/60;World.update(now,j.p);Physics.step(j.p,{},World,md(hard),now);if(j.p.onGround&&j.p.ground===b)return {p:j.p,t:now};if(j.p.y>b.y+90)return null;}return null;}
function ride(j,z,hard,preferred){
 if(!j)return null;const m=World.byId.get(z.tech),b=World.byId.get(z.target),offset=j.p.x-m.x,landY=m.y,landV=j.p.vx,landT=j.t;
 for(const wait of [...new Set([preferred?.wait,.8,1.2,1.7,2.3,3,4,5,6,7].filter(Number.isFinite))]){
  World.update(landT-.2);World.update(landT);m.dx=m.dy=0;const p=Physics.newPlayer(m.x+offset,m.y-PH);p.onGround=true;p.ground=m;p.vx=landV;
  let safe=true;for(let f=1;f<=Math.round(wait*60);f++){const now=landT+f/60;World.update(now,p);const input=f<=14&&Math.abs(p.vx)>.3?(p.vx>0?{left:true}:{right:true}):{};Physics.step(p,input,{near:World.near.bind(World),floor:World.floor},md(hard),now);if(!p.onGround||p.ground!==m){safe=false;break;}}
  if(!safe||m.y>landY-22)continue;
  const now=landT+Math.round(wait*60)/60,x=p.x,d0=Math.sign(b.x+b.w/2-m.x-m.w/2)||1;
  const options=[[preferred?.exitK,preferred?.exitDir],...[12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15].flatMap(k=>[d0,0,-d0].map(d=>[k/16,d]))].filter(v=>Number.isFinite(v[0])&&Number.isFinite(v[1]));
  for(const [k,d] of options){const q=ballistic(m,b,now,x,d,k,hard);if(q)return {...q,ride:Math.round(landY-(m.baseY+Math.sin((now+m.phase)*m.speed)*m.rangeY)),rideWait:wait};}
 }return null;
}
function finish(j,z,hard){const b=World.byId.get(z.target);if(!j)return null;if(z.kind==="slope")return followSlope(j,b,hard);if(z.kind==="lift")return ride(j,z,hard,hard?z.hard:z.method);return j;}
function priorArrival(z,hard,tOffset=0){
 const a=World.byId.get(z.source),b=World.byId.get(z.target),m=World.byId.get(z.tech),q=hard?z.hard:z.method;
 const t=(q?.t??z.startTime??0)+tOffset,x=q?.x??z.launchX,d=q?.dir??z.direction,k=q?.k??z.charge;resetAt(t);
 const j=ballistic(a,z.kind==="rebound"?b:m,t,x,d,k,hard,z.kind==="rebound"?m.id:null);
 const hit=finish(j,z,hard);if(hit)return {...hit,incoming:{t,x,d,k}};return null;
}
function stepGround(p,t,input,hard,mid){World.update(t,p);const e=Physics.step(p,input,World,md(hard),t);return {e,good:p.onGround&&p.ground===mid&&mid.solid};}
function settle(j,mid,x,wait,hard){
 resetAt(j.t);const p={...j.p,ground:mid,onGround:true,charging:false,chargeT:0};let t=j.t;
 // Apply the actual walking/braking inputs, staying on the incoming landing throughout.
 for(let f=0;f<70;f++){
  t+=frame;const dx=x-p.x,input=Math.abs(dx)>2.7?(dx<0?{left:true}:{right:true}):{};
  if(!stepGround(p,t,input,hard,mid).good)return null;
  if(Math.abs(dx)<4&&Math.abs(p.vx)<3)break;if(f===69)return null;
 }
 for(let f=0;f<Math.round(wait*60);f++){t+=frame;const dx=x-p.x;const input=Math.abs(dx)>3?(dx<0?{left:true}:{right:true}):{};if(!stepGround(p,t,input,hard,mid).good)return null;}
 return {p,t,arm:mid.breakAt,crumble:!!mid.crumble};
}
function chargedLaunch(j,mid,settled,k,d,hard){
 // Restore the exact settled position and re-arm at the original time, not a new timer.
 World.update(settled.t-.2);World.update(settled.t);if(mid.crumble){mid.breakAt=settled.arm;mid.crumblePhase="armed";mid.solid=true;}
 const p={...settled.p};let t=settled.t;const frames=Math.max(1,Math.round((CFG.CHARGE_MIN+k*(CFG.CHARGE_MAX-CFG.CHARGE_MIN))*60));
 for(let f=0;f<frames;f++){t+=frame;if(!stepGround(p,t,{charge:true,left:d<0,right:d>0},hard,mid).good)return null;}
 t+=frame;World.update(t,p);if(!mid.solid||!p.onGround||p.ground!==mid)return null;
 const x=p.x,event=Physics.step(p,{charge:false,left:d<0,right:d>0},World,md(hard),t);if(event.jumped==null)return null;
 return {p,t,event,x,d,k:event.jumped,elapsed:t-j.t,arm:mid.breakAt};
}
function outgoing(j,z,hard){
 const mid=World.byId.get(z.source),b=World.byId.get(z.target),m=World.byId.get(z.tech),q=hard?z.hard:z.method,
 x0=Math.max(mid.x,0),x1=Math.min(mid.x+mid.w-PW,960-PW);
 const clamp=x=>Math.max(x0,Math.min(x1,x)),xs=[...new Set([q?.x??z.launchX,clamp(j.p.x),x0+(x1-x0)*.5,x0+2,x1-2,x0+(x1-x0)*.25,x0+(x1-x0)*.75].map(clamp))];
 const dir=q?.dir??z.direction,k=q?.k??z.charge,waits=z.kind==="lift"?[0,.35,.7,1.1,1.6,2.2,2.8,3.4,4.1,4.9]:[0,.4,1.1,2.0,3.0];
 const opts=[[k,dir],...[12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15].flatMap(v=>[dir,0,-dir].map(d=>[v/16,d]))];
 let attempts=0;
 for(const x of xs)for(const wait of waits){
  if(mid.crumble&&wait+.5>=mid.crumble.delay)continue;
  const set=settle(j,mid,x,wait,hard);if(!set)continue;
  for(let i=0;i<opts.length;i++){const [ck,cd]=opts[i];
   // Static prefilter is only a speed optimization; first recorded launch always gets an actual dynamic test.
   if(i>0&&z.kind!=="lift"){World.update(set.t);if(mid.crumble){mid.solid=true;mid.breakAt=set.arm;}
    const s=Physics.simulate(World,set.p.x,mid.y-PH,cd,ck,210,{bumpers:true,...md(hard)});
    if(s.plat!==(z.kind==="rebound"?b:m)||z.kind==="rebound"&&!s.rebounds.includes(m.id))continue;}
   if(z.kind==="lift"&&i>12&&wait!==0)continue;
   const launch=chargedLaunch(j,mid,set,ck,cd,hard);if(!launch)continue;attempts++;
   const air=fly(launch.p,launch.t,z.kind==="rebound"?b:m,hard,z.kind==="rebound"?m.id:null,false,launch.event);
   const next=finish(air,z,hard);if(next)return {from:j.incoming,arrival:j.t,depart:launch.t,elapsed:Math.round(launch.elapsed*100)/100,delay:mid.crumble?.delay??null,x:launch.x,dir:launch.d,charge:launch.k,land:next.t,ride:next.ride??null,attempts};
   if(attempts>900)return null;
  }
 }
 return null;
}
function testBoundary(a,z,hard){
 reload();
 for(const tOffset of [0,.6,1.2,2.3,3.4,4.6,6,7.5]){
  if(a.kind==="lift"&&tOffset!==0)continue;
  const j=priorArrival(a,hard,tOffset);if(!j)continue;const out=outgoing(j,z,hard);if(out)return out;
 }return null;
}
function collapseState(id){reload();const p=World.byId.get(id);resetAt(0);const actor=Physics.newPlayer(p.x+2,p.y-PH);actor.onGround=true;actor.ground=p;World.update(.017,actor);const armed=p.crumblePhase==="armed"&&p.solid;World.update(.017+p.crumble.delay+.02);const collapsed=!p.solid&&p.crumblePhase==="off";World.update(.017+p.crumble.delay+p.crumble.rebuild+.08);return {armed,collapsed,rebuilt:p.solid&&p.crumblePhase==="ready"};}
const results=resume?(D.internalChainVerification||[]):[];
for(const area of D.complexRegions){
 const first=area.steps.length===3,r=area.region;if(!first&&r%2===1)continue; if(resume&&area.internalCrumbles?.length&&results.some(q=>q.region===r&&q.course===(first?1:2)&&q.kind==="crumble"))continue;
 const steps=area.steps.map(id=>D.geometricRoutes.find(z=>z.id===id)),throat=area.internalThroats?.[0]?.host;
 const pref=first?(steps[0].target===throat?1:0):0,order=first?[pref,1-pref]:[0];area.internalCrumbles=[];
 let added=false;
 for(const i of order){
  const a=steps[i],z=steps[i+1],p=D.platforms.find(s=>s.id===a.target);if(!p||p.crumble||p.move)continue;
  for(const delay of z.kind==="lift"?[4.2,5.4,6.2]:[2.7,3.5,4.4]){
   p.crumble={delay,rebuild:4.6+(r%3)*.2};p.complexTransition="crumble";
   console.log("test internal crumble",r,first?1:2,i,a.kind,z.kind,delay);
   const n=testBoundary(a,z,false),h=n&&testBoundary(a,z,true);
   if(n&&h){const state=collapseState(p.id);if(!state.armed||!state.collapsed||!state.rebuilt)throw Error("collapse state failed");
    area.internalCrumbles.push({id:p.id,kind:"crumble",y:p.y,delay,after:a.id,before:z.id});const rec={region:r,course:first?1:2,id:p.id,kind:"crumble",after:a.id,before:z.id,normal:n,hard:h,state};results.push(rec);console.log("PASS",r,first?1:2,p.id,n.elapsed,h.elapsed,delay);added=true;break;}
   delete p.crumble;delete p.complexTransition;
  }
  if(added)break;
 }
 if(!added)console.log("no internal crumble",r,first?1:2);
 // Verify the physical throat boundary from the prior real landing into the following technology too.
 if(first&&throat){const i=steps.findIndex(z=>z.target===throat);if(i>=0&&!area.internalCrumbles.some(c=>c.id===throat)){
  const n=testBoundary(steps[i],steps[i+1],false),h=n&&testBoundary(steps[i],steps[i+1],true);
  results.push({region:r,course:1,id:throat,kind:"throat",after:steps[i].id,before:steps[i+1].id,normal:n,hard:h});console.log("throat chain",r,!!n,!!h);}}
 D.internalChainVerification=results;save(D);
}
D.internalChainVerification=results;return D;
`)({},d=>fs.writeFileSync(path.join(root,"..","interleave-chain-checkpoint.json"),JSON.stringify(d)),process.argv.includes("--resume"));
fs.writeFileSync(file,"/* English Ascent 1.5 interleaved skills */\nwindow.WORLD_DATA="+JSON.stringify(data)+";\n");
