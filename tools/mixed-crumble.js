const fs=require("fs"),path=require("path"),root=path.join(__dirname,".."),file=path.join(root,"js/world-data.js");
const code=["config","physics","world","world-data"].map(f=>fs.readFileSync(path.join(root,"js",f+".js"),"utf8")).join("\n");
const D=new Function("window",code+`
const D=window.WORLD_DATA,PW=CFG.PLAYER_W,PH=CFG.PLAYER_H;
function reset(){for(const k of ["platforms","moving","fragile","crumble","main","safes"])World[k].length=0;World.buckets.clear();World.goal=null;World.lastT=null;World.load(D);}
const mods=hard=>hard?{headwind:.9,heavy:.9}:{};
function launches(a,b){const x0=Math.max(0,a.x),x1=Math.min(CFG.W-PW,a.x+a.w-PW),d=Math.sign(b.x+b.w/2-a.x-a.w/2)||1,L=[];
 for(const k of [8,12,14,10,16,6,4,2,0,1,3,5,7,9,11,13,15])for(const dir of [d,0,-d])for(const i of [2,0,4,1,3])L.push([x0+(x1-x0)*i/4,dir,k/16]);return L;}
function flight(a,b,t,x,dir,k,hard){World.update(t);const p=Physics.newPlayer(x,a.y-PH);p.vy=-(CFG.JV_MIN+k*(CFG.JV_MAX-CFG.JV_MIN))*(hard?.9:1);p.vx=dir*(CFG.JH_MIN+k*(CFG.JH_MAX-CFG.JH_MIN))*(hard?.9:1);p.onGround=false;p.skipG=true;p.airT=-1;
 for(let f=0;f<240;f++){const now=t+f/60;World.update(now,p);const e=Physics.step(p,{},World,mods(hard),now);if(e.landed)return e.landed.plat===b?{p,t:now,x,dir,k}:null;}return null;}
function findStatic(a,b,hard,at){World.update(at);for(const [x,d,k] of launches(a,b)){const q=Physics.simulate(World,x,a.y-PH,d,k,180,{bumpers:true,...mods(hard)});if(q.plat===b)return {x,d,k};}return null;}
function depart(j,mid,b,hard,pos){
 const armAt=j.t+.017;World.update(j.t-.25);World.update(j.t);
 const p=Object.assign({},j.p,{ground:mid,onGround:true,charging:false,chargeT:0});
 let f=0;
 // Arm at first post-landing frame, reposition on the actual ledge before charging.
 for(;f<65;f++){
  const now=j.t+(f+1)/60;World.update(now,p);
  const dx=pos-p.x,input=Math.abs(dx)>2.7?(dx<0?{left:true}:{right:true}):{};
  Physics.step(p,input,World,mods(hard),now);if(!p.onGround||p.ground!==mid||!mid.solid)return null;
  if(Math.abs(pos-p.x)<4&&Math.abs(p.vx)<3){f++;break}
 }
 if(f>=65)return null;
 // Hold position with the real charging mechanic; use a sample that leads to the next ledge.
 const d0=Math.sign(b.x+b.w/2-p.x-PW/2)||1,choices=[];
 for(const k of [8,12,14,10,16,6,4,2,0,1,3,5,7,9,11,13,15])for(const d of [d0,0,-d0]){
  const q=Physics.simulate(World,p.x,mid.y-PH,d,k/16,200,{bumpers:true,...mods(hard)});if(q.plat===b)choices.push([k/16,d]);}
 if(!choices.length)return null;
 const saved={...p},baseF=f,breakAt=mid.breakAt;
 for(const [k,d] of choices){
  Object.assign(p,saved);World.update(j.t+baseF/60-.2);World.update(j.t+baseF/60);mid.breakAt=breakAt;mid.crumblePhase="armed";mid.solid=true;f=baseF;
  const frames=Math.max(1,Math.round((CFG.CHARGE_MIN+k*(CFG.CHARGE_MAX-CFG.CHARGE_MIN))*60));
  let ok=true;for(let i=0;i<frames;i++){const now=j.t+(++f)/60;World.update(now,p);Physics.step(p,{charge:true,left:d<0,right:d>0},World,mods(hard),now);if(!p.onGround||p.ground!==mid||!mid.solid){ok=false;break;}}
  if(!ok)continue;
  const leave=j.t+(++f)/60;World.update(leave,p);const x=p.x,event=Physics.step(p,{charge:false,left:d<0,right:d>0},World,mods(hard),leave);
  if(event.jumped==null||!mid.solid)continue;
  for(let q=1;q<220;q++){const now=leave+q/60;World.update(now,p);const e=Physics.step(p,{},World,mods(hard),now);if(e.landed){
    if(e.landed.plat!==b)break;
    const elapsed=leave-armAt,fallAt=mid.breakAt;World.update(Math.max(now,fallAt+.15));const collapsed=!mid.solid&&mid.crumblePhase==="off";World.update(Math.max(now,fallAt+.15)+mid.crumble.rebuild+.2);const rebuilt=mid.solid&&mid.crumblePhase==="ready";
    if(collapsed&&rebuilt)return {entryTime:j.t,launchX:x,dir:d,charge:event.jumped,elapsed:Math.round(elapsed*100)/100,delay:mid.crumble.delay,collapsed,rebuilt};break;
  }}
 }
 return null;
}
function test(id,hard){
 reset();const R=[World.floor,...World.main],mid=World.byId.get(id),i=R.indexOf(mid),a=R[i-1],b=R[i+1];if(!a||!b||a.move||b.move||a.crumble||b.crumble||a.fragile||b.fragile)return null;
 for(const t of [0,1.1,2.3,3.8,5.5,7.1]){
  let hit=0;for(const [x,d,k] of launches(a,mid)){World.update(t);const stat=Physics.simulate(World,x,a.y-PH,d,k,180,{bumpers:true,...mods(hard)});if(stat.plat!==mid)continue;
   const j=flight(a,mid,t,x,d,k,hard);if(!j)continue;hit++;
   for(const pos of [j.p.x,mid.x+(mid.w-PW)/2,mid.x+4,mid.x+mid.w-PW-4]){
    if(pos<mid.x-3||pos+PW>mid.x+mid.w+3)continue;
    const out=depart(j,mid,b,hard,pos);if(out)return {from:a.id,to:b.id,entry:{t,x,d,k},exit:out};
   }
   if(hit>=5)break;
  }
 }return null;
}
const report=[];
for(const area of D.complexRegions){
 const r=area.region,first=area.steps.length===3;if(!first&&r%2===0)continue;
 const preferEntry=first?[0,1,2,3].includes(r):r%4===1;
 const ids=preferEntry?[...area.entry,...area.exit]:[...area.exit,...area.entry];area.crumbleTransitions=[];
 for(const id of ids){
  const p=D.platforms.find(p=>p.id===id);if(!p||p.crumble||p.move||p.fragile||p.slope)continue;
  p.crumble={delay:first?(r<2?3.05:r<5?2.85:2.65):2.65,rebuild:4.4+(r%3)*.2};
  const n=test(id,false),h=n&&test(id,true);
  if(n&&h){p.complexTransition="crumble";area.crumbleTransitions.push({id,kind:"crumble",y:p.y,delay:p.crumble.delay});report.push({region:r,course:first?1:2,id,normal:n,hard:h});console.log("crumble",r,first?1:2,id,n.exit.elapsed,h.exit.elapsed);break;}
  delete p.crumble;
 }
 if(!area.crumbleTransitions.length)console.log("no crumble",r,first?1:2);
}
D.crumbleVerification=report;return D;
`)({});
fs.writeFileSync(file,"/* English Ascent v1.4 mixed physical courses */\nwindow.WORLD_DATA="+JSON.stringify(D)+";\n");
