"use strict";
const fs=require("fs"),path=require("path"),vm=require("vm");const root=path.join(__dirname,".."),ctx={console,window:{},Math,Map,Set,Object,Array,JSON};vm.createContext(ctx);
for(const f of ["config","physics","world","world-data"])vm.runInContext(fs.readFileSync(path.join(root,"js",f+".js"),"utf8"),ctx);
const d=vm.runInContext(`
(()=>{
 const D=window.WORLD_DATA;D.version=CFG.MAP_VERSION;
 World.load(D);const R=[World.floor,...World.main];let statistics=[];
 const byId=new Map(D.platforms.map(p=>[p.id,p]));
 function reach(a,b,hard=false,need=1){const x0=Math.max(0,a.x),x1=Math.min(CFG.W-CFG.PLAYER_W,a.x+a.w-CFG.PLAYER_W);let n=0;
 for(const k of [12,14,10,16,8,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [Math.sign(b.x+b.w/2-a.x-a.w/2),0,-Math.sign(b.x+b.w/2-a.x-a.w/2)])for(const i of [2,0,4,1,3]){
  if(Physics.simulate(World,x0+(x1-x0)*i/4,a.y-CFG.PLAYER_H,dir,k/16,200,{bumpers:true,...(hard?{headwind:.9,heavy:.9}:{})}).plat===b&&++n>=need)return true;
 }return false;}
 function checked(i){for(let k=Math.max(1,i-2);k<=Math.min(R.length-1,i+3);k++)if(!reach(R[k-1],R[k],false,2)||!reach(R[k-1],R[k],true,1))return false;return true;}
 for(let region=0;region<8;region++){
  const a=R.map((p,i)=>p.main&&p.region===region&&!p.safe&&!p.goal&&!p.move&&p.x>10&&p.x+p.w<CFG.W-10&&p.w>=55?i:-1).filter(i=>i>4&&i<R.length-4),picks=a.filter((_,i)=>i%3===1);let count=0,shifted=0;
  for(const i of picks){if(count>=8)break;let p=R[i],old={x:p.x,w:p.w},center=p.x+p.w/2;
   let accepted=false;const min=region===0?48:region<4?44:40;
   for(const width of [Math.max(min,Math.round(old.w*.68)),Math.max(min,Math.round(old.w*.82))]){
    if(old.w-width<7)continue;
    const prev=R[i-1],next=R[i+1],sign=Math.sign(center-(prev.x+prev.w/2))||1;
    for(const dx of [sign*18,-sign*18,0]){
     p.w=width;p.x=Math.max(8,Math.min(CFG.W-width-8,Math.round(center-width/2+dx)));
     const box={x:p.x-5,y:p.y-26,w:p.w+10,h:p.h+30};
     if(World.near(p.y-100,p.y+100).some(q=>q!==p&&q!==World.floor&&Physics.overlap(box,{x:q.x-(q.range||0),y:q.y,w:q.w+(q.range||0)*2,h:q.h})))continue;
     if(D.secrets.some(q=>Physics.overlap(box,q))||D.bumpers.some(b=>Math.hypot(b.x-(p.x+p.w/2),b.y-p.y)<b.r+18))continue;
     if(!checked(i))continue;
     const dp=byId.get(p.id);dp.x=p.x;dp.w=p.w;dp.technical=true;p.technical=true;
     const delta=p.x+p.w/2-center;for(const it of D.items)if(Math.abs(it.y-(p.y-24))<19&&it.x>=old.x&&it.x<=old.x+old.w)it.x=Math.round(it.x+delta);
     count++;if(dx)shifted++;accepted=true;break;
    }if(accepted)break;
   }if(!accepted){p.x=old.x;p.w=old.w;}
  }statistics.push({region,narrowed:count,shifted});
 }
 console.log("regional route refinements",JSON.stringify(statistics));return D;
})()`,ctx);
fs.writeFileSync(path.join(root,"js/world-data.js"),"/* Original English Ascent v0.6 route refinements */\nwindow.WORLD_DATA = "+JSON.stringify(d)+";\n");
