"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data","scenario","trouble"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
new Function("window",code+`
World.load(window.WORLD_DATA); const R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
function find(a,b,hard=false,need=1){
 const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;let n=0;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3])if(Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,dir,k/16,200,{bumpers:true,...(hard?{headwind:.9,heavy:.9}:{})}).plat===b&&++n>=need)return true;
 return false;
}
function geoLink(a,b,hard=false){
 const z=World.geometricRoutes.find(z=>z.source===a.id&&z.target===b.id);if(!z)return find(a,b,hard,1);
 if(z.kind==="rebound")return find(a,b,hard,1);
 const tech=World.byId.get(z.tech),x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW);
 for(const d of [z.direction,-z.direction,0])for(let k=0;k<=16;k++)for(const i of [2,0,4,1,3]){
  const q=Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,d,k/16,220,{bumpers:true,...(hard?{headwind:.9,heavy:.9}:{})});
  if(q.plat!==tech)continue;
  const p=Physics.newPlayer(q.x,q.y);p.onGround=true;p.ground=tech;p.vx=tech.slope.dir*1.6;
  for(let f=0;f<280;f++){Physics.step(p,{}, {near:World.near.bind(World),floor:World.floor},{},f/60);if(p.ground===b&&p.onGround)return true;if(p.y>b.y+90)break;}
 }
 return false;
}
function allRoute(){const failed=[];for(let i=1;i<R.length;i++)if(!geoLink(R[i-1],R[i],false)||!geoLink(R[i-1],R[i],true))failed.push(i);return failed;}
const failures=allRoute();
const optional=World.platforms.filter(p=>!p.main&&(p.crumble||p.fragile||p.move?.axis==="y"||p.move?.axis==="diag"));for(const p of optional)p.solid=false;
const absent=allRoute();for(const p of optional)p.solid=true;
const motion=World.moving.filter(p=>p.move.axis==="y"||p.move.axis==="diag"),checks=[];
function timed(a,b,t,hard=false){
 const d0=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const d of [d0,0,-d0])for(const i of [2,0,4,1,3]){
  World.update(t);const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW);
  const p=Physics.newPlayer(x0+(x1-x0)*i/4,a.y-PH);p.onGround=false;p.skipG=true;p.airT=-1;p.vy=-(CFG.JV_MIN+k/16*(CFG.JV_MAX-CFG.JV_MIN))*(hard?.9:1);p.vx=d*(CFG.JH_MIN+k/16*(CFG.JH_MAX-CFG.JH_MIN))*(hard?.9:1);
  const w={near:World.near.bind(World),floor:World.floor,bumpers:World.bumpers};
  for(let f=0;f<160;f++){World.update(t+f/CFG.FPS);const ev=Physics.step(p,{},w,{},t+f/CFG.FPS);if(ev.landed){if(ev.landed.plat===b)return true;break}}
 }
 return false;
}
for(const m of motion){
 World.update(0);const startX=m.x,startY=m.y;const p=Physics.newPlayer(m.x+m.w/2-PW/2,m.y-PH);p.onGround=true;p.ground=m;let rider=true,delta=0,minY=m.y,maxY=m.y;
 for(let f=1;f<=720;f++){World.update(f/CFG.FPS,p);Physics.step(p,{}, {near:World.near.bind(World),floor:World.floor}, {},f/CFG.FPS);if(!p.onGround||p.ground!==m||Math.abs(p.y+p.h-m.y)>1.1)rider=false;minY=Math.min(minY,m.y);maxY=Math.max(maxY,m.y);delta=maxY-minY}
 const it=World.items.find(o=>o.carrierId===m.id);const cargo=!it||(Math.abs(it.y-m.y+30)<.01&&Math.abs(it.x-m.x-m.w/2)<=1);
 let enter=false,exit=false,returnOnly=false;
 const nearby=R.filter(q=>q.main&&q.region===m.region&&!q.move&&Math.abs(q.x+q.w/2-m.baseX-m.w/2)<285&&Math.abs(q.y-m.baseY)<195);
 const from=nearby.filter(q=>q.y>m.baseY-40).sort((a,b)=>Math.abs(a.y-m.baseY)-Math.abs(b.y-m.baseY));
 const to=nearby.filter(q=>q.y<m.baseY+40).sort((a,b)=>Math.abs(a.y-m.baseY)-Math.abs(b.y-m.baseY));
 for(const t of [0,1.5,3,4.5,6,7.5]){if(!enter)enter=from.some(q=>timed(q,m,t));if(!exit)exit=to.some(q=>timed(m,q,t));if(enter&&exit)break}
 if(!exit){const back=nearby.filter(q=>q.y>m.baseY&&q.y-m.baseY<160);for(const t of [0,1.5,3,4.5,6,7.5])if(back.some(q=>timed(m,q,t))){exit=true;returnOnly=true;break;}} checks.push({id:m.id,region:m.region,axis:m.move.axis,rider,delta:Math.round(delta),cargo:!!cargo,enter,exit,returnOnly});
}
const mainMotion=[]; for(const m of World.moving.filter(p=>p.main)){const i=R.indexOf(m);let enter=false,exit=false,hardIn=false,hardOut=false;for(const t of [0,2.1,4.2,6.3,8.4]){if(!enter)enter=timed(R[i-1],m,t);if(!exit)exit=timed(m,R[i+1],t);if(!hardIn)hardIn=timed(R[i-1],m,t,true);if(!hardOut)hardOut=timed(m,R[i+1],t,true);if(enter&&exit&&hardIn&&hardOut)break}mainMotion.push({id:m.id,region:m.region,enter,exit,hardIn,hardOut});}
const crumb=[];
for(const f of World.crumble){
 World.update(0);const p=Physics.newPlayer(f.x+f.w/2-PW/2,f.y-PH);p.onGround=true;p.ground=f;World.update(.1,p);const armed=f.crumblePhase==="armed"&&f.solid;World.update(.1+f.crumble.delay-.2,p);const warn=f.crumblePhase==="warn"&&f.solid;World.update(.1+f.crumble.delay+.1,p);const off=!f.solid;Physics.step(p,{}, {near:World.near.bind(World),floor:World.floor},{},0);const dropped=!p.onGround;
 const near=Physics.newPlayer(f.x,f.y);World.update(f.rebuildAt+.2,near);const blocksRebuild=!f.solid;World.update(f.rebuildAt+.3,{x:0,y:0,w:22,h:30});const rebuilt=f.solid&&f.crumblePhase==="ready";
 crumb.push({id:f.id,region:f.region,armed,warn,off,dropped,blocksRebuild,rebuilt});
}
const allScenes=World.scenarios,events=[];
for(const kind of Object.keys(Scenario.info)){
 const z=allScenes.find(z=>z.kind===kind);if(!z)continue;World.scenarios=[z];const t=((z.period-1-z.phase)%z.period+z.period)%z.period;const s=Scenario.state(z,t);
 const p={x:s.x-(PW/2)+(kind==="sealwave"?s.rad:0),y:s.y-PH/2,w:PW,h:PH,onGround:false,vx:0,vy:0,charging:true,airT:4};
 const g={p,t,scenarioGuard:0};const hit=Scenario.step(g);const guarded=Scenario.step(g)===null;Scenario.suppressNear(g);g.scenarioGuard=0;const suppressed=Scenario.step(g)===null;
 events.push({kind,hit:!!hit,guarded,suppressed,active:s.active});
}
World.scenarios=allScenes;
const counts={total:World.platforms.length-1,movers:World.moving.length,vertical:motion.filter(p=>p.move.axis==="y").length,diagonal:motion.filter(p=>p.move.axis==="diag").length,crumbles:World.crumble.length,periodic:World.fragile.length,reveal:World.platforms.filter(p=>p.reveal).length,scenarios:World.scenarios.length,kinds:Object.keys(Scenario.info).length};
console.log(JSON.stringify({counts,routeLinks:R.length-1,failures,absent,checks,mainMotion,crumb,events},null,2));
if(failures.length||absent.length||checks.some(c=>!c.rider||!c.cargo||!c.enter||!c.exit||c.delta<10)||mainMotion.some(c=>!c.enter||!c.exit||!c.hardIn||!c.hardOut)||crumb.some(c=>!c.armed||!c.warn||!c.off||!c.dropped||!c.blocksRebuild||!c.rebuilt)||events.some(c=>!c.active||!c.hit||!c.guarded||!c.suppressed))throw Error("dynamic tests failed");
`)({});



