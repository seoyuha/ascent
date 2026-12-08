"use strict";const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const D=new Function("window",code+`
World.load(window.WORLD_DATA);const D=window.WORLD_DATA,R=[World.floor,...World.main],PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
function add(p){p.solid=true;World.platforms.push(p);for(let b=Math.floor((p.y-200)/270);b<=Math.floor((p.y+p.h+200)/270);b++){if(!World.buckets.has(b))World.buckets.set(b,[]);World.buckets.get(b).push(p)}}
function del(p){World.platforms.splice(World.platforms.indexOf(p),1);for(const a of World.buckets.values()){const i=a.indexOf(p);if(i>=0)a.splice(i,1)}}
function find(a,b,hard=false,rebound=null){
 const x0=Math.max(0,a.x),x1=Math.min(960-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3]){
 const q=Physics.simulate(World,x0+(x1-x0)*i/4,a.y-PH,dir,k/16,200,{bumpers:true,...(hard?{headwind:.9,heavy:.9}:{})});if(q.plat===b&&(!rebound||q.rebounds.includes(rebound)))return q;
 }return null;}
function link(a,b,hard){const z=D.geometricRoutes.find(z=>z.source===a.id&&z.target===b.id);if(!z)return !!find(a,b,hard);
 const tech=World.platforms.find(p=>p.id===z.tech);if(z.kind==="rebound")return !!find(a,b,hard,tech.id);
 const res=find(a,tech,hard);if(!res)return false;const p=Physics.newPlayer(res.x,res.y);p.ground=tech;p.onGround=true;p.vx=tech.slope.dir*1.6;
 for(let f=0;f<280;f++){Physics.step(p,{}, {near:World.near.bind(World),floor:World.floor},{},f/60);if(p.ground===b&&p.onGround)return true;if(p.y>b.y+90)break}return false;}
function check(y0,y1){for(let i=1;i<R.length;i++)if(R[i].y>=y0-300&&R[i-1].y<=y1+300){if(!link(R[i-1],R[i],false)||!link(R[i-1],R[i],true))return false;}return true;}
function clear(p,host){return !World.near(p.y-100,p.y+p.h+100).some(o=>o!==host&&o!==World.floor&&Physics.overlap(p,{x:o.x-(o.range||0),y:o.y-(o.rangeY||0),w:o.w+2*(o.range||0),h:o.h+2*(o.rangeY||0)}))&&!D.items.some(o=>Physics.overlap(p,{x:o.x-20,y:o.y-20,w:40,h:40}))}
let n=0;
for(const z of D.geometricRoutes){
 for(const key of ["source","target"]){
  const h=World.byId.get(z[key]),left=h.x+h.w/2<480;
  const frame=World.platforms.find(p=>p.id==="geo_"+z.region+"_frame_"+(left?0:1));
  let options=[];
  // Slope entry/exit ledges connect outward to a real side rock wall, not toward the gap.
  if(z.kind==="slope"){
   const x=left?(frame?frame.x+frame.w:0):h.x+h.w,ex=left?h.x:(frame?frame.x:960);
   if(ex-x>=15&&ex-x<=185)options.push({x,y:h.y+5,w:ex-x,h:65});
  }
  // If a side connection doesn't fit, a solid pier under the platform provides an actual support,
  // without exposing a new top surface above the host.
  for(const hh of [126,95,70,48]){const w=32;options.push({x:Math.round(h.x+(h.w-w)/2),y:h.y+h.h,w,h:hh});}
  for(const b of options){
   const p={id:"geo_support_"+z.region+"_"+key,...b,type:h.type,region:z.region,barrier:"terrain",structure: z.kind==="slope"?"ledge":"pier",geometric:"support",join:h.id};
   if(!clear(p,h))continue;add(p);
   if(!check(p.y,p.y+p.h)){del(p);continue}
   const c={...p};delete c.solid;D.platforms.push(c);n++;break;
  }
 }
}
console.log("physical supports",n);return D;
`)({});
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* English Ascent v1.1 original geometric routes */\nwindow.WORLD_DATA = "+JSON.stringify(D)+";\n");
