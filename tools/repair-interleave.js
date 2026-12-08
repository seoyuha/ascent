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

const results=D.internalChainVerification;
const first4=D.complexRegions.find(c=>c.region===4&&c.steps.length===3),st4=first4.steps.map(id=>D.geometricRoutes.find(z=>z.id===id));
for(const i of [0,1])D.platforms.find(p=>p.id===st4[i].target).surface="grip";
first4.internalCrumbles=[];let done=false;
for(const i of [0,1]){
 const a=st4[i],z=st4[i+1],p=D.platforms.find(p=>p.id===a.target);
 for(const delay of (z.kind==="lift"?[4.8,5.8,6.6]:[3.1,3.8,4.6])){
  p.crumble={delay,rebuild:4.8};p.complexTransition="crumble";
  const n=testBoundary(a,z,false),h=n&&testBoundary(a,z,true);
  if(n&&h){first4.internalCrumbles=[{id:p.id,kind:"crumble",y:p.y,delay,after:a.id,before:z.id}];results.push({region:4,course:1,id:p.id,kind:"crumble",after:a.id,before:z.id,normal:n,hard:h,state:collapseState(p.id)});done=true;console.log("ice crumble fixed",p.id,n.elapsed,h.elapsed,delay);break;}
  delete p.crumble;delete p.complexTransition;
 }if(done)break;
}
if(!done)throw Error("ice crumble chain failed");
for(const r of [4,6]){
 const area=D.complexRegions.find(c=>c.region===r&&c.steps.length===3),steps=area.steps.map(id=>D.geometricRoutes.find(z=>z.id===id)),host=area.internalThroats[0].host,i=steps.findIndex(z=>z.target===host);
 if(area.internalCrumbles.some(c=>c.id===host))continue;
 const p=D.platforms.find(p=>p.id===host);p.surface="grip";
 const n=testBoundary(steps[i],steps[i+1],false),h=n&&testBoundary(steps[i],steps[i+1],true);
 const rec=results.find(q=>q.region===r&&q.kind==="throat"&&q.course===1);Object.assign(rec,{normal:n,hard:h});console.log("repaired throat chain",r,!!n,!!h,n?.elapsed,h?.elapsed);
 if(!n||!h)throw Error("internal throat chain repair failed "+r);
}
// Keep at least a 0.8 s reaction margin beyond the verified time for ascent from a moving phase.
for(const rec of results.filter(q=>q.kind==="crumble")){
 const p=D.platforms.find(p=>p.id===rec.id),area=D.complexRegions.find(c=>c.region===rec.region&&c.steps.length===(rec.course===1?3:2));
 const need=Math.ceil((Math.max(rec.normal.elapsed,rec.hard.elapsed)+.85)*10)/10;
 if(need>p.crumble.delay){p.crumble.delay=need;area.internalCrumbles.find(c=>c.id===p.id).delay=need;rec.normal.delay=need;rec.hard.delay=need;rec.state=collapseState(p.id);console.log("fair time margin",rec.id,need);}
}
D.internalChainVerification=results;return D;
`)({},()=>{},false);
fs.writeFileSync(file,"window.WORLD_DATA="+JSON.stringify(data)+";\n");
