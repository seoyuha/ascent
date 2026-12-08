"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const D=new Function("window",code+`
World.load(window.WORLD_DATA);
const D=window.WORLD_DATA,R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
D.version=CFG.MAP_VERSION;let seq=0,seed=383973;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const ri=(a,b)=>Math.floor(a+rand()*(b-a+1));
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
const surface=["moss","slime","polish","oil","glaze","mud","polish","glaze"],tiles=["stone","wet","stone","metal","ice","swamp","cloud","gold"],sizes=[2,3,2,3,4,4,2,3];
function slideOnto(sl,host,res){const q=Physics.newPlayer(res.x,res.y);q.onGround=true;q.ground=sl;q.vx=sl.slope.dir*1.6;
 for(let k=0;k<120;k++){Physics.step(q,{}, {near:World.near.bind(World),floor:World.floor},{},k/60);if(q.ground===host&&q.onGround)return true;if(q.y>host.y+50)return false;}return false;}
const report=[];
for(let r=0;r<8;r++){
 let slopes=0,surfaces=0,bounces=0;
 const hs=R.filter(p=>p.main&&p.region===r&&!p.safe&&!p.goal&&!p.move);
 // Terrain-specific traction on actual primary landings. Spread along the region; retain a brake margin.
 for(const p of hs.filter((_,i)=>i%3===1)){
  if(surfaces>=sizes[r])break;if(p.w<(r===4?82:68)||p.attached||p.surface||p.slope)continue;
  const old=p.surface;p.surface=surface[r];
  if(check(p.y,p.y+p.h)){D.platforms.find(q=>q.id===p.id).surface=p.surface;surfaces++}else p.surface=old;
 }
 // Choose a low ledge and connect the end of the actual diagonal floor to it.
 for(const h of hs){
  if(slopes>=2)break;if(h.w<56||h.surface||h.attached||D.platforms.some(q=>q.join===h.id))continue;
  for(const dir of (slopes%2?[1,-1]:[-1,1])){
   let accepted=false;
   for(const w of [96,76,58]){
    const rise=Math.round(w*(r===4?.62:r===5?.45:.50)),x=dir>0?h.x-w:h.x+h.w,y=h.y-rise;
    const p={id:"slope_"+r+"_"+(++seq),x,y,w,h:rise+13,type:tiles[r],region:r,slope:{dir,rise,speed:[2.5,2.8,3.0,3.2,3.8,2.4,3.1,3.5][r]},join:h.id,solid:true};
    if(!clear(p,h))continue;
    // No overhead squeeze at the top contact path.
    const head={x:x+4,y:y-30,w:w-8,h:rise+30};
    if(World.near(y-80,y+rise+80).some(q=>q!==h&&Physics.overlap(head,bound(q))))continue;
    add(p);let ride=null,source=null;
    const nearby=hs.filter(q=>q!==h&&q.y>=y-120&&q.y<=h.y+175&&Math.abs(q.x+q.w/2-x-w/2)<270);
    for(const q of nearby){const res=find(q,p);if(res&&slideOnto(p,h,res)){ride=res;source=q;break}}
    if(!ride||!check(y,h.y+p.h)){del(p);continue}
    p.solid=false;const bypass=check(y,h.y+p.h);p.solid=true;if(!bypass){del(p);continue}
    const q={...p};delete q.solid;D.platforms.push(q);D.climbLessons.push({type:"slope",region:r,id:p.id,source:source.id,target:h.id,launchX:ride.launchX,direction:ride.dir,charge:ride.charge});
    slopes++;accepted=true;break;
   }if(accepted)break;
  }
 }
 // Create a physical recoil route: derive a destination from a real rebound trajectory.
 // A direct jump without the marked pad's stronger rebound must not reach the reward shelf.
 const bounceHosts=hs.filter(p=>p.w>=60&&!p.surface&&!p.attached&&!p.technical);
 for(const h of bounceHosts){
  if(bounces>=1)break;
  const cx=h.x+h.w/2;
  for(const dir of [1,-1]){
   let success=false;
   for(const distance of [74,94,116]){
    const wx=Math.round(cx+dir*distance-(dir<0?25:0)),wy=h.y-132,hh=95;
    const wall={id:"rebound_"+r+"_"+(++seq),x:wx,y:wy,w:25,h:hh,type:tiles[r],region:r,barrier:"terrain",structure:"rebound",rebound:{factor:.94,lift:10.4},solid:true};
    if(!clear(wall,h))continue;
    add(wall);
    if(!check(wy,wy+hh)){del(wall);continue}
    const startX=Math.max(0,Math.min(960-PW,h.x+(dir>0?h.w*.72:h.w*.28)-PW/2));
    for(const k of [.52,.68,.84,1]){
     const model=Physics.simulate(World,startX,h.y-PH,dir,k,150,{path:true,bumpers:true});
     if(!model.rebounds.includes(wall.id))continue;
     const frames=model.frames.filter(f=>f.rebounds&&f.vy>1.1&&f.vy<8&&h.y-f.y>45&&h.y-f.y<230);
     for(const f of frames.filter((_,i)=>i%3===0)){
      const w=48,px=Math.round(f.x-w/2),py=Math.round(f.y+2),p={id:"rebound_target_"+r+"_"+(++seq),x:px,y:py,w,h:23,type:tiles[r],region:r,branch:true,reboundTarget:true,solid:true};
      if(!clear(p)||Math.abs(px+w/2-cx)<35)continue;
      add(p);
      const route=find(h,p,{rebound:wall.id});if(!route||find(h,p,{disableRebound:true})){del(p);continue}
      const next=hs.filter(z=>z!==h&&z.y<p.y+75&&z.y>p.y-175&&Math.abs(z.x+z.w/2-px-w/2)<265).find(z=>find(p,z));
      if(!next||!check(Math.min(wy,py),Math.max(wy+hh,py+p.h))){del(p);continue}
      const wdata={...wall},pdata={...p};delete wdata.solid;delete pdata.solid;D.platforms.push(wdata,pdata);
      D.items.push({id:"recoil_coin_"+r,type:"coin",region:r,x:px+w/2,y:py-30});
      D.climbLessons.push({type:"rebound",region:r,id:wall.id,source:h.id,target:p.id,exit:next.id,launchX:route.launchX,direction:route.dir,charge:route.charge});bounces++;success=true;break;
     }if(success)break;
    }
    if(!success)del(wall);else break;
   }if(success)break;
  }
 }
 report.push({region:r,slopes,surfaces,bounces});console.log(JSON.stringify(report.at(-1)));
}
D.terrainLessons=report;return D;
`.replace("D.version=CFG.MAP_VERSION;","D.version=CFG.MAP_VERSION;D.climbLessons=[];"))({});
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v0.9 terrain skills */\nwindow.WORLD_DATA = "+JSON.stringify(D)+";\n");
