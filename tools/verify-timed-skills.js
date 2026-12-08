"use strict";
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
new Function("window",code+`
World.load(window.WORLD_DATA);
const PW=CFG.PLAYER_W,PH=CFG.PLAYER_H, all=[];
function test(l,t,x,dir,k){
 const a=World.byId.get(l.source),b=World.byId.get(l.target),obj=World.byId.get(l.id);
 World.update(t);const p=Physics.newPlayer(x,a.y-PH);
 p.onGround=false;p.skipG=true;p.airT=-1;p.vy=-(CFG.JV_MIN+k*(CFG.JV_MAX-CFG.JV_MIN));p.vx=dir*(CFG.JH_MIN+k*(CFG.JH_MAX-CFG.JH_MIN));
 let rebound=false,landed=null,end=0;
 for(let f=0;f<200;f++){World.update(t+f/CFG.FPS,p);const e=Physics.step(p,{},World,{},t+f/CFG.FPS);if(e.rebound===l.id)rebound=true;if(e.landed){landed=e.landed.plat;end=f;break}}
 if(l.type==="rebound")return landed===b&&rebound;
 if(landed!==obj)return false;
 for(let f=1;f<120;f++){World.update(t+(end+f)/CFG.FPS,p);Physics.step(p,{},World,{},t+(end+f)/CFG.FPS);if(p.onGround&&p.ground===b)return true;if(p.y>b.y+70)return false;}
 return false;
}
for(const l of World.climbLessons){
 let phase=null,method=null;const a=World.byId.get(l.source),tms=[0,.6,1.2,2.2,3.3,4.1,5.1,6.4,7.7,9.1,10.5,12.1];
 for(const t of tms){if(test(l,t,l.launchX,l.direction,l.charge)){phase=t;method="recorded";break}}
 if(phase===null){
  const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW);
  outer:for(const t of [0,1.2,2.6,4.1,5.8,7.5,9.4,11])for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [l.direction,-l.direction,0])for(const i of [2,0,4,1,3])if(test(l,t,x0+(x1-x0)*i/4,dir,k/16)){phase=t;method="alternative";break outer}
 }
 all.push({id:l.id,type:l.type,region:l.region,phase,method});console.log(JSON.stringify(all.at(-1)));
}
if(all.some(b=>b.phase===null))throw Error("timed route skill blocked");
`)({});
