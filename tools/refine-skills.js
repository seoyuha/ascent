"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const D=new Function("window",code+`
World.load(window.WORLD_DATA);
const D=window.WORLD_DATA,R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
D.version=CFG.MAP_VERSION;let seq=5000,seed=383973;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const ri=(a,b)=>Math.floor(a+rand()*(b-a+1));
function add(p){p.solid=true;World.platforms.push(p);const vr=p.rangeY||0;for(let b=Math.floor((p.y-vr-200)/270);b<=Math.floor((p.y+p.h+vr+200)/270);b++){if(!World.buckets.has(b))World.buckets.set(b,[]);World.buckets.get(b).push(p)}}
function del(p){World.platforms.splice(World.platforms.indexOf(p),1);for(const a of World.buckets.values()){const i=a.indexOf(p);if(i>=0)a.splice(i,1)}}
function bound(p){return {x:p.x-(p.range||0),y:p.y-(p.rangeY||0),w:p.w+2*(p.range||0),h:p.h+2*(p.rangeY||0)}}
function find(a,b,opt={},need=1){
 const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;let n=0;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3]){
  const res=Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,dir,k/16,200,{bumpers:true,...(opt.hard?{headwind:.9,heavy:.9}:{}),disableRebound:opt.disableRebound});
  if(res.plat===b&&(!opt.rebound||res.rebounds.includes(opt.rebound))&&++n>=need)return {...res,launchX:x0+(x1-x0)*i/4,dir,charge:k/16};
 }return null;
}
function check(y0,y1){for(let i=1;i<R.length;i++)if(R[i].y>=y0-300&&R[i-1].y<=y1+300){if(!find(R[i-1],R[i],{},2)||!find(R[i-1],R[i],{hard:true}))return false}return true;}
function clear(b,ignore=null){
 if(b.x<5||b.x+b.w>955||b.y<50||b.y+b.h>21600)return false;
 return !World.near(b.y-120,b.y+b.h+120).some(q=>q!==ignore&&q!==World.floor&&Physics.overlap({x:b.x-3,y:b.y-3,w:b.w+6,h:b.h+6},bound(q)))&&!D.items.some(o=>Physics.overlap({x:o.x-20,y:o.y-20,w:40,h:40},b))&&!D.secrets.some(q=>Physics.overlap(b,q))&&!D.bumpers.some(q=>Physics.overlap({x:q.x-q.r-6,y:q.y-q.r-6,w:q.r*2+12,h:q.r*2+12},b))&&!D.water.some(q=>Physics.overlap(b,{x:q.x,y:q.y0,w:q.w,h:q.y1-q.y0}));
}
const surfaces=["moss","slime","polish","oil","glaze","mud","polish","glaze"];
function brakeOK(from,to){
 const x0=Math.max(0,from.x),x1=Math.min(CFG.W-PW,from.x+from.w-PW),d=Math.sign(to.x+to.w/2-from.x-from.w/2)||1;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3]){
  const res=Physics.simulate(World,x0+(x1-x0)*i/4,from.y-PH,dir,k/16,200,{bumpers:true});
  if(res.plat!==to)continue;
  const q=Physics.newPlayer(res.x,res.y);q.onGround=true;q.ground=to;q.vx=res.vx||0;let stable=true;
  for(let f=0;f<25;f++){const v=q.vx,input=f<12&&Math.abs(v)>.30?(v>0?{left:true}:{right:true}):{};Physics.step(q,input,{near:World.near.bind(World),floor:World.floor},{},f/60);if(!q.onGround||q.ground!==to){stable=false;break}}
  if(stable&&Math.abs(q.vx)<1.1)return true;
 }return false;
}
for(let r=0;r<8;r++){
 const hs=R.filter(p=>p.main&&p.region===r&&!p.safe&&!p.goal&&!p.move);
 let count=0;
 for(const p of hs.filter(p=>p.surface)){
  const i=R.indexOf(p);
  if(brakeOK(R[i-1],p))count++;
  else{delete p.surface;delete D.platforms.find(q=>q.id===p.id).surface;}
 }
 const goal=[2,3,2,3,4,4,2,3][r];
 for(const p of hs.filter((_,i)=>i%2===0)){
  if(count>=goal)break;if(p.surface||p.w<52||p.slope||p.rebound||p.attached||p.alcove||D.platforms.some(q=>q.join===p.id))continue;
  // preserve the tested bounce-source launch arrangement
  if(D.climbLessons.some(z=>z.type==="rebound"&&z.source===p.id))continue;
  p.surface=surfaces[r];const i=R.indexOf(p);
  if(brakeOK(R[i-1],p)&&check(p.y,p.y+p.h)){D.platforms.find(q=>q.id===p.id).surface=p.surface;count++}else delete p.surface;
 }
 D.terrainLessons[r].surfaces=count;
 console.log("surface",r,count);
}
// Fill the two regions whose new freestanding rebound wall could not fit: use native wall masses.
for(const r of [1,3]){
 if(D.climbLessons.some(z=>z.region===r&&z.type==="rebound"))continue;
 const hs=R.filter(p=>p.main&&p.region===r&&!p.safe&&!p.goal&&!p.move&&!p.surface);
 let done=false;
 const walls=World.platforms.filter(p=>p.region===r&&p.barrier&&!p.rebound&&p.h>=42&&p.w<=190);
 for(const h of hs){
  if(done)break;const cx=h.x+h.w/2;
  for(const wall of walls.filter(w=>w.y<h.y-15&&w.y+w.h>h.y-200&&Math.abs(w.x+w.w/2-cx)<190&&Math.abs(w.x+w.w/2-cx)>35)){
   if(done)break;
   const dir=Math.sign(wall.x+wall.w/2-cx)||1;
   wall.rebound={factor:.97,lift:11.5};
   if(!check(wall.y,wall.y+wall.h)){delete wall.rebound;continue}
   // Try existing optional platforms before adding a new reward shelf.
   const targets=World.platforms.filter(p=>p.region===r&&p!==h&&p.branch&&!p.move&&!p.fragile&&!p.crumble&&p.y<h.y-35&&p.y>h.y-245);
   for(const target of targets){
    const hit=find(h,target,{rebound:wall.id});if(!hit||find(h,target,{disableRebound:true}))continue;
    const next=hs.filter(z=>z!==h&&z.y<target.y+50&&z.y>target.y-165&&Math.abs(z.x+z.w/2-target.x-target.w/2)<260).find(z=>find(target,z));
    if(!next)continue;
    D.platforms.find(q=>q.id===wall.id).rebound=wall.rebound;D.platforms.find(q=>q.id===target.id).reboundTarget=true;
    D.climbLessons.push({type:"rebound",region:r,id:wall.id,source:h.id,target:target.id,exit:next.id,launchX:hit.launchX,direction:hit.dir,charge:hit.charge});done=true;break;
   }
   if(!done)for(const k of [.5,.65,.8,1]){
    for(const i of [1,2,3]){
     const sx=h.x+(h.w-PW)*i/4,model=Physics.simulate(World,sx,h.y-PH,dir,k,160,{path:true,bumpers:true});
     if(!model.rebounds.includes(wall.id))continue;
     for(const f of model.frames.filter(x=>x.rebounds&&x.vy>1&&x.vy<9&&h.y-x.y>35&&h.y-x.y<260).filter((_,j)=>j%3===0)){
      const w=46,px=Math.round(f.x-w/2),py=Math.round(f.y+2),target={id:"rebound_target_"+r+"_"+(++seq),x:px,y:py,w,h:23,type:r===1?"wet":"metal",region:r,branch:true,reboundTarget:true,solid:true};
      if(!clear(target))continue;
      add(target);const hit=find(h,target,{rebound:wall.id});
      if(!hit||find(h,target,{disableRebound:true})){del(target);continue}
      const next=hs.filter(z=>z!==h&&z.y<target.y+75&&z.y>target.y-175&&Math.abs(z.x+z.w/2-px-w/2)<270).find(z=>find(target,z));
      if(!next||!check(Math.min(wall.y,py),Math.max(wall.y+wall.h,py+23))){del(target);continue}
      const q={...target};delete q.solid;D.platforms.push(q);D.platforms.find(q=>q.id===wall.id).rebound=wall.rebound;
      D.items.push({id:"recoil_coin_"+r,type:"coin",region:r,x:px+w/2,y:py-30});
      D.climbLessons.push({type:"rebound",region:r,id:wall.id,source:h.id,target:target.id,exit:next.id,launchX:hit.launchX,direction:hit.dir,charge:hit.charge});done=true;break;
     }if(done)break;
    }if(done)break;
   }
   if(!done)delete wall.rebound;
  }
 }
 if(done)D.terrainLessons[r].bounces=1;
 console.log("existing wall rebound",r,done);
}
for(const l of D.climbLessons.filter(z=>z.type==="rebound")){
 const q=D.platforms.find(p=>p.id===l.source);q.reboundStart={direction:l.direction,wall:l.id,target:l.target};
}
return D;
`)({});
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v0.9 terrain skills */\nwindow.WORLD_DATA = "+JSON.stringify(D)+";\n");
