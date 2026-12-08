"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
new Function("window",code+`
World.load(window.WORLD_DATA); const D=window.WORLD_DATA, R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
function find(a,b,hard=false,need=1){
 const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;let n=0;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3])if(Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,dir,k/16,200,{bumpers:true,...(hard?{headwind:.9,heavy:.9}:{})}).plat===b&&++n>=need)return true;
 return false;
}
const failed=[];for(let i=1;i<R.length;i++)if(!find(R[i-1],R[i],false,2)||!find(R[i-1],R[i],true))failed.push(i);
const moving=World.moving.filter(p=>p.structureMove),motion=[];
function timed(a,b,t,hard){
 // All moving platforms physically update for every simulated frame. Launch from actual source position.
 const base=World.moving.map(p=>p.x); const targetDir=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;
 for(const d of [targetDir,0,-targetDir])for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const i of [2,0,4,1,3]){
  World.update(t);let x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW);
  const p=Physics.newPlayer(x0+(x1-x0)*i/4,a.y-PH);
  p.onGround=false;p.skipG=true;p.airT=-1;p.vy=-(CFG.JV_MIN+k/16*(CFG.JV_MAX-CFG.JV_MIN))*(hard?.9:1);p.vx=d*(CFG.JH_MIN+k/16*(CFG.JH_MAX-CFG.JH_MIN))*(hard?.9:1);
  const w={near:World.near.bind(World),floor:World.floor,bumpers:World.bumpers};
  let hit=null;
  for(let f=0;f<160;f++){World.update(t+f/CFG.FPS);const ev=Physics.step(p,{},w,{},t+f/CFG.FPS);if(ev.landed){hit=ev.landed.plat;break}}
  if(hit===b){World.moving.forEach((p,j)=>p.x=base[j]);return true;}
 }
 World.moving.forEach((p,j)=>p.x=base[j]);return false;
}
for(const m of moving.filter(p=>p.main)){
 const i=R.indexOf(m),a=R[i-1],b=R[i+1];let from=0,to=0,hardFrom=0,hardTo=0;
 for(const t of [0,1.3,2.6,3.9,5.2,6.5]){
  if(timed(a,m,t,false))from++;if(timed(m,b,t,false))to++;
  if(timed(a,m,t,true))hardFrom++;if(timed(m,b,t,true))hardTo++;
 }
 motion.push({id:m.id,region:m.region,from,to,hardFrom,hardTo});
}
World.moving.forEach(p=>p.x=p.baseX);
const cave=World.platforms.filter(p=>p.structure==="cave-floor").map(p=>{
 const below=R.filter(q=>q.region===p.region&&q.y>p.y&&q.y-p.y<170&&Math.abs(q.x+q.w/2-p.x-p.w/2)<280);
 const above=R.filter(q=>q.region===p.region&&q.y<p.y&&p.y-q.y<170&&Math.abs(q.x+q.w/2-p.x-p.w/2)<280);
 return {id:p.id,region:p.region,enter:below.some(q=>find(q,p)),exit:above.some(q=>find(p,q))};
});
const counts={total:World.platforms.length-1,route:R.length-1,structure:World.platforms.filter(p=>p.structure).length,attached:World.platforms.filter(p=>p.attached).length,movers:World.moving.length,newMoves:moving.length,mainMoves:moving.filter(p=>p.main).length,cave:CaveCount(),routeCaves:D.structures.filter(z=>z.kind==="alcove"||z.kind==="route-cave").length,passages:D.structures.filter(z=>z.kind==="passage"||z.kind==="shaft"||z.kind==="throat").length,throats:D.structures.filter(z=>z.kind==="throat").length};
function CaveCount(){return D.structures.filter(z=>z.kind==="cave").length}
console.log(JSON.stringify({counts,failed,motion,cave},null,2));if(failed.length||motion.some(m=>!m.from||!m.to||!m.hardFrom||!m.hardTo))throw Error("route or moving-platform link failed");
` )({});

