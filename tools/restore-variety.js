"use strict";const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const oldFile=path.resolve(root,"../../english-ascent-upgrade-v9/ascent/js/world-data.js"),old=new Function("window",fs.readFileSync(oldFile,"utf8")+"\nreturn window.WORLD_DATA")({});
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const D=new Function("window","old",code+`
World.load(window.WORLD_DATA);const D=window.WORLD_DATA,R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
let seed=182936,seq=0;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296},ri=(a,b)=>Math.floor(a+rand()*(b-a+1)),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function add(p){p.solid=true;World.platforms.push(p);const vr=p.rangeY||0;for(let b=Math.floor((p.y-vr-200)/270);b<=Math.floor((p.y+p.h+vr+200)/270);b++){if(!World.buckets.has(b))World.buckets.set(b,[]);World.buckets.get(b).push(p)}}
function del(p){World.platforms.splice(World.platforms.indexOf(p),1);for(const l of World.buckets.values()){const i=l.indexOf(p);if(i>=0)l.splice(i,1)}}
function bound(p){return {x:p.x-(p.range||0),y:p.y-(p.rangeY||0),w:p.w+2*(p.range||0),h:p.h+2*(p.rangeY||0)}}
function find(a,b,hard=false,rebound=null){
 const x0=Math.max(0,a.x),x1=Math.min(960-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3]){
 const q=Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,dir,k/16,200,{bumpers:true,...(hard?{headwind:.9,heavy:.9}:{})});if(q.plat===b&&(!rebound||q.rebounds.includes(rebound)))return q;
 }return null}
function link(a,b,hard){const z=D.geometricRoutes.find(z=>z.source===a.id&&z.target===b.id);if(!z)return !!find(a,b,hard);
 const tech=World.platforms.find(p=>p.id===z.tech);if(z.kind==="rebound")return !!find(a,b,hard,tech.id);
 const res=find(a,tech,hard);if(!res)return false;const p=Physics.newPlayer(res.x,res.y);p.ground=tech;p.onGround=true;p.vx=tech.slope.dir*1.6;
 for(let f=0;f<260;f++){Physics.step(p,{}, {near:World.near.bind(World),floor:World.floor},{},f/60);if(p.ground===b&&p.onGround)return true;if(p.y>b.y+90)break}return false;
}
function check(y0,y1){for(let i=1;i<R.length;i++)if(R[i].y>=y0-300&&R[i-1].y<=y1+300){if(!link(R[i-1],R[i],false)||!link(R[i-1],R[i],true))return false;}return true;}
function clear(b,ignore=null){if(b.x<6||b.x+b.w>954||b.y<100||b.y+b.h>21550)return false;return !World.near(b.y-100,b.y+b.h+100).some(p=>p!==ignore&&p!==World.floor&&Physics.overlap(b,bound(p)))&&!D.items.some(o=>Physics.overlap({x:o.x-18,y:o.y-20,w:36,h:40},b))&&!D.secrets.some(o=>Physics.overlap(o,b))&&!D.bumpers.some(o=>Physics.overlap({x:o.x-o.r-5,y:o.y-o.r-5,w:2*o.r+10,h:2*o.r+10},b))&&!D.water.some(o=>Physics.overlap(b,{x:o.x,y:o.y0,w:o.w,h:o.y1-o.y0}));}
// Repair one pre-chamber approach whose new upper stepping stone changed the overhead clearance.
const fix=World.byId.get("geo_1_entry_1"),oldX=fix.x;
let found=false;
for(let d=0;d<=180&&!found;d+=4)for(const sign of [-1,1]){
 const x=oldX+sign*d;if(x<8||x+fix.w>952)continue;fix.x=x;
 if(!clear({x:fix.x-2,y:fix.y-2,w:fix.w+4,h:fix.h+4},fix))continue;
 if(check(fix.y-90,fix.y+180)){D.platforms.find(p=>p.id===fix.id).x=x;found=true;break}
}
if(!found)throw Error("entrance repair failed");console.log("sewer approach repaired",oldX,fix.x);
const report=[];
for(let r=0;r<8;r++){
 const z=D.geometricRoutes[r],outside=y=>y>z.bottom+115||y<z.top-115;
 const hosts=R.filter(p=>p.main&&p.region===r&&!p.safe&&!p.goal&&!p.move&&outside(p.y));
 const desired=old.platforms.filter(p=>p.region===r);
 let mAdded=0,cAdded=0,fAdded=0,revealAdded=0,sAdded=0,secretAdded=0;
 // Restore moving-platform variety outside the critical chamber, with optional tested connections.
 const axisOf=p=>p.move?.axis||"x";
 for(const axis of ["y","diag","x"]){
  const want=desired.filter(p=>p.move&&axisOf(p)===axis).length;
  let have=D.platforms.filter(p=>p.region===r&&p.move&&axisOf(p)===axis).length;
  for(let tries=0;tries<360&&have<want;tries++){
   const from=hosts[ri(0,hosts.length-1)],i=R.indexOf(from),to=R[i+2];if(!from||!to||to.region!==r||to.move||to.safe||!outside(to.y))continue;
   const rx=axis==="y"?0:axis==="diag"?ri(14,25):ri(24,43),ry=axis==="y"?ri(24,42):axis==="diag"?ri(18,29):0;
   let w=ri(52,84),x=Math.round(from.x+from.w/2+(rand()<.5?-1:1)*ri(75,160)-w/2),y=Math.round((from.y+to.y)/2)+ri(-15,15);
   const sweep={x:x-rx-5,y:y-ry-30,w:w+rx*2+10,h:24+ry*2+36};
   if(!outside(sweep.y)||!outside(sweep.y+sweep.h)||!clear(sweep))continue;
   const move={axis,range:rx,rangeY:ry,speed:axis==="x"?.7:.65,phase:r*.67+have*.31};
   const p={id:"restored_move_"+r+"_"+(++seq),x,y,w,h:24,type:["stone","wet","stone","metal","ice","swamp","cloud","gold"][r],region:r,branch:true,structureMove:true,move,baseX:x,baseY:y,range:rx,rangeY:ry,speed:move.speed,phase:move.phase};
   add(p);let ok=true,enter=false,exit=false;
   for(const k of [-1,0,1]){p.x=x+k*rx;p.y=y+k*ry;if(!check(y-ry,y+ry+24)){ok=false;break}enter=enter||!!find(from,p);exit=exit||!!find(p,to);}
   p.x=x;p.y=y;
   if(!ok||!enter||!exit){del(p);continue}p.solid=false;ok=check(y-ry,y+ry+24);p.solid=true;if(!ok){del(p);continue;}
   D.platforms.push({id:p.id,x,y,w,h:24,type:p.type,region:r,branch:true,structureMove:true,move});World.moving.push(p);have++;mAdded++;
  }
 }
 // Stable optional branch surfaces regain crumble / timed / reveal modes if safe to remove.
 for(const mode of ["crumble","fragile","reveal"]){
  let want=desired.filter(p=>p[mode]).length,have=D.platforms.filter(p=>p.region===r&&p[mode]).length;
  const cand=World.platforms.filter(p=>p.region===r&&!p.main&&!p.barrier&&!p.move&&!p.slope&&!p.crumble&&!p.fragile&&!p.reveal&&outside(p.y)&&(p.branch||p.buffer));
  for(const p of cand){if(have>=want)break;
   p.solid=false;const ok=check(p.y,p.y+p.h);p.solid=true;if(!ok)continue;
   const d=D.platforms.find(q=>q.id===p.id);
   if(mode==="crumble"){d.crumble={delay:1.3+(7-r)*.07,rebuild:4.4};p.crumble=d.crumble;cAdded++;}
   if(mode==="fragile"){d.fragile={phase:r*.6,period:6.2};p.fragile=d.fragile;fAdded++;}
   if(mode==="reveal"){d.reveal={period:4.2,phase:r*.7,near:110};p.reveal=d.reveal;revealAdded++;}
   have++;
  }
 }
 // Restore every lost regional encounter type outside the mandatory crossing's vertical band.
 const desiredScenes=old.scenarios.filter(z=>z.region===r);
 const countKind=(a,k)=>a.filter(o=>o.region===r&&o.kind===k).length;
 for(const kind of [...new Set(desiredScenes.map(z=>z.kind))]){
  const want=desiredScenes.filter(z=>z.kind===kind).length;
  let have=countKind(D.scenarios,kind);
  for(let n=0;n<240&&have<want;n++){
   const host=hosts[ri(0,hosts.length-1)],i=R.indexOf(host),next=R[i+1];if(!host||!next||next.region!==r||!outside(next.y))continue;
   const y=Math.round((host.y+next.y)/2)-20,x=clamp(Math.round((host.x+host.w/2+next.x+next.w/2)/2+(rand()<.5?-1:1)*ri(35,140)),70,890);
   if(!outside(y-110)||!outside(y+110)||D.scenarios.some(o=>Math.hypot(o.x-x,o.y-y)<100)||R.some(q=>q.safe&&Math.abs(q.y-y)<80))continue;
   if(World.near(y-70,y+70).some(q=>Physics.overlap({x:x-19,y:y-19,w:38,h:38},bound(q))))continue;
   const model=desiredScenes.find(o=>o.kind===kind);D.scenarios.push({...model,id:"restored_scene_"+r+"_"+(++seq),x,y,phase:Math.round(rand()*60)/10});have++;sAdded++;
  }
 }
 // Restore hidden discoveries on literal reachable side ledges (never new solid geometry).
 const wantSecrets=old.secrets.filter(o=>o.region===r).length;
 let haveSecrets=D.secrets.filter(o=>o.region===r).length;
 for(const p of World.platforms.filter(p=>p.region===r&&p.main&&outside(p.y)&&!p.move&&(p.x<=35||p.x+p.w>=925))){
  if(haveSecrets>=wantSecrets)break;
  const left=p.x<480,x=left?0:906,y=p.y-78;
  if(D.secrets.some(o=>o.region===r&&Math.abs(o.y-y)<100))continue;
  D.secrets.push({id:"restored_secret_"+r+"_"+(++seq),region:r,x,y,w:54,h:78,side:left?"left":"right"});haveSecrets++;secretAdded++;
 }
 report.push({region:r,mAdded,cAdded,fAdded,revealAdded,sAdded,secretAdded});console.log(JSON.stringify(report.at(-1)));
}
D.restoration=report;return D;
`)({},old);
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v1.1 original geometric routes */\nwindow.WORLD_DATA = "+JSON.stringify(D)+";\n");
