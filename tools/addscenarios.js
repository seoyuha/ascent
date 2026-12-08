"use strict";
// Build optional side routes and timed encounters on the existing original 8-region map.
const fs=require("fs"),path=require("path"),vm=require("vm");const root=path.join(__dirname,"..");
const ctx={console,Math,Map,Set,Object,Array,JSON,window:{}};vm.createContext(ctx);
for(const f of ["config","physics","world","world-data"])vm.runInContext(fs.readFileSync(path.join(root,"js",f+".js"),"utf8"),ctx);
const d=vm.runInContext(`
(()=>{
 const D=window.WORLD_DATA;D.version=CFG.MAP_VERSION;D.scenarios=[];
 const W={floor:{x:-100,y:CFG.WORLD_H,w:CFG.W+200,h:200,id:"floor",type:"stone",solid:true},plats:D.platforms.map(p=>({...p,solid:true})),bumpers:D.bumpers};
 const route=[W.floor,...W.plats.filter(p=>p.main).sort((a,b)=>b.y-a.y)];
 const buckets=new Map(), B=270;
 function add(p){for(let k=Math.floor((p.y-200)/B);k<=Math.floor((p.y+p.h+200)/B);k++){if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(p);}}
 function del(p){for(const l of buckets.values()){const i=l.indexOf(p);if(i>=0)l.splice(i,1);}}
 add(W.floor);W.plats.forEach(add);W.near=(y0,y1)=>{const a=[];for(let k=Math.floor(y0/B);k<=Math.floor(y1/B);k++)for(const p of buckets.get(k)||[])if(!a.includes(p))a.push(p);return a};
 let seed=146872;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const ri=(a,b)=>Math.floor(a+rand()*(b-a+1));
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
 function reach(f,to,hard=false){const x0=Math.max(0,f.x),x1=Math.min(CFG.W-PW,f.x+f.w-PW);for(const dir of [1,-1,0])for(let k=0;k<=16;k++)for(let i=0;i<=5;i++){const r=Physics.simulate(W,x0+(x1-x0)*i/5,f.y-PH,dir,k/16,240,{bumpers:true,...(hard?{headwind:.9,heavy:.9}:{})});if(r.plat===to)return true;}return false;}
 const kinds=["pendulum","drip","gust","shutter","frost","bog","orbit","beam"],types=["stone","wet","stone","metal","snow","swamp","cloud","stone"];
 let branches=[];
 for(let r=0;r<8;r++){
  const indices=route.map((p,i)=>p.region===r&&p.main&&!p.safe&&!p.goal&&!p.move?i:-1).filter(i=>i>3&&i<route.length-3);
  let placed=D.platforms.filter(p=>p.branch&&p.region===r).length;
  for(let tries=0;tries<175&&placed<4;tries++){
    const i=indices[ri(1,indices.length-2)];const f=route[i],to=route[i+2];if(!f||!to||to.region!==r||to.safe||to.move)continue;
    const center=f.x+f.w/2,dir=rand()<.5?-1:1,w=ri(44,82),x=clamp(Math.round(center+dir*ri(85,200)-w/2),12,CFG.W-w-12);
    const y=f.y-ri(45,96),c={id:"branch_"+r+"_"+placed,x,y,w,h:24,type:types[r],region:r,branch:true,solid:true};
    if(placed%2===1)c.fragile={phase:ri(0,50)/10,period:6.2};
    const pad={x:x-10,y:y-35,w:w+20,h:65};
    if(W.near(y-100,y+100).some(p=>Physics.overlap(pad,{x:p.x-(p.move?p.move.range:0),y:p.y,w:p.w+(p.move?p.move.range*2:0),h:p.h})))continue;
    if(D.bumpers.some(b=>Math.hypot(b.x-(x+w/2),b.y-y)<75)||D.items.some(o=>Math.abs(o.x-(x+w/2))<w/2+25&&Math.abs(o.y-y)<50))continue;
    add(c);
    let ok=reach(f,c)&&reach(c,to);
    for(let k=1;ok&&k<route.length;k++)if(Math.abs(route[k].y-y)<350)ok=reach(route[k-1],route[k])&&reach(route[k-1],route[k],true);
    if(!ok){del(c);continue;}
    W.plats.push(c);const out={...c};delete out.solid;D.platforms.push(out);D.items.push({id:"branch_coin_"+r+"_"+placed,type:"coin",region:r,x:Math.round(x+w/2),y:y-30});placed++;
  }
  branches.push(placed);
  // Distinct four set-pieces per region, positioned near route gaps, not the safe landing itself.
  const picks=[.10,.25,.40,.56,.72,.88].map(f=>indices[Math.floor(indices.length*f)]).filter(Boolean);
  for(let j=0;j<picks.length;j++){
    const i=picks[j],f=route[i],to=route[i+1]; if(!to||to.region!==r||to.safe)continue;
    let x=Math.round((f.x+f.w/2+to.x+to.w/2)/2),y=Math.round((f.y+to.y)/2)-18;
    for(const ofs of [0,-45,45,-85,85]){
      const xx=clamp(x+ofs,75,CFG.W-75);
      if(W.near(y-60,y+60).some(p=>Physics.overlap({x:xx-18,y:y-18,w:36,h:36},p)))continue;
      x=xx;break;
    }
    const z={id:"scene_"+r+"_"+j,region:r,kind:kinds[r],x:clamp(x,70,CFG.W-70),y,range:[62,42,100,80,45,45,70,38][r],period:[7,7.7,8.2,7.5,7,7.5,8.5,8][r],phase:Math.round(rand()*55)/10,dir:j%2?-1:1};
    if(D.scenarios.some(o=>Math.hypot(z.x-o.x,z.y-o.y)<140))continue;D.scenarios.push(z);
  }
 }
 console.log("optional branches",branches,"scenario regions",D.scenarios.length);
 return D;
})()`,ctx);
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent original v0.3 map: generated route, terrain, optional paths and scenario encounters */\nwindow.WORLD_DATA = "+JSON.stringify(d)+";\n");


