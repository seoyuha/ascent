"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const D=new Function("window",code+`
World.load(window.WORLD_DATA);
const D=window.WORLD_DATA,R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
D.version=CFG.MAP_VERSION;let seed=678233,seq=0;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const ri=(a,b)=>Math.floor(a+rand()*(b-a+1));
const types=["stone","wet","stone","metal","ice","swamp","cloud","gold"];
function add(p){p.solid=true;World.platforms.push(p);const vr=p.rangeY||0;for(let b=Math.floor((p.y-vr-200)/270);b<=Math.floor((p.y+p.h+vr+200)/270);b++){if(!World.buckets.has(b))World.buckets.set(b,[]);World.buckets.get(b).push(p)}}
function del(p){World.platforms.splice(World.platforms.indexOf(p),1);for(const a of World.buckets.values()){const i=a.indexOf(p);if(i>=0)a.splice(i,1)}}
function bound(p){return {x:p.x-(p.range||0),y:p.y-(p.rangeY||0),w:p.w+2*(p.range||0),h:p.h+2*(p.rangeY||0)}}
function reach(a,b,hard=false,need=1){
 const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;let n=0;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3])
 if(Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,dir,k/16,200,{bumpers:true,...(hard?{headwind:.9,heavy:.9}:{})}).plat===b&&++n>=need)return true;
 return false;
}
function check(y0,y1){for(let i=1;i<R.length;i++)if(R[i].y>=y0-260&&R[i-1].y<=y1+260){if(!reach(R[i-1],R[i],false,2)||!reach(R[i-1],R[i],true))return false}return true;}
function clear(b){return !World.near(b.y-120,b.y+b.h+120).some(q=>q!==World.floor&&Physics.overlap(b,bound(q)))&&!D.items.some(o=>Physics.overlap({x:o.x-19,y:o.y-18,w:38,h:36},b))&&!D.secrets.some(q=>Physics.overlap(b,q))&&!D.bumpers.some(q=>Physics.overlap({x:q.x-q.r-6,y:q.y-q.r-6,w:q.r*2+12,h:q.r*2+12},b))&&!D.water.some(q=>Physics.overlap(b,{x:q.x,y:q.y0,w:q.w,h:q.y1-q.y0}));}
const newKinds=["rootburst","pressure","stonefall","piston","icicle","spore","draft","sealwave"];
const report=[];
for(let r=0;r<8;r++){
 let lifts=0,diag=0,crumbles=0,hazards=0,veil=0;
 const hosts=R.map((p,i)=>p.main&&p.region===r&&!p.safe&&!p.goal&&!p.move?i:-1).filter(i=>i>2&&i<R.length-3);
 for(const axis of ["y","diag"]){
  let success=false;
  for(let attempt=0;attempt<340&&!success;attempt++){
   const i=hosts[ri(0,hosts.length-1)],from=R[i],to=R[i+2];if(!from||!to||to.region!==r||to.safe||to.move)continue;
   const ry=axis==="y"?ri(26,50):ri(18,30),rx=axis==="y"?0:ri(18,32),w=ri(56,80),x=Math.round(from.x+from.w/2+(rand()<.5?-1:1)*ri(76,158)-w/2),y=Math.round((from.y+to.y)/2)+ri(-14,14);
   if(x-rx<8||x+w+rx>952)continue;
   const sweep={x:x-rx-6,y:y-ry-32,w:w+rx*2+12,h:24+ry*2+36};
   if(!clear(sweep))continue;
   const move={axis,range:rx,rangeY:ry,speed:axis==="y"?.66:.59,phase:r*.78+(axis==="diag"?1.4:0)};
   const p={id:"dynamic_"+r+"_"+(++seq),x,y,w,h:24,type:types[r],region:r,branch:true,structureMove:true,move,baseX:x,baseY:y,range:rx,rangeY:ry,speed:move.speed,phase:move.phase,solid:true};
   add(p);let ok=true,viaIn=false,viaOut=false;
   for(const phase of [-1,0,1]){p.x=x+phase*rx;p.y=y+phase*ry;if(!check(y-ry,y+ry+24)){ok=false;break}viaIn=viaIn||reach(from,p);viaOut=viaOut||reach(p,to);}
   p.x=x;p.y=y;
   if(!ok||!viaIn||!viaOut){del(p);continue}
   // A parallel route is optional: required jumps remain possible with the platform absent.
   p.solid=false;ok=check(y-ry,y+ry+24);p.solid=true;if(!ok){del(p);continue}
   const q={id:p.id,x,y,w,h:24,type:p.type,region:r,branch:true,structureMove:true,move};
   D.platforms.push(q);D.items.push({id:"lift_coin_"+p.id,type:"coin",region:r,x:Math.round(x+w/2),y:y-30,carrierId:p.id,carrierOffset:Math.round(w/2),carrierOffsetY:-30});
   World.moving.push(p);if(axis==="y")lifts++;else diag++;success=true;
  }
 }
 // Convert one existing timed platform and one stable branch to weight-triggered collapse per region.
 const prior=World.platforms.filter(p=>p.region===r&&p.branch&&p.fragile&&!p.move);
 const stable=World.platforms.filter(p=>p.region===r&&p.branch&&!p.fragile&&!p.move&&!p.crumble);
 for(const p of [prior[0],stable[0]].filter(Boolean)){
  const q=D.platforms.find(q=>q.id===p.id);p.solid=false;const ok=check(p.y,p.y+p.h);p.solid=true;if(!ok)continue;
  delete q.fragile;delete p.fragile;q.crumble={delay:[1.8,1.55,1.6,1.45,1.3,1.6,1.2,1.3][r],rebuild:[4,4.2,4,4.5,4.5,4.2,4.8,4.6][r]};p.crumble=q.crumble;crumbles++;
 }
 // Mist/magic-platform reveal (always solid, only visual—not a disappearing platform).
 if(r===5||r===6||r===7){for(const p of stable.slice(1,3)){const q=D.platforms.find(q=>q.id===p.id);if(q&&!q.move&&!q.crumble){q.reveal={period:4.2,phase:r*.6,near:105};veil++;}}}
 // Original regional hazards placed in empty spaces near the route and away from safe landings.
 const eligible=hosts.filter(i=>i>4&&i<R.length-4);
 for(let attempt=0;attempt<200&&hazards<3;attempt++){
  const i=eligible[ri(0,eligible.length-1)],f=R[i],to=R[i+1];if(!f||!to||to.region!==r||to.safe||to.goal)continue;
  const y=Math.round((f.y+to.y)/2)-28,x=Math.round((f.x+f.w/2+to.x+to.w/2)/2+(rand()<.5?-1:1)*ri(25,95));
  if(x<70||x>890||D.scenarios.some(z=>Math.hypot(z.x-x,z.y-y)<120)||R.some(q=>q.safe&&Math.abs(q.y-y)<110))continue;
  if(World.near(y-80,y+80).some(q=>Physics.overlap({x:x-20,y:y-20,w:40,h:40},bound(q))))continue;
  D.scenarios.push({id:"dynamic_scene_"+r+"_"+hazards,region:r,kind:newKinds[r],x,y,range:[42,48,58,35,55,52,90,58][r],period:[8.5,8.2,9.1,7.9,8.8,9,8.5,9.2][r],phase:Math.round(rand()*65)/10,dir:hazards%2?1:-1});hazards++;
 }
 report.push({region:r,lifts,diag,crumbles,veil,hazards});console.log(JSON.stringify(report.at(-1)));
}
D.dynamicReport=report;return D;
`)({});
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v0.8 original dynamics */\nwindow.WORLD_DATA = "+JSON.stringify(D)+";\n");
