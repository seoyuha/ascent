"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");const raw=fs.readFileSync(path.join(root,"js/world-data.js"),"utf8"),oldD=new Function("window",raw+"\nreturn window.WORLD_DATA")({}),cp=path.join(root,"..","mixed-checkpoint.json");const resume=process.argv.includes("--resume")&&fs.existsSync(cp)?JSON.parse(fs.readFileSync(cp,"utf8")):null;const sources=["config","physics","world"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n")+"\nwindow.WORLD_DATA="+JSON.stringify(resume?resume.data:oldD)+";";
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


const original=D.complexRegions.filter(c=>c.steps.length===3).sort((a,b)=>a.region-b.region);
const options=[
 [["slope","rebound","lift"]],
 [["rebound","lift","slope"],["rebound","slope","lift"],["slope","lift","rebound"]],
 [["slope","lift","rebound"]],
 [["lift","slope","rebound"],["lift","rebound","slope"],["slope","lift","rebound"]],
 [["slope","rebound","lift"]],
 [["lift","rebound","slope"],["lift","slope","rebound"],["slope","lift","rebound"]],
 [["rebound","slope","lift"],["rebound","lift","slope"],["slope","lift","rebound"]],
 [["lift","slope","rebound"],["rebound","slope","lift"],["slope","lift","rebound"]]
];
const label={slope:"경사",rebound:"반동",lift:"승강"};
for(let r=startR;r<8;r++){
 const old=original[r];if(r===0||r===4){console.log("preserve",r,old.steps);checkpoint(D,r+1);continue;}
 const P={...CP[r]},lo0=D.platforms.find(p=>p.id===old.lower),hi0=D.platforms.find(p=>p.id===old.upper),bottom=lo0.y,top=hi0.y;
 const removed=D.platforms.filter(p=>p.region===r&&p.id!==lo0.id&&p.id!==hi0.id&&((p.y<bottom-5&&p.y+p.h>top+hi0.h+5)||p.id.startsWith("mix_"+r+"_")));
 const gone=new Set(removed.map(p=>p.id)),base=D.platforms.filter(p=>!gone.has(p.id)),bumps=D.bumpers.filter(p=>!(p.y>top+hi0.h&&p.y<bottom));
 let chosen=null,failures={};
 for(let attempt=0;attempt<240&&!chosen;attempt++){
  const orderIndex=Math.min(options[r].length-1,Math.floor(attempt/26));P.order=options[r][orderIndex];P.title=CP[r].title+" · "+P.order.map(k=>label[k]).join("→");
  if(attempt%10===0&&attempt)console.log("search",r,attempt,P.order.join(","),JSON.stringify(failures));
  const W=makeWorld(base,bumps),lo=W.platforms.find(p=>p.id===lo0.id),hi=W.platforms.find(p=>p.id===hi0.id),id="remix_"+r;
  const w=ri(82,109),sy=bottom-(r===7?ri(185,205):ri(178,216));
  const left=(lo.x+lo.w/2<480)===(attempt%4!==0);
  let x=left?ri(88,155):ri(805-w,872-w);
  if(P.order[0]==="rebound")x=left?ri(220,300):ri(660-w,740-w);
  if(P.order[0]==="lift")x=left?ri(170,250):ri(710-w,790-w);
  const src=plat(r,id+"_start",x,sy,w,{main:true,geometric:"start",surface:P.material});if(!clear(W,src))continue;add(W,src);
  let current=src,steps=[],created=[src],ok=true;
  for(let i=0;i<P.order.length;i++){
   const kind=P.order[i],tag=id+"_"+i;P.dir=current.x+current.w/2<480?1:-1;P.nextSlope=P.order[i+1]==="slope";
   const dir=kind==="rebound"?(P.nextSlope?-P.dir:(attempt%3===0?-P.dir:P.dir)):P.dir;
   const st=kind==="slope"?addSlope(W,r,P,current,tag):kind==="rebound"?addRebound(W,r,P,current,tag,dir):addLift(W,r,P,current,tag,hi,[1,3,6,7].includes(r)?"diag":"y");
   if(!st||st.target.y<top+65){failures[kind]=(failures[kind]||0)+1;ok=false;break;}
   steps.push(st);created.push(...st.created);current=st.target;
  }
  if(!ok)continue;
  const deny=p=>p.y<src.y+25||(steps[0].kind==="slope"&&p.y-steps[0].target.y<240&&Math.abs(p.x+p.w/2-steps[0].target.x-steps[0].target.w/2)<305);
  let entry=chain(W,r,lo,src,id+"_entry",0,deny);if(!entry)entry=chain(W,r,lo,src,id+"_entry",1,deny);
  if(!entry){failures.entry=(failures.entry||0)+1;continue;}created.push(...entry);
  let exit=chain(W,r,current,hi,id+"_exit",0);if(!exit)exit=chain(W,r,current,hi,id+"_exit",1);
  if(!exit){failures.exit=(failures.exit||0)+1;continue;}created.push(...exit);
  // A real narrow throat, with flanking solid walls, placed where the connecting jumps remain viable.
  let throat=false;
  for(const host of [...exit,...entry]){const seq=exit.includes(host)?[current,...exit,hi]:[lo,...entry,src];for(const gap of [104,122,146,166]){
   const cx=host.x+host.w/2,ps=[plat(r,id+"_throatL",cx-gap/2-22,host.y-45,22,{h:83,barrier:"terrain",structure:"throat",geometric:"frame"}),plat(r,id+"_throatR",cx+gap/2,host.y-62,22,{h:83,barrier:"terrain",structure:"throat",geometric:"frame"})];
   if(ps.some(p=>!clear(W,p)))continue;ps.forEach(p=>add(W,p));if(seq.every((p,k)=>!k||sim(W,seq[k-1],p)&&sim(W,seq[k-1],p,{hard:true}))){created.push(...ps);throat=true;break}ps.forEach(p=>W.del(p));}
   if(throat)break;
  }
  if(!throat){failures.throat=(failures.throat||0)+1;continue;}
  const main=W.platforms.filter(p=>p.main).sort((a,b)=>b.y-a.y),loIndex=main.indexOf(lo),hiIndex=main.indexOf(hi);
  for(const seq of [[main[loIndex-1],lo,...entry,src],[current,...exit,hi,main[hiIndex+1]]])for(let j=1;j<seq.length;j++)if(seq[j-1]&&seq[j]&&(!sim(W,seq[j-1],seq[j])||!sim(W,seq[j-1],seq[j],{hard:true}))){ok=false;const key=seq[j-1].id+"->"+seq[j].id;failures[key]=(failures[key]||0)+1;}
  if(!ok){failures.link=(failures.link||0)+1;continue;}
  for(const st of steps){const n=tryLink(W,st.source,st.target,st.kind,st.tech),h=tryLink(W,st.source,st.target,st.kind,st.tech,true);if(!n||!h){ok=false;break}st.launchX=n.x0;st.direction=n.dir;st.charge=n.k;}
  if(!ok){failures.tech=(failures.tech||0)+1;continue;}
  const proofs=steps.map(st=>bypass(W,lo,st,steps));
  if(proofs.some(x=>x.escaped)){const k="bypass-"+steps[proofs.findIndex(x=>x.escaped)].kind;failures[k]=(failures[k]||0)+1;continue;}
  chosen={created:created.map(store),entry:entry.map(p=>p.id),exit:exit.map(p=>p.id),steps:steps.map((st,i)=>({id:id+"_step_"+i,region:r,kind:st.kind,title:P.title,lower:lo.id,upper:hi.id,source:st.source.id,target:st.target.id,tech:st.tech.id,launchX:st.launchX,direction:st.direction,charge:st.charge,span:st.span,top:st.target.y-100,bottom:st.source.y+70,proof:proofs[i]}))};
  console.log("region",r,"attempt",attempt,JSON.stringify(chosen.steps.map(x=>({kind:x.kind,span:x.span,proof:x.proof}))));
 }
 if(!chosen)throw Error("mixed region generation failed "+r);
 D.platforms=base.concat(chosen.created);D.geometricRoutes=D.geometricRoutes.filter(z=>!old.steps.includes(z.id)).concat(chosen.steps);
 D.complexRegions=D.complexRegions.filter(z=>z!==old);D.complexRegions.push({region:r,title:P.title,lower:lo0.id,upper:hi0.id,top,bottom,entry:chosen.entry,exit:chosen.exit,steps:chosen.steps.map(s=>s.id)});
 const stable=chosen.created.filter(p=>p.main&&p.geometric!=="start");
 for(const o of D.items.filter(o=>o.y>top+hi0.h&&o.y<bottom||o.carrierId&&gone.has(o.carrierId))){const lift=chosen.created.find(p=>p.geometric==="requiredLift");if(o.id==="mix_lift_coin_"+r&&lift){Object.assign(o,{x:Math.round(lift.x+lift.w/2),y:lift.y-30,carrierId:lift.id,carrierOffset:Math.round(lift.w/2),carrierOffsetY:-30});continue;}const p=stable[ri(0,stable.length-1)];delete o.roam;delete o.carrierId;delete o.carrierOffset;delete o.carrierOffsetY;o.x=Math.round(p.x+p.w/2);o.y=p.y-29;}
 for(const o of D.scenarios.filter(o=>o.y>top+hi0.h&&o.y<bottom)){const p=stable[ri(0,stable.length-1)];o.y=p.y-40;if("x" in o)o.x=Math.round(p.x+p.w/2);}
 for(const o of D.secrets.filter(o=>o.y<bottom&&o.y+o.h>top+hi0.h)){const p=stable.reduce((a,b)=>Math.abs(b.x+b.w/2-(o.x+o.w/2))<Math.abs(a.x+a.w/2-(o.x+o.w/2))?b:a);o.x=Math.max(0,Math.min(906,p.x+(p.w-o.w)/2));o.y=p.y-o.h;}
 D.bumpers=bumps;D.water=D.water.filter(o=>!(o.y0<bottom&&o.y1>top+hi0.h));D.structures=D.structures.filter(o=>!(o.y<bottom&&o.y+o.h>top+hi0.h));checkpoint(D,r+1);
}
const ids=new Set(D.platforms.map(p=>p.id));D.climbLessons=D.climbLessons.filter(l=>ids.has(l.id)&&ids.has(l.source)&&ids.has(l.target)&&(!l.exit||ids.has(l.exit)));
for(const p of D.platforms)if(p.reboundStart&&(!ids.has(p.reboundStart.wall)||!ids.has(p.reboundStart.target)))delete p.reboundStart;
D.geometricRoutes.sort((a,b)=>b.bottom-a.bottom);D.complexRegions.sort((a,b)=>b.bottom-a.bottom);
return D;
`)({},oldD.geometricRoutes,resume?resume.next:0,(data,next)=>fs.writeFileSync(cp,JSON.stringify({next,data})));
fs.writeFileSync(path.join(root,"js/world-data.js"),"window.WORLD_DATA = "+JSON.stringify(data)+";\n");

