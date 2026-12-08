"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");const raw=fs.readFileSync(path.join(root,"js/world-data.js"),"utf8"),oldD=new Function("window",raw+"\nreturn window.WORLD_DATA")({}),cp=path.join(root,"..","connected-caves-checkpoint.json");const resume=process.argv.includes("--resume")&&fs.existsSync(cp)?JSON.parse(fs.readFileSync(cp,"utf8")):null;const sources=["config","physics","world"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n")+"\nwindow.WORLD_DATA="+JSON.stringify(resume?resume.data:oldD)+";";
const data=new Function("window","oldRoutes","startR","checkpoint",sources+`
const D=window.WORLD_DATA;D.version=CFG.MAP_VERSION;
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
 for(let attempt=0;attempt<65;attempt++){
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
const CP=[
 {order:["slope","rebound","lift"],dir:1,material:"moss",title:"뿌리 굴곡 다단 통로",slopeW:202,rise:82,gap:274},
 {order:["rebound","slope","lift"],dir:1,material:"slime",title:"배수관 역류 승강굴",slopeW:210,rise:86,gap:278},
 {order:["slope","rebound","lift"],dir:1,material:"polish",title:"돌풍 교차 성벽",slopeW:235,rise:92,gap:280},
 {order:["rebound","slope","lift"],dir:-1,material:"oil",title:"기계 교차 승강로",slopeW:202,rise:76,gap:282},
 {order:["slope","rebound","lift"],dir:-1,material:"glaze",title:"빙벽 역활강 나선",slopeW:224,rise:111,gap:284},
 {order:["slope","rebound","lift"],dir:1,material:"mud",title:"늪지 다단 뿌리굴",slopeW:226,rise:90,gap:280},
 {order:["rebound","slope","lift"],dir:1,material:"polish",title:"공중 교차 첨탑",slopeW:215,rise:83,gap:288},
 {order:["rebound","slope","lift"],dir:-1,material:"glaze",title:"성소 마지막 삼단 회랑",slopeW:222,rise:98,gap:294}
];
const tryLink=(W,a,b,kind,tech,hard=false)=>{
 if(kind==="slope"){const hit=sim(W,a,tech,{hard});return hit&&slide(W,tech,b,hit)>12?hit:null;}
 if(kind==="rebound")return sim(W,a,b,{hard,rebound:tech.id});
 if(kind==="lift"){
  const x=tech.x,y=tech.y,rx=tech.range||0,ry=tech.rangeY||0;let left=null,right=null;
  for(const k of [1,0,-1]){tech.x=x+k*rx;tech.y=y+k*ry;if(!left)left=sim(W,a,tech,{hard});if(!right)right=sim(W,tech,b,{hard});}
  tech.x=x;tech.y=y;return left&&right?left:null;
 }
 return sim(W,a,b,{hard});
};
function addSlope(W,r,P,src,id){
 const d=P.dir,sw=P.slopeW+ri(-10,10),gap=r===2?ri(167,185):r===4?ri(145,164):r===3?ri(161,183):ri(155,181),
   ty=src.y-(r===2?ri(28,43):r===4?ri(32,44):ri(35,50)),rise=P.rise+ri(-8,8),tw=ri(r<2?90:70,r<2?108:92);
 let sx=d>0?src.x+src.w+gap:src.x-gap-sw,tx=d>0?sx+sw:sx-tw;
 if(sx<8||sx+sw>952||tx<8||tx+tw>952)return null;
 const target=plat(r,id+"_land",tx,ty,tw,{main:true,geometric:"landing",surface:P.material});
 const slope=plat(r,id+"_slope",sx,ty-rise,sw,{h:rise+15,slope:{dir:d,rise,speed:[3.0,3,3.2,3.3,4.0,2.7,3.3,3.4][r]},geometric:"requiredSlope",join:target.id});
 if(!clear(W,target)||!clear(W,slope,[src,target]))return null;
 add(W,target);add(W,slope);
 const n=tryLink(W,src,target,"slope",slope),h=tryLink(W,src,target,"slope",slope,true);
 if(!n||!h||sim(W,src,target)){W.del(slope);W.del(target);return null}
 return {kind:"slope",source:src,target,tech:slope,created:[target,slope],launchX:n.x0,direction:n.dir,charge:n.k,span:sw};
}
function addRebound(W,r,P,src,id,dir){
 const cx=src.x+src.w/2,sw=ri(27,38),dist=ri(125,175),wx=Math.round(cx+dir*dist-(dir<0?sw:0));
 const wall=plat(r,id+"_wall",wx,src.y-(P.nextSlope?333:375),sw,{h:P.nextSlope?248:290,barrier:"terrain",structure:"rebound",rebound:{factor:.94,lift:12.8},geometric:"requiredRebound"});
 if(!clear(W,wall))return null;add(W,wall);
 let target=null,hit=null;
 for(const k of [1,.94,.875,.81,.75])for(const f of [.25,.5,.75,.95]){
  const xx=src.x+(src.w-PW)*f,m=Physics.simulate(W,xx,src.y-PH,dir,k,180,{path:true,bumpers:true});if(!m.rebounds.includes(wall.id))continue;
  for(const v of m.frames.filter(v=>v.rebounds&&v.vy>1&&v.vy<7&&src.y-v.y>=P.gap&&src.y-v.y<=P.gap+47)){
   const tw=ri(r<2?82:62,r<2?104:85),px=Math.round(v.x-tw/2),py=Math.round(v.y+1);
   const p=plat(r,id+"_land",px,py,tw,{main:true,geometric:"landing",surface:P.material});
   // When a slope follows, keep enough unobstructed horizontal space on the target's outward side.
   
   if(P.nextSlope&&(px>335&&px+tw<625))continue; if(!clear(W,p))continue;add(W,p);
   const n=tryLink(W,src,p,"rebound",wall),h=tryLink(W,src,p,"rebound",wall,true);
   if(n&&h&&!sim(W,src,p,{disableRebound:true})){target=p;hit=n;break}W.del(p);
  }if(target)break;
 }
 if(!target){W.del(wall);return null}
 return {kind:"rebound",source:src,target,tech:wall,created:[wall,target],launchX:hit.x0,direction:hit.dir,charge:hit.k,span:src.y-target.y};
}
function addLift(W,r,P,src,id,hi,mode){
 const gap=ri(267,293),ty=src.y-gap,rx=mode==="diag"?ri(22,36):0,ry=ri(72,92),w=ri(66,92);
 // The lift is the only intermediate contact in this vertical interval.
 const dir=src.x+src.w/2<480?1:-1;
 for(let i=0;i<30;i++){
  const x=clamp(Math.round(src.x+src.w/2+(i%2?dir:-dir)*ri(70,150)-w/2),30+rx,930-w-rx),
    y=src.y-ri(122,155),tw=ri(68,101),
    tx=clamp(Math.round(x+w/2+(i%3?dir:-dir)*ri(80,145)-tw/2),18,942-tw);
  const p=plat(r,id+"_lift",x,y,w,{h:24,branch:false,structureMove:true,geometric:"requiredLift",move:{axis:mode,range:rx,rangeY:ry,speed:mode==="diag"?.63:.69,phase:r*.5},baseX:x,baseY:y,range:rx,rangeY:ry,dx:0,dy:0});
  const target=plat(r,id+"_land",tx,ty,tw,{main:true,geometric:"landing",surface:P.material});
  const sweep={x:x-rx-4,y:y-ry-25,w:w+rx*2+8,h:24+2*ry+29};
  if(P.nextSlope){const tc=tx+tw/2,lc=x+w/2;if(tc>350&&tc<610)continue;if(tc<480&&lc>tc-35||tc>480&&lc<tc+35)continue;} if(!clear(W,sweep)||!clear(W,target)||Physics.overlap(sweep,target))continue;add(W,p);add(W,target);
  const n=tryLink(W,src,target,"lift",p),h=tryLink(W,src,target,"lift",p,true);
  if(n&&h&&!sim(W,src,target)){return {kind:"lift",source:src,target,tech:p,created:[p,target],launchX:n.x0,direction:n.dir,charge:n.k,span:gap}}
  W.del(p);W.del(target);
 }
 return null;
}
// Conservative physical search with the current technique removed. Starts include every lower contact platform in the chamber;
// previously completed techniques remain present, so a third-stage bypass cannot hide behind the first skill.
function bypass(W,lo,stage,steps){
 const tech=stage.tech,kind=stage.kind,cut=stage.target.y+1,oldSolid=tech.solid,oldRebound=tech.rebound;
 if(kind==="slope"||kind==="lift")tech.solid=false;else delete tech.rebound;
 const starts=[stage.source,...W.platforms.filter(p=>p.solid&&!p.slope&&p.y>=stage.source.y-1&&p.y<=lo.y+120&&p!==tech)];
 const seen=new Set(starts),queue=[...starts];let escaped=null;
 // 15 charge samples x 5 launch positions; current stage source plus all potential lower starts.
 while(queue.length&&!escaped){const p=queue.shift();if(p.y<=cut){escaped=p.id;break}
  if(p.slope){const prior=steps.find(s=>s.tech===p);if(prior&&prior.target.y<=cut){escaped=prior.target.id;break}if(prior&&!seen.has(prior.target)){seen.add(prior.target);queue.push(prior.target)}continue;}
  const ox=p.x,oy=p.y;
  const poses=p.move?[-1,0,1]:[0];
  for(const pose of poses){
   if(p.move){p.x=(p.baseX??ox)+pose*(p.range||0);p.y=(p.baseY??oy)+pose*(p.rangeY||0);}
   const x0=Math.max(0,p.x),x1=Math.min(960-PW,p.x+p.w-PW);
   outer:for(const dir of [-1,0,1])for(let k=0;k<=14;k++)for(const i of [0,1,2,3,4]){
    const q=Physics.simulate(W,x0+(x1-x0)*i/4,p.y-PH,dir,k/14,190,{bumpers:true}).plat;
    if(q&&q!==tech&&q.y<=cut&&!q.slope){escaped=q.id;break outer}
    if(q&&q.solid&&!seen.has(q)&&q!==W.floor&&q.y>=stage.target.y-210&&q.y<=lo.y+180){seen.add(q);queue.push(q)}
   }
   p.x=ox;p.y=oy;if(escaped)break;
  }
 }
 tech.solid=oldSolid;if(oldRebound)tech.rebound=oldRebound;return {escaped,reachable:seen.size};
}



const areas=D.complexRegions.filter(a=>a.steps.length===3);
const styles=[
 {name:"뿌리 굴의 낮은 천장",kind:"root-cave",roof:true,prefer:"left",clearance:[82,100,118],reach:[54,76,104]},
 {name:"하수도 꺾인 배관 회랑",kind:"pipe-bend",roof:true,prefer:"left",clearance:[70,88,108],reach:[48,70,92]},
 {name:"성벽의 파인 벽감",kind:"rampart-niche",roof:false,prefer:"right",clearance:[86,102,122],reach:[40,64,88]},
 {name:"기계 폐허 교차 보 통로",kind:"gear-beam",roof:true,prefer:"right",clearance:[84,105,124],reach:[54,78,102]},
 {name:"빙벽 돌출턱과 얼음 굴",kind:"ice-overhang",roof:true,prefer:"left",clearance:[72,90,110],reach:[50,72,94]},
 {name:"늪지 뿌리 굴곡굴",kind:"marsh-root",roof:false,prefer:"left",clearance:[84,102,122],reach:[48,76,108]},
 {name:"구름 유적의 맞물린 돌기둥",kind:"cloud-buttress",roof:false,prefer:"right",clearance:[82,108,126],reach:[42,66,92]},
 {name:"성소의 낮은 석조 아치",kind:"sanctum-arch",roof:true,prefer:"right",clearance:[68,86,104],reach:[45,68,90]}
];
function box(r,id,x,y,w,h,kind,group){
 return plat(r,id,x,y,w,{h:Math.round(h),barrier:"terrain",structure:kind,geometric:"frame",caveGroup:group,connectedCave:true});
}
function bounds(p){return {x:p.x-(p.range||0),y:p.y-(p.rangeY||0),w:p.w+2*(p.range||0),h:p.h+2*(p.rangeY||0)}}
function canPlace(W,p){
 if(p.w<5||p.h<5||p.x<0||p.x+p.w>960||p.y<45||p.y+p.h>21570)return false;
 return !W.near(p.y-120,p.y+p.h+120).some(q=>q!==W.floor&&Physics.overlap(p,bounds(q)));
}
function touching(a,b){
 const h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y),w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x);
 return (h>0&&(Math.abs(a.x+a.w-b.x)<1.1||Math.abs(b.x+b.w-a.x)<1.1))||(w>0&&(Math.abs(a.y+a.h-b.y)<1.1||Math.abs(b.y+b.h-a.y)<1.1));
}
function adjacency(W,ps,fn){const added=[];for(const p of ps){if(!canPlace(W,p)){added.forEach(q=>W.del(q));return false;}add(W,p);added.push(p);}const ok=fn();if(!ok)added.forEach(q=>W.del(q));return ok;}
function validArea(W,lo,hi,stages,seqs){
 if(!stages.every(st=>tryLink(W,st.source,st.target,st.kind,st.tech)&&tryLink(W,st.source,st.target,st.kind,st.tech,true)))return false;
 if(!seqs.every(seq=>seq.every((q,k)=>!k||!q||!seq[k-1]||sim(W,seq[k-1],q)&&sim(W,seq[k-1],q,{hard:true}))))return false;
 return stages.every(st=>!bypass(W,lo,st,stages).escaped);
}
function connections(W,r,a,host,group){
 const out=[],others=W.platforms.filter(q=>q!==a&&q!==W.floor&&!q.move&&q.solid&&q.id!==host.id&&q.y<host.y+380&&q.y+q.h>host.y-330&&(q.barrier==="terrain"||q.slope||q.main));
 // Direct physical attachment to an existing vertical wall or terrain face. Rectangles touch, never overlap.
 for(const q of others.sort((p,z)=>Math.hypot(p.x+p.w/2-a.x-a.w/2,p.y+p.h/2-a.y-a.h/2)-Math.hypot(z.x+z.w/2-a.x-a.w/2,z.y+z.h/2-a.y-a.h/2)).slice(0,22)){
  const y0=Math.max(a.y,q.y),y1=Math.min(a.y+a.h,q.y+q.h),x0=Math.max(a.x,q.x),x1=Math.min(a.x+a.w,q.x+q.w);
  if(y1-y0>=6&&((a.x+a.w<=q.x)||(q.x+q.w<=a.x))){
   const x=a.x+a.w<=q.x?a.x+a.w:q.x+q.w,w=a.x+a.w<=q.x?q.x-x:a.x-x;
   if(w>=5&&w<=430)for(const h of [Math.min(24,y1-y0),Math.min(14,y1-y0),Math.min(34,y1-y0)]){
    for(const y of [y1-h,y0,Math.round((y0+y1-h)/2)])out.push({pieces:[box(r,group+"_join",x,y,w,h,"caveWall",group)],anchor:q.id,kind:q.barrier==="terrain"?"wall":"terrain",span:w});
   }
  }
  if(x1-x0>=6&&((a.y+a.h<=q.y)||(q.y+q.h<=a.y))){
   const y=a.y+a.h<=q.y?a.y+a.h:q.y+q.h,h=a.y+a.h<=q.y?q.y-y:a.y-y;
   if(h>=5&&h<=260)for(const w of [Math.min(x1-x0,20),Math.min(x1-x0,32)])for(const x of [x0,x1-w])out.push({pieces:[box(r,group+"_join",x,y,w,h,"caveWall",group)],anchor:q.id,kind:q.barrier==="terrain"?"wall":"terrain",span:h});
  }
 }
 // Grounded side-wall connection to the actual map boundary, not a floating pair.
 for(const side of [a.x<480?"left":"right",a.x<480?"right":"left"]){
  const x=side==="left"?0:a.x+a.w,w=side==="left"?a.x:960-x;
  if(w<5||w>540)continue;
  for(const h of [Math.min(18,a.h),Math.min(28,a.h),Math.min(12,a.h)])for(const y of [a.y+a.h-h,a.y,a.y+Math.floor((a.h-h)/2)])
   out.push({pieces:[box(r,group+"_join",x,y,w,h,"caveWall",group)],anchor:side==="left"?"world-left":"world-right",kind:"boundary",span:w});
 }
 // Connection through a stepped base to the neighboring solid wall or floor, when direct overlap is absent.
 for(const q of others.filter(q=>q.barrier==="terrain").slice(0,12)){
  const right=q.x>=a.x+a.w,left=q.x+q.w<=a.x;if(!right&&!left)continue;
  const gx=right?a.x+a.w:q.x+q.w,gw=right?q.x-gx:a.x-gx;if(gw<5||gw>210)continue;
  for(const h of [16,24])for(const sy of [a.y+a.h-h,a.y]){
   const targetY=clamp(sy,q.y,q.y+q.h-h),dy=targetY-sy;
   if(Math.abs(dy)>150||Math.abs(dy)<6)continue;
   const px=right?q.x-20:q.x+q.w,py=Math.min(sy,targetY),ph=Math.abs(dy)+h;
   const p1=box(r,group+"_join",gx,sy,gw,h,"caveWall",group),p2=box(r,group+"_join2",px,py,20,ph,"caveWall",group);
   // The second leg touches the first at a corner/edge: use a vertical leg adjacent, not overlapping.
   if(Physics.overlap(p1,p2))continue;
   if(!touching(p1,p2)||!touching(p2,q))continue;
   out.push({pieces:[p1,p2],anchor:q.id,kind:"wall",span:gw+ph});
  }
 }
 // Short physical bridges are preferred to broad platforms; a side boundary is still a valid rock face.
 return out.sort((x,y)=>((x.kind==="wall"?0:x.kind==="boundary"?30:70)+x.span)-((y.kind==="wall"?0:y.kind==="boundary"?30:70)+y.span));
}
function appendages(r,a,host,style,group){
 const direction=a.x+a.w/2<host.x+host.w/2?1:-1,out=[];
 const roof=(clearance,reach,thick,shift=0)=>{
  const by=host.y-clearance,top=by-thick,stemY=by,stemH=a.y-stemY;
  if(stemH<5||stemH>180)return null;
  const stem=box(r,group+"_stem",a.x,stemY,a.w,stemH,"caveWall",group);
  // The lintel sits on the physical stem and extends inward; underside is a real collision plane.
  const cx=direction>0?a.x:a.x+a.w-reach,cw=reach+Math.abs(shift);
  const cap=box(r,group+"_roof",cx,top,cw,thick,"caveRoof",group);
  if(!touching(stem,cap)||!touching(a,stem))return null;
  if(Math.min(cap.x+cap.w,host.x+host.w)-Math.max(cap.x,host.x)<12)return null;
  return {pieces:[stem,cap],shape:"low-ceiling",clearance,reach:cap.w};
 };
 const bend=(h,reach,stepH,direction2)=>{
  const top=a.y-h,stem=box(r,group+"_stem",a.x,top,a.w,h,"caveWall",group);
  const sx=direction2>0?a.x+a.w:a.x-reach,shelf=box(r,group+"_step",sx,top,reach,stepH,"caveBend",group);
  if(!touching(stem,shelf))return null;
  const nudge=direction2>0?sx+reach-18:sx,lower=box(r,group+"_tooth",nudge,top+stepH,18,Math.min(32,Math.max(12,h-stepH)),"caveBend",group);
  if(!touching(shelf,lower))return null;
  return {pieces:[stem,shelf,lower],shape:"staggered-bend",clearance:host.y-(top+stepH),reach};
 };
 for(const clearance of style.clearance)for(const reach of style.reach)for(const thick of [16,22,28]){const q=roof(clearance,reach,thick);if(q)out.push(q);}
 for(const h of [30,45,60,78,95,115])for(const reach of [22,34,48,66,88])for(const stepH of [14,20])for(const d of [direction,-direction]){const q=bend(h,reach,stepH,d);if(q)out.push(q);}
 
 for(const h of [24,38,56,76])for(const reach of [18,30,44,62])for(const d of [-direction,direction]){
  const stem=box(r,group+"_stem",a.x,a.y+a.h,a.w,h,"caveWall",group),x=d>0?a.x+a.w:a.x-reach;
  const shelf=box(r,group+"_step",x,a.y+a.h+h-18,reach,18,"caveBend",group);
  if(touching(stem,shelf))out.push({pieces:[stem,shelf],shape:"stepped-wall",clearance:null,reach});
 }
 const rank=x=>x.shape===(style.roof?"low-ceiling":"staggered-bend")?0:x.shape==="stepped-wall"?1:2;
 return out.sort((x,y)=>rank(x)-rank(y));
}

function context(a){
 const W=makeWorld(D.platforms,D.bumpers),lo=W.platforms.find(p=>p.id===a.lower),hi=W.platforms.find(p=>p.id===a.upper);
 const stages=a.steps.map(id=>D.geometricRoutes.find(z=>z.id===id)).map(z=>({...z,source:W.platforms.find(p=>p.id===z.source),target:W.platforms.find(p=>p.id===z.target),tech:W.platforms.find(p=>p.id===z.tech)}));
 const entry=a.entry.map(id=>W.platforms.find(p=>p.id===id)),exit=a.exit.map(id=>W.platforms.find(p=>p.id===id)),main=W.platforms.filter(p=>p.main).sort((x,y)=>y.y-x.y);
 const seqs=[[main[main.indexOf(lo)-1],lo,...entry,stages[0].source],[stages.at(-1).target,...exit,hi,main[main.indexOf(hi)+1]]];
 return {W,lo,hi,stages,seqs,validate:()=>validArea(W,lo,hi,stages,seqs)};
}
// The forest's vertical root hangs low over the slope. Join it to the actual cliff wall if physically possible.
{
 const a=areas.find(x=>x.region===0),c=a.connectedPassage,{W,validate}=context(a),stem=W.platforms.find(p=>p.id==="cave_0_join"),wall=W.platforms.find(p=>p.id==="mix_0_frame_0"),slope=W.platforms.find(p=>p.id==="mix_0_0_slope");
 let linked=false;
 outer:for(const y of [20510,20545,20578,20612,20480,20442,20595,20640])for(const h of [24,38,16]){
  const p=box(0,"cave_0_cliff_bridge",wall.x+wall.w,y,stem.x-wall.x-wall.w,h,"caveWall","cave_0");
  if(!touching(p,stem)||!touching(p,wall))continue;
  if(adjacency(W,[p],validate)){D.platforms.push(store(p));c.geometry.push(p.id);c.connection=wall.id;c.connectionType="wall";linked=true;console.log("forest linked cliff",y,h);break outer;}
 }
 c.underSlopeClearance=Math.round(Physics.slopeY(slope,stem.x+stem.w/2)-(stem.y+stem.h));
 if(!linked){c.connection=null;c.connectionType="root-overhang";console.log("forest overhead root clearance",c.underSlopeClearance);}
}
// A world-edge bridge becomes a genuine continuous vertical cliff face with a stepped mass.
for(const r of [2,3,5]){
 const a=areas.find(x=>x.region===r),c=a.connectedPassage,{W,validate}=context(a),side=c.connection==="world-left"?"left":"right";
 const sh=W.platforms.find(p=>p.id===c.oldSides[side==="left"?0:1]),join=W.platforms.find(p=>p.id==="cave_"+r+"_join");let found=false;
 outer:for(const yBase of [sh.y,sh.y+sh.h,join.y,join.y+join.h])for(const dir of [-1,1])for(const h of [116,82,158,210,58])for(const w of [32,46,24,60]){
  const y=dir<0?yBase-h:yBase,x=side==="left"?0:960-w,p=box(r,"cave_"+r+"_edge_pillar",x,y,w,h,"caveWall","cave_"+r);
  if(!touching(p,sh)&&!touching(p,join))continue;
  if(adjacency(W,[p],validate)){D.platforms.push(store(p));c.geometry.push(p.id);c.edgePillar=p.id;found=true;console.log("edge cliff",r,x,y,w,h);break outer;}
 }
 if(!found)console.log("no edge pillar",r);
}
// Add genuine low lintels in further parts of the route, not only at the internal landing.
// Each candidate physically attaches to a pre-existing throat wall; ordinary and required links are checked.
for(const r of [1,3,5,7]){
 const style=styles[r],all=D.complexRegions.filter(a=>a.region===r&&a.throat).sort((a,b)=>b.steps.length-a.steps.length);
 let placed=false;
 for(const a of all){const t=a.throat,{W,validate}=context(a),host=W.platforms.find(p=>p.id===t.host),L=W.platforms.find(p=>p.id===t.left),R=W.platforms.find(p=>p.id===t.right);
  if(!host||!L||!R)continue;const group="canopy_"+r+"_"+a.steps.length;
  const cand=[];
  for(const side of [L,R])for(const sh of appendages(r,side,host,{...style,roof:true,clearance:[68,82,98,114,130],reach:[60,84,108,130]},group).filter(x=>x.shape==="low-ceiling"))if(sh.reach>=36)cand.push({side,sh});
  for(let i=cand.length-1;i>0;i--){const j=ri(0,i);[cand[i],cand[j]]=[cand[j],cand[i]];}
  for(const q of cand.slice(0,26)){const sh=q.sh;
   if(adjacency(W,sh.pieces,validate)){
    const added=sh.pieces.map(store);D.platforms.push(...added);
    a.auxConnectedPassages??=[];a.auxConnectedPassages.push({name:r===1?"낮은 배수관 천장":r===3?"기계 보 아래 통로":r===5?"낮게 처진 뿌리 천장":"석조 아치 천장",host:t.host,geometry:added.map(p=>p.id),shape:"low-ceiling",support:q.side.id,clearance:sh.clearance,reach:sh.reach});
    console.log("additional roof",r,a.steps.length,sh.clearance,sh.reach,t.host);placed=true;break;
   }
  }if(placed)break;
 }
 if(!placed)console.log("no extra roof",r);
}
return D;
`)({},oldD.geometricRoutes,0,()=>{});
fs.writeFileSync(path.join(root,"js/world-data.js"),"window.WORLD_DATA="+JSON.stringify(data)+";\n");
