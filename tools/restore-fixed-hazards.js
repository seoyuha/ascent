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
const report=[];
for(let r=0;r<8;r++){
 const z=D.geometricRoutes[r],outside=y=>y>z.bottom+110||y<z.top-110,hosts=R.filter(p=>p.main&&p.region===r&&!p.move&&!p.safe&&!p.goal&&outside(p.y));
 const want=old.bumpers.filter(o=>((21600-o.y)/2700|0)===r).length;let have=D.bumpers.filter(o=>((21600-o.y)/2700|0)===r).length,added=0;
 const kinds=["root","bubble","gust","gear","crystal","bog","orb","rune"];
 for(let k=0;k<260&&have<want;k++){
  const p=hosts[ri(0,hosts.length-1)],x=clamp(Math.round(p.x+p.w/2+(rand()<.5?-1:1)*ri(55,130)),24,936),y=p.y+ri(35,70),r0=ri(11,15);
  if(!outside(y-60)||!outside(y+60)||D.bumpers.some(o=>Math.hypot(o.x-x,o.y-y)<85)||D.scenarios.some(o=>Math.hypot(o.x-x,o.y-y)<65))continue;
  if(World.near(y-70,y+70).some(q=>Physics.overlap({x:x-r0-9,y:y-r0-9,w:2*r0+18,h:2*r0+18},bound(q))))continue;
  const b={kind:kinds[r],x,y,r:r0};World.bumpers.push(b);if(!check(y-40,y+40)){World.bumpers.pop();continue;}
  // World.bumpers is the original data array.
  have++;added++;
 }
 report.push({region:r,bumpers:added});
}
let waterAdded=0;const z=D.geometricRoutes[1];const outside=y=>y>z.bottom+110||y<z.top-110;
for(let tries=0;tries<400&&D.water.length<old.water.length;tries++){
 const y0=ri(16380,18800),h=ri(180,280),y1=y0+h,x=ri(45,880),w=36;
 if(!outside(y0-60)||!outside(y1+60)||D.water.some(o=>Math.abs(o.y0-y0)<250))continue;
 const box={x:x-8,y:y0,w:w+16,h};if(!clear(box)||World.near(y0-120,y1+120).some(p=>Physics.overlap(box,{x:p.x,y:p.y-25,w:p.w,h:p.h+25})))continue;
 // Simulate the blocked column to ensure the main route remains open even during discharge.
 const temp={id:"temp_water",x,y:y0,w,h,solid:true,type:"stone"};add(temp);const ok=check(y0,y1);del(temp);if(!ok)continue;
 D.water.push({x,w,y0,y1,period:4,phase:Math.round(rand()*40)/10});waterAdded++;
}
console.log("fixed obstacles",JSON.stringify(report),"water",waterAdded);
return D;
`)({},old);
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v1.1 original geometric routes */\nwindow.WORLD_DATA = "+JSON.stringify(D)+";\n");
