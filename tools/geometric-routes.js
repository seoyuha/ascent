"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");const sources=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const data=new Function("window",sources+`
const D=window.WORLD_DATA;D.version=CFG.MAP_VERSION;D.geometricRoutes=[];
const PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
const FLOOR={id:"floor",x:-100,y:21600,w:1160,h:200,type:"stone",solid:true};
const plans=[
 {kind:"slope",dir:1,span:425,rise:98,srcW:128,dstW:118,material:"moss",title:"뿌리 가로굴"},
 {kind:"rebound",dir:-1,gap:268,wallW:40,dstW:92,material:"slime",title:"역류 수직 배수관"},
 {kind:"slope",dir:1,span:470,rise:108,srcW:100,dstW:94,material:"polish",title:"바람 골짜기"},
 {kind:"rebound",dir:1,gap:276,wallW:32,dstW:75,material:"oil",title:"기계 반동 승강로"},
 {kind:"slope",dir:-1,span:484,rise:130,srcW:96,dstW:86,material:"glaze",title:"빙벽 활강 협곡"},
 {kind:"slope",dir:1,span:490,rise:112,srcW:92,dstW:84,material:"mud",title:"늪지 지하 사선굴"},
 {kind:"rebound",dir:-1,gap:286,wallW:29,dstW:69,material:"polish",title:"공중 역반동 첨탑"},
 {kind:"rebound",dir:1,gap:294,wallW:26,dstW:62,material:"glaze",title:"성소 최종 반동탑"}
];
let seed=562923;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const ri=(a,b)=>Math.floor(a+rnd()*(b-a+1));const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function runtime(a){const p={...a,solid:a.solid!==false,dx:0,dy:0};if(p.move){p.baseX=p.x;p.baseY=p.y;p.range=p.move.axis==="y"?0:p.move.range||0;p.rangeY=p.move.rangeY||0;}return p;}
function makeWorld(list,bumpers){
 const W={platforms:list.map(runtime),buckets:new Map(),floor:{...FLOOR},bumpers,near(y0,y1){const set=new Set();for(let b=Math.floor(y0/270);b<=Math.floor(y1/270);b++)for(const p of this.buckets.get(b)||[])set.add(p);return [...set]},add(p){this.platforms.push(p);this.bucket(p);return p},bucket(p){for(let b=Math.floor((p.y-(p.rangeY||0)-220)/270);b<=Math.floor((p.y+p.h+(p.rangeY||0)+220)/270);b++){if(!this.buckets.has(b))this.buckets.set(b,[]);this.buckets.get(b).push(p);}},del(p){this.platforms.splice(this.platforms.indexOf(p),1);for(const a of this.buckets.values()){const i=a.indexOf(p);if(i>=0)a.splice(i,1)}}};W.bucket(W.floor);for(const p of W.platforms)W.bucket(p);return W;
}
function sim(W,a,b,opt={},need=1){let n=0;const x0=Math.max(0,a.x),x1=Math.min(960-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3]){
 const x=x0+(x1-x0)*i/4,q=Physics.simulate(W,x,a.y-PH,dir,k/16,200,{bumpers:true,disableRebound:opt.disableRebound,...(opt.hard?{headwind:.9,heavy:.9}:{})});
 if(q.plat===b&&(!opt.rebound||q.rebounds.includes(opt.rebound))&&++n>=need)return {...q,x0:x,dir,k:k/16};
 }return null;}
function slide(W,slope,target,q){const p=Physics.newPlayer(q.x,q.y);p.onGround=true;p.ground=slope;p.vx=slope.slope.dir*1.6;let x=p.x;for(let i=0;i<260;i++){Physics.step(p,{}, {near:W.near.bind(W),floor:W.floor},{},i/60);if(p.onGround&&p.ground===target)return Math.abs(p.x-x);if(p.y>target.y+90)return 0}return 0;}
function clear(W,p,ignore=[]){if(p.x<0||p.x+p.w>960||p.y<50||p.y+p.h>21600)return false;return !W.near(p.y-100,p.y+p.h+100).some(q=>!ignore.includes(q)&&q!==W.floor&&Physics.overlap({x:p.x-2,y:p.y-2,w:p.w+4,h:p.h+4},{x:q.x-(q.range||0),y:q.y-(q.rangeY||0),w:q.w+2*(q.range||0),h:q.h+2*(q.rangeY||0)}))}
function add(W,p){p.solid=true;return W.add(p)}
function plat(r,id,x,y,w,extra={}){return {id,x:Math.round(x),y:Math.round(y),w:Math.round(w),h:28,type:["stone","wet","stone","metal","ice","swamp","cloud","gold"][r],region:r,...extra,solid:true}}
function store(p){const q={...p};delete q.solid;delete q.dx;delete q.dy;delete q.baseX;delete q.baseY;delete q.range;delete q.rangeY;return q}
// Generates real stepping stones connecting any anchors; tests links after all stones are present.
function chain(W,r,a,b,id,extra=0,avoid=()=>false){
 const dy=a.y-b.y;if(dy<20)return null;
 const n=Math.max(0,Math.ceil(dy/85)-1)+extra;
 for(let attempt=0;attempt<180;attempt++){
  const q=[];let okay=true;const ac=a.x+a.w/2,bc=b.x+b.w/2;
  for(let k=1;k<=n;k++){
   const f=k/(n+1),y=Math.round(a.y-dy*f),w=ri(r<2?70:55,r<2?116:96);
   // Alternate across the central line, with jitter; no consecutive vertical stacks.
   let cx=ac+(bc-ac)*f+((k+attempt)%2?1:-1)*ri(32,97);if(attempt>65)cx=ac+(bc-ac)*f+ri(-94,94);
   const x=clamp(Math.round(cx-w/2),12,948-w),p=plat(r,id+"_"+k,x,y,w,{main:true,geometric:"connector"});
   if(avoid(p)||!clear(W,p)){okay=false;break}add(W,p);q.push(p);
  }
  if(okay){const seq=[a,...q,b];for(let k=1;k<seq.length;k++)if(!sim(W,seq[k-1],seq[k])||!sim(W,seq[k-1],seq[k],{hard:true})){okay=false;break}}
  if(okay)return q;
  q.forEach(p=>W.del(p));
 }
 return null;
}
function hasBypass(W,lo,hi,source,target,tech,kind){
 const cutoff=target.y+1,removed=tech.solid;if(kind==="slope")tech.solid=false;
 const low=W.platforms.filter(p=>p.solid&&!p.slope&&p.y>=lo.y&&p.y<lo.y+280),starts=[lo,...low];const seen=new Set(starts),queue=[...starts];
 let bypass=false;
 while(queue.length&&!bypass){const p=queue.shift();if(p.y<=cutoff){bypass=true;break}
  const x0=Math.max(0,p.x),x1=Math.min(960-PW,p.x+p.w-PW);
  for(const dir of [-1,0,1])for(let k=0;k<=20;k++)for(const i of [0,1,2,3,4]){
   const q=Physics.simulate(W,x0+(x1-x0)*i/4,p.y-PH,dir,k/20,190,{bumpers:true,disableRebound:kind==="rebound"}).plat;
   if(q&&q.y<=cutoff&&q!==tech){bypass=true;break}
   if(q&&q.solid&&!seen.has(q)&&q!==W.floor&&q.y>=lo.y-1300&&q.y<lo.y+340){seen.add(q);queue.push(q)}
  }
 }
 tech.solid=removed;return {bypass,reached:seen.size};
}
const original=D.platforms.slice();
for(let r=0;r<8;r++){
 const P=plans[r],safe=D.platforms.filter(p=>p.region===r&&p.safe).sort((a,b)=>b.y-a.y);
 if(safe.length<2)throw Error("missing anchors "+r);
 const lo0=safe[0],hi0=safe[1],bottom=lo0.y,top=hi0.y;
 const removed=D.platforms.filter(p=>p.id!==lo0.id&&p.id!==hi0.id&&p.y<bottom-8&&p.y+p.h>top+hi0.h+5);
 const removedIds=new Set(removed.map(p=>p.id)),base=D.platforms.filter(p=>!removedIds.has(p.id));
 const fixedHazards=D.bumpers.filter(p=>!(p.y>top+hi0.h&&p.y<bottom));
 let result=null;
 for(let attempt=0;attempt<120&&!result;attempt++){
  const W=makeWorld(base,fixedHazards),lo=W.platforms.find(p=>p.id===lo0.id),hi=W.platforms.find(p=>p.id===hi0.id);
  const created=[],dir=P.dir,runId="geo_"+r;
  const addNew=p=>{add(W,p);created.push(p);return p};
  // Physical entry ledge well inside the chamber, far from retained lower surfaces.
  const sy=bottom-ri(195,268);
  let src,target,tech,pathInfo,exits=[];
  if(P.kind==="slope"){
   const leftX=ri(105,165),sx=dir>0?leftX:960-leftX-P.srcW,tx=dir>0?800-P.dstW:160,ty=sy-ri(30,52);
   src=plat(r,runId+"_start",sx,sy,P.srcW,{main:true,geometric:"start",surface:P.material});
   target=plat(r,runId+"_landing",tx,ty,P.dstW,{main:true,geometric:"landing",surface:P.material});
   const x=dir>0?sx+P.srcW+ri(22,46):tx+P.dstW,ex=dir>0?tx:sx-ri(22,46),w=ex-x;
   if(w<300)continue;const rise=P.rise+ri(-7,7),s=plat(r,runId+"_slope",x,ty-rise,w,{h:rise+15,slope:{dir,rise,speed:[2.9,3,3.05,3.3,4.1,2.65,3.3,3.5][r]},geometric:"requiredSlope",join:target.id});
   tech=s;
   if(!clear(W,src)||!clear(W,target)||!clear(W,s,[src,target]))continue;
   addNew(src);addNew(target);addNew(s);
   const hit=sim(W,src,s),hd=sim(W,src,s,{hard:true});
   if(!hit||!hd)continue;const dist=slide(W,s,target,hit),hardDist=slide(W,s,target,hd);
   if(dist<w*.55||hardDist<30)continue;
   pathInfo={launchX:hit.x0,direction:hit.dir,charge:hit.k,slide:Math.round(dist)};
  }else{
   // Source is below a tall uninterrupted shaft. Upper target is beyond normal maximum jump height.
   const sx=dir>0?ri(270,365):ri(480,575),sw=ri(94,124);
   src=plat(r,runId+"_start",sx,sy,sw,{main:true,geometric:"start",surface:P.material});
   if(!clear(W,src))continue;addNew(src);
   const cx=sx+sw/2,dist=ri(125,175),wx=Math.round(cx+dir*dist-(dir<0?P.wallW:0));
   const wall=plat(r,runId+"_rebound",wx,sy-375,P.wallW,{h:290,barrier:"terrain",structure:"rebound",rebound:{factor:.94,lift:12.8},geometric:"requiredRebound"});
   if(!clear(W,wall))continue;addNew(wall);tech=wall;
   // Select the actual descending point after a live wall hit; no intermediate ledges in the tall gap.
   let loc=null,hit=null;
   for(const k of [1,.94,.875,.81,.75])for(const f of [.25,.5,.75,.95]){
    const xx=src.x+(src.w-PW)*f,model=Physics.simulate(W,xx,src.y-PH,dir,k,180,{path:true,bumpers:true});
    if(!model.rebounds.includes(wall.id))continue;
    for(const v of model.frames.filter(v=>v.rebounds&&v.vy>1&&v.vy<7&&sy-v.y>=P.gap&&sy-v.y<=P.gap+45)){
     const w=P.dstW,px=Math.round(v.x-w/2),py=Math.round(v.y+1),p=plat(r,runId+"_landing",px,py,w,{main:true,geometric:"landing",surface:P.material});
     if(!clear(W,p))continue;add(W,p);
     const h=sim(W,src,p,{rebound:wall.id}),hard=sim(W,src,p,{rebound:wall.id,hard:true});
     if(h&&hard&&!sim(W,src,p,{disableRebound:true})){loc=p;hit=h;break}W.del(p);
    }if(loc)break;
   }
   if(!loc)continue;target=loc;created.push(target);pathInfo={launchX:hit.x0,direction:hit.dir,charge:hit.k,rebound:wall.id,gap:sy-target.y};
  }
  const entry=chain(W,r,lo,src,runId+"_entry",0,p=>p.y<src.y+35);if(!entry)continue;created.push(...entry);
  // First high-side connectors stay on the destination side until above normal reach from the source.
  let e=null;
  for(let ex=0;ex<2&&!e;ex++)e=chain(W,r,target,hi,runId+"_exit",ex,p=>{
   if(P.kind==="slope"&&p.y>=src.y-225){const sourceCenter=src.x+src.w/2;return Math.abs(p.x+p.w/2-sourceCenter)<385;}
   if(P.kind==="rebound"&&p.y>=src.y-235)return true;
   return false;
  });
  if(!e)continue;created.push(...e);
  // Add themed tall side buttresses; their tops are high enough not to create new bypass steps.
  const wallStyle=["root-shelves","drain-gallery","rampart-shafts","iron-foundry","crystal-grotto","buried-tunnels","sky-arches","sanctuary-pillars"][r];
  for(const side of [0,1]){
   const w=[70,100,66,116,84,120,55,95][r];
   const frame=plat(r,runId+"_frame_"+side,side?960-w:0,top+95,w,{h:bottom-top-155,barrier:"terrain",structure:"cliff-band",shape:wallStyle,geometric:"frame"});
   if(clear(W,frame)){add(W,frame);created.push(frame);}
  }
  // Recheck all connections under the completed geometry.
  let okay=true;for(const seq of [[lo,...entry,src],[target,...e,hi]])for(let i=1;i<seq.length;i++)if(!sim(W,seq[i-1],seq[i])||!sim(W,seq[i-1],seq[i],{hard:true}))okay=false;
  if(!okay)continue;
  if(P.kind==="slope"){const h=sim(W,src,tech);if(!h||slide(W,tech,target,h)<20)continue;pathInfo={launchX:h.x0,direction:h.dir,charge:h.k,slide:Math.round(slide(W,tech,target,h))};}
  else{const h=sim(W,src,target,{rebound:tech.id});if(!h||!sim(W,src,target,{rebound:tech.id,hard:true}))continue;pathInfo={launchX:h.x0,direction:h.dir,charge:h.k,rebound:tech.id,gap:src.y-target.y};}
  const proof=hasBypass(W,lo,hi,src,target,tech,P.kind);if(proof.bypass)continue;
  result={created:created.map(store),source:src.id,target:target.id,tech:tech.id,entry:entry.map(p=>p.id),exit:e.map(p=>p.id),proof,pathInfo};
  console.log("region",r,JSON.stringify({attempt,kind:P.kind,source:src.y,target:target.y,created:created.length,proof,pathInfo}));
 }
 if(!result)throw Error("could not generate region "+r);
 D.platforms=base.concat(result.created);
 // Remove only objects conflicting with rewritten chamber; relocate collectibles of all types to new landings.
 const itemsInside=D.items.filter(o=>o.y>top+hi0.h&&o.y<bottom);
 D.items=D.items.filter(o=>!itemsInside.includes(o)&&(!o.carrierId||!removedIds.has(o.carrierId)));
 const stable=result.created.filter(p=>p.main&&p.id!==result.source);
 for(let i=0;i<itemsInside.length;i++){
  const p=stable[i%stable.length],it={...itemsInside[i]};delete it.roam;delete it.carrierId;delete it.carrierOffset;delete it.carrierOffsetY;
  it.x=Math.round(p.x+p.w/2+(i>=stable.length?((i%3)-1)*16:0));it.y=p.y-29;D.items.push(it);
 }
 if(!D.items.some(o=>o.id==="georeward_"+r))D.items.push({id:"georeward_"+r,type:"coin",region:r,x:result.created.find(p=>p.id===result.target).x+result.created.find(p=>p.id===result.target).w/2,y:result.created.find(p=>p.id===result.target).y-28});
 D.bumpers=fixedHazards;
 D.water=D.water.filter(o=>!(o.y0<bottom&&o.y1>top+hi0.h));
 D.scenarios=D.scenarios.filter(o=>!(o.y>top+hi0.h&&o.y<bottom));
 D.secrets=D.secrets.filter(o=>!(o.y<bottom&&o.y+o.h>top+hi0.h));
 D.structures=D.structures.filter(o=>!(o.y<bottom&&o.y+o.h>top+hi0.h));
 D.geometricRoutes.push({id:"geo_"+r,region:r,title:P.title,kind:P.kind,lower:lo0.id,upper:hi0.id,source:result.source,target:result.target,tech:result.tech,entry:result.entry,exit:result.exit,proof:result.proof,...result.pathInfo,top,bottom});
}
const valid=new Set(D.platforms.map(p=>p.id));D.climbLessons=D.climbLessons.filter(l=>valid.has(l.id)&&valid.has(l.source)&&valid.has(l.target)&&(!l.exit||valid.has(l.exit)));
for(const p of D.platforms){if(p.reboundStart&&(!valid.has(p.reboundStart.wall)||!valid.has(p.reboundStart.target)))delete p.reboundStart;}
return D;
`)({});
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v1.1 original geometric routes */\nwindow.WORLD_DATA = "+JSON.stringify(data)+";\n");
