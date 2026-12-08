#!/usr/bin/env node
"use strict";
// Add original region-specific silhouettes at world walls while keeping the tested climbing route.
const fs=require("fs"),path=require("path"),vm=require("vm");const root=path.join(__dirname,"..");
const ctx={console,Math,Map,Set,Object,Array,JSON,window:{}};vm.createContext(ctx);
for(const f of ["config","physics","world","world-data"])vm.runInContext(fs.readFileSync(path.join(root,"js",f+".js"),"utf8"),ctx);
const data=vm.runInContext(`
(()=>{
 const D=window.WORLD_DATA;
 const G={plats:D.platforms.map(p=>Object.assign({solid:true},p)),bumpers:D.bumpers,floor:{x:-100,y:CFG.WORLD_H,w:CFG.W+200,h:200,solid:true,id:"floor",type:"stone"}};
 const BUCKET=270,buckets=new Map();
 function add(p){for(let j=Math.floor((p.y-200)/BUCKET);j<=Math.floor((p.y+p.h+200)/BUCKET);j++){if(!buckets.has(j))buckets.set(j,[]);buckets.get(j).push(p);}}
 function remove(p){for(const list of buckets.values()){const i=list.indexOf(p);if(i>=0)list.splice(i,1)}}
 add(G.floor);G.plats.forEach(add);
 G.near=(y0,y1)=>{const a=[];for(let j=Math.floor(y0/BUCKET);j<=Math.floor(y1/BUCKET);j++)for(const p of buckets.get(j)||[])if(!a.includes(p))a.push(p);return a};
 const route=[G.floor,...G.plats.filter(p=>p.main).sort((a,b)=>b.y-a.y)];
 let seed=94503;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}; const ri=(a,b)=>Math.floor(a+rnd()*(b-a+1));
 const shapes=["forest-root","drain-pillars","fortress","machine-girder","ice-wall","swamp-root","sky-ruin","sanctuary"];
 const cap=[6,7,6,7,6,6,5,7], tall=[180,240,265,220,300,210,165,250];
 const PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
 function link(f,to,opt){const x0=Math.max(0,f.x),x1=Math.min(CFG.W-PW,f.x+f.w-PW);
  let n=0;for(const dir of [1,-1,0])for(let k=0;k<=16;k++)for(let i=0;i<=4;i++){
   const res=Physics.simulate(G,x0+(x1-x0)*i/4,f.y-PH,dir,k/16,240,opt);
   if(res.plat===to&&++n>=2)return true;
  }return false;}
 let counts=[];
 for(let r=0;r<8;r++){
  let n=D.platforms.filter(p=>p.barrier==="terrain"&&p.region===r).length,attempts=0;const bottom=CFG.WORLD_H-r*2700,top=bottom-2700;
  while(n<cap[r]&&attempts++<120){
   const width=ri(72,r===6?135:160),height=ri(110,tall[r]);
   const side=(n%2===0)!=(r%2===0)?1:0;
   const yy=ri(top+150,bottom-260-height);
   const x=n%3===2?ri(160,800-width):side?CFG.W-width:0;
   const c={id:"terrain_"+r+"_"+n,x,y:yy,w:width,h:height,type:"stone",region:r,barrier:"terrain",shape:shapes[r],solid:true};
   const pad={x:c.x-12,y:c.y-42,w:c.w+24,h:c.h+56};
   if(G.near(c.y-200,c.y+c.h+200).some(p=>Physics.overlap(pad,{x:p.x-(p.move?p.move.range:0),y:p.y,w:p.w+(p.move?p.move.range*2:0),h:p.h})))continue;
   if(D.items.some(o=>o.x>c.x-15&&o.x<c.x+c.w+15&&o.y>c.y-20&&o.y<c.y+c.h+20)||D.secrets.some(o=>Physics.overlap(pad,o))||D.bumpers.some(o=>o.x>c.x-o.r&&o.x<c.x+c.w+o.r&&o.y>c.y-o.r&&o.y<c.y+c.h+o.r)||D.water.some(o=>Physics.overlap(pad,{x:o.x,y:o.y0,w:o.w,h:o.y1-o.y0})))continue;
   add(c);
   let ok=true;
   for(let k=1;ok&&k<route.length;k++){const f=route[k-1],to=route[k];if(to.y<c.y-330||f.y>c.y+c.h+330)continue;
    ok=link(f,to,{bumpers:true})&&link(f,to,{bumpers:true,headwind:.9,heavy:.9});
   }
   if(!ok){remove(c);continue;}
   G.plats.push(c);const out=Object.assign({},c);delete out.solid;D.platforms.push(out);n++;
  }counts.push(n);
 }
 // Optional wandering star shards, one per region: side quest rather than required route.
 D.items=D.items.filter(i=>i.type!=="glimmer");
 for(let r=0;r<8;r++){
   const hosts=route.filter(p=>p.main&&p.region===r&&!p.safe&&!p.goal&&!p.move&&p.w>=52);
   for(const p of hosts.slice(Math.floor(hosts.length/3))){
     const x=p.x+p.w/2,y=p.y-38,range=Math.min(26,p.w/2-18);
     if(D.items.some(o=>Math.abs(o.x-x)<range+25&&Math.abs(o.y-y)<40))continue;
     if(D.platforms.some(b=>b.id!==p.id&&b.x<x+range+15&&b.x+b.w>x-range-15&&b.y<y+18&&b.y+b.h>y-18))continue;
     D.items.push({id:"glimmer_"+r,type:"glimmer",region:r,x:Math.round(x),y,roam:{range,phase:r*.8}});break;
   }
 }
 console.log("terrain solids per region",counts,"total",counts.reduce((a,b)=>a+b,0));
 return D;
})()`,ctx);
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* Generated route + original terrain solids; tools/genmap.js then tools/addterrain.js */\nwindow.WORLD_DATA = "+JSON.stringify(data)+";\n");


