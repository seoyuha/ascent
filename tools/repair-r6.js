const fs=require("fs"),path=require("path"),root=path.join(__dirname,".."),file=path.join(root,"js/world-data.js");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const data=new Function("window",code+`
const D=window.WORLD_DATA;World.load(D);const z=D.geometricRoutes.find(x=>x.id==="remix_6_step_0"),a=World.byId.get(z.source),b=World.byId.get(z.target),w=World.byId.get(z.tech),ox=w.x,oy=w.y,oh=w.h,ol=w.rebound.lift,PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
function reset(){for(const p of World.moving){p.x=p.baseX;p.y=p.baseY;p.dx=p.dy=0;}for(const p of [...World.fragile,...World.crumble])p.solid=true;}
function find(hard,disable=false){reset();const x0=a.x,x1=a.x+a.w-PW;for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [1,-1,0])for(const i of [2,0,4,1,3]){
 const x=x0+(x1-x0)*i/4,q=Physics.simulate(World,x,a.y-PH,dir,k/16,220,{bumpers:true,disableRebound:disable,...(hard?{headwind:.9,heavy:.9}:{})});if(q.plat===b&&(disable||q.rebounds.includes(w.id)))return {x,dir,k:k/16};}return null;}
function timed(q,hard){for(const t of [0,.6,1.2,2.3,3.4,4.6,6,7.5,9,11]){World.update(t);const p=Physics.newPlayer(q.x,a.y-PH);p.vy=-(CFG.JV_MIN+q.k*(CFG.JV_MAX-CFG.JV_MIN))*(hard?.9:1);p.vx=q.dir*(CFG.JH_MIN+q.k*(CFG.JH_MAX-CFG.JH_MIN))*(hard?.9:1);p.onGround=false;p.skipG=true;p.airT=-1;let hit=false;
 for(let f=0;f<240;f++){const now=t+f/60;World.update(now,p);const e=Physics.step(p,{},World,{},now);if(e.rebound===w.id)hit=true;if(e.landed){if(e.landed.plat===b&&hit)return {...q,t};break;}}}return null;}
const offsets=[0,...Array.from({length:14},(_,i)=>[(i+1)*4,-(i+1)*4]).flat()];let fixed=false;
outer:for(const lift of [ol,13.2,13.6,14.0,12.4,12.0,14.4])for(const dy of [0,-12,12,-24,24])for(const dx of offsets){
 w.x=ox+dx;w.y=oy+dy;w.h=oh-dy;w.rebound={...w.rebound,lift};
 if(w.x<0||w.x+w.w>960||World.platforms.some(p=>p!==w&&p!==World.floor&&Physics.overlap(w,p)))continue;
 const n=find(false),h=n&&find(true);if(!n||!h||find(false,true))continue;
 const tn=timed(n,false),th=timed(h,true);if(!tn||!th)continue;
 const p=D.platforms.find(p=>p.id===w.id);Object.assign(p,{x:w.x,y:w.y,h:w.h,rebound:w.rebound});Object.assign(z,{launchX:tn.x,direction:tn.dir,charge:tn.k,startTime:tn.t});console.log("fixed rebound",w.x,w.y,w.h,lift,JSON.stringify(tn),JSON.stringify(th));fixed=true;break outer;
}
if(!fixed)throw Error("r6 rebound repair failed");return D;
`)({});
fs.writeFileSync(file,"window.WORLD_DATA="+JSON.stringify(data)+";\n");
