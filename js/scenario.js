"use strict";
// Original regional encounters. Each has a clearly visible warning and an inactive crossing window.
const Scenario=(()=>{
 const info={
  pendulum:{name:"숲의 뿌리 진자",hint:"왕복 범위를 피해 도약",color:"#a5c96f",sprite:"obstacle_root"},
  drip:{name:"하수도 분사밸브",hint:"분사 예고 후 잠시 대기",color:"#79dee3",sprite:"obstacle_bubble"},
  gust:{name:"돌풍 통로",hint:"바람이 잠잠해지면 건너기",color:"#a9e9f2",sprite:"trouble_vortex"},
  shutter:{name:"왕복 기계문",hint:"레일의 이동 방향 확인",color:"#f5af71",sprite:"gear"},
  frost:{name:"서리 분출",hint:"착지 후 미끄러짐 조심",color:"#b3edff",sprite:"trouble_frost"},
  bog:{name:"늪의 거품",hint:"보행 제한, 짧은 도약",color:"#b5cd75",sprite:"obstacle_bog"},
  orbit:{name:"구름 궤도 구슬",hint:"궤도 밖에서 도약",color:"#cab8ff",sprite:"obstacle_orb"},
  beam:{name:"성소의 무게 봉인",hint:"빛이 꺼지면 통과",color:"#f7d484",sprite:"trouble_anchor"},
  rootburst:{name:"솟아나는 뿌리",hint:"뿌리가 잠잠할 때 넘어가기",color:"#a2cf73",sprite:"scene_rootburst"},
  pressure:{name:"역류 압력",hint:"물 분사 방향과 상승 타이밍 확인",color:"#70d9ec",sprite:"scene_pressure"},
  stonefall:{name:"낙석 그림자",hint:"낙석 경고 구간에서 벗어나기",color:"#e6b88d",sprite:"scene_stonefall"},
  piston:{name:"증기 피스톤",hint:"수축할 때 통과, 돌출 주의",color:"#ff9f64",sprite:"scene_piston"},
  icicle:{name:"서리 낙하 결정",hint:"결정이 떨어진 후 올라가기", color:"#a5e8ff",sprite:"scene_icicle"},
  spore:{name:"독안개 포자",hint:"포자 구름이 걷히면 점프",color:"#c4df70",sprite:"scene_spore"},
  draft:{name:"와류 기류",hint:"기류가 꺼지거나 방향을 보고 점프",color:"#b6e5ff",sprite:"scene_draft"},
  sealwave:{name:"봉인 파동",hint:"확장하는 파동이 사라지면 통과",color:"#f7d98f",sprite:"scene_sealwave"}
 };
 const imgs={};if(typeof Image!=="undefined")for(const k of Object.keys(info)){const im=new Image();im.src="assets/art/"+info[k].sprite+".png";imgs[k]=im;}
 const limit=(v,a,b)=>Math.max(a,Math.min(b,v));
 function state(z,t){
   const u=((t+z.phase)%z.period+z.period)%z.period;
   const active=u>=z.period-2.6, warn=u>=z.period-3.5&&!active;
   const a=2*Math.PI*u/z.period;
   let x=z.x,y=z.y;
   if(z.kind==="pendulum"){x+=Math.sin(a)*z.range;y+=Math.cos(a)*20;}
   if(z.kind==="shutter")x+=Math.sin(a*2)*z.range;
   if(z.kind==="orbit"){x+=Math.cos(a)*z.range;y+=Math.sin(a)*z.range*.45;}
   const progress=limit((u-(z.period-2.6))/2.6,0,1);
   if(z.kind==="stonefall"||z.kind==="icicle"){y+=active?(progress*2-1)*z.range:-z.range;}
   if(z.kind==="piston")y+=active?Math.sin(progress*Math.PI)*z.range:0;
   if(z.kind==="rootburst")y-=active?Math.sin(progress*Math.PI)*z.range*.75:0;
   const rad=z.kind==="sealwave"?20+progress*z.range:z.kind==="spore"?28+progress*28:36;
   return {active,warn,x,y,u,rad,progress};
 }
 function nearest(p,range=240){
  const px=p.x+p.w/2,py=p.y+p.h/2;let best=null,dist=range;
  for(const z of World.scenarios){const d=Math.hypot(z.x-px,z.y-py);if(d<dist){dist=d;best=z;}}
  return best;
 }
 function suppressNear(G){
  const z=nearest(G.p,300);if(!z)return null;
  G.scenarioDisabled=G.scenarioDisabled||{};
  G.scenarioDisabled[z.id]=G.t+18;return z;
 }
 function isSuppressed(G,z,t){return !!(G.scenarioDisabled&&G.scenarioDisabled[z.id]>t);}
 function area(z,s,p){
   const px=p.x+p.w/2,py=p.y+p.h/2;
   if(z.kind==="drip"||z.kind==="beam")return Math.abs(px-s.x)<19+p.w/2 && Math.abs(py-s.y)<65+p.h/2;
   if(z.kind==="gust")return Math.abs(px-s.x)<z.range+20 && Math.abs(py-s.y)<22+p.h/2;
   if(z.kind==="frost"||z.kind==="bog")return Math.hypot(px-s.x,py-s.y)<47;
   if(z.kind==="shutter")return Math.abs(px-s.x)<17+p.w/2&&Math.abs(py-s.y)<31+p.h/2;
   if(z.kind==="pressure")return Math.abs(px-s.x)<22+p.w/2&&Math.abs(py-s.y)<55+p.h/2;
   if(z.kind==="draft")return Math.abs(px-s.x)<z.range+12&&Math.abs(py-s.y)<25+p.h/2;
   if(z.kind==="spore")return Math.hypot(px-s.x,py-s.y)<s.rad+10;
   if(z.kind==="sealwave")return Math.abs(Math.hypot(px-s.x,py-s.y)-s.rad)<22;
   if(z.kind==="piston"||z.kind==="rootburst")return Math.abs(px-s.x)<22+p.w/2&&Math.abs(py-s.y)<30+p.h/2;
   return Math.hypot(px-s.x,py-s.y)<28;
 }
 function step(G){
  const p=G.p,t=G.t;
  if(p.onGround&&(p.ground===World.floor||p.ground?.safe||p.ground?.goal))return null;
  if(t<(G.scenarioGuard||0))return null;
  for(const z of World.scenarios){
    if(Math.abs(z.y-p.y)>190||isSuppressed(G,z,t))continue;
    const s=state(z,t);if(!s.active||!area(z,s,p))continue;
    const dir=p.x+p.w/2>=s.x?1:-1;
    if(z.kind==="rootburst"){p.vy=-6;p.vx=dir*1.7;p.onGround=false;p.ground=null;p.charging=false;p.airT=0;}
    else if(z.kind==="pressure"){p.vy=-8;p.vx=dir*1.5;p.onGround=false;p.ground=null;p.charging=false;p.airT=0;}
    else if(z.kind==="stonefall"){p.vy=3.5;p.vx=dir*2.6;p.onGround=false;p.ground=null;p.charging=false;p.airT=0;}
    else if(z.kind==="piston"){p.vy=-3.2;p.vx=dir*3.8;p.onGround=false;p.ground=null;p.charging=false;p.airT=0;G.sparkUntil=t+3;}
    else if(z.kind==="icicle"){G.frostUntil=t+4;p.vy=Math.max(2,p.vy);p.onGround=false;p.ground=null;p.charging=false;p.airT=0;}
    else if(z.kind==="spore"){G.slowUntil=t+4;G.mistUntil=t+4;}
    else if(z.kind==="draft"){G.vortexUntil=t+4;if(!p.onGround)p.vx=limit(p.vx+z.dir*3,-6,6);}
    else if(z.kind==="sealwave"){G.anchorUntil=t+5;G.sparkUntil=t+3;}
    else if(z.kind==="frost")G.frostUntil=t+3;
    else if(z.kind==="bog")G.slowUntil=t+3;
    else if(z.kind==="beam")G.anchorUntil=t+5;
    else if(z.kind==="gust"){G.vortexUntil=t+3;if(!p.onGround)p.vx=limit(p.vx+z.dir*2,-5.5,5.5);}
    else if(z.kind==="drip"){p.vy=-5;p.vx=dir*1.6;p.onGround=false;p.ground=null;p.charging=false;p.airT=0;}
    else{p.vx=dir*(z.kind==="shutter"?3.3:2.8);p.vy=-3;p.onGround=false;p.ground=null;p.charging=false;p.airT=0;}
    G.scenarioGuard=t+4;return z;
  }
  return null;
 }
 function draw(g,cam,t,G){
  for(const z of World.scenarios){
   if(z.y<cam-140||z.y>cam+CFG.H+140)continue;
   const s=state(z,t),col=info[z.kind].color,off=isSuppressed(G,z,t);
   g.save();g.globalAlpha=off?.25:s.active?1:s.warn?.85:.45;
   // Rails/ranges are visible before the obstacle activates.
   if(["pendulum","shutter","orbit"].includes(z.kind)){
    g.strokeStyle=col;g.lineWidth=1.5;g.setLineDash([5,6]);g.beginPath();
    if(z.kind==="orbit")g.ellipse(z.x,z.y,z.range,z.range*.45,0,0,Math.PI*2);
    else{g.moveTo(z.x-z.range,z.y);g.lineTo(z.x+z.range,z.y);}g.stroke();g.setLineDash([]);
   }
   if(z.kind==="pendulum"){g.strokeStyle="#786b55";g.beginPath();g.moveTo(z.x,z.y-44);g.lineTo(s.x,s.y);g.stroke();}
   if(z.kind==="drip"||z.kind==="beam"){
    g.strokeStyle=col;g.setLineDash([4,5]);g.strokeRect(s.x-13,s.y-62,26,124);g.setLineDash([]);
    if(s.active&&!off){g.fillStyle=col;g.globalAlpha=.24;g.fillRect(s.x-12,s.y-62,24,124);g.globalAlpha=.9;g.fillRect(s.x-2,s.y-60,4,120);}
   }
   if(z.kind==="gust"){
    g.strokeStyle=col;g.setLineDash([8,6]);g.strokeRect(z.x-z.range,z.y-22,z.range*2,44);g.setLineDash([]);
    if(s.active&&!off)for(let i=0;i<3;i++)if(typeof Art!=="undefined")Art.wind(g,z.x-z.range+18+i*z.range*.65,z.y-10+i*8,z.dir,.65);
   }
   if(z.kind==="frost"||z.kind==="bog"){
    g.strokeStyle=col;g.setLineDash([4,5]);g.beginPath();g.arc(s.x,s.y,42,0,Math.PI*2);g.stroke();g.setLineDash([]);
    if(s.active&&!off){g.globalAlpha=.15;g.fillStyle=col;g.fill();g.globalAlpha=.95;}
   }
   if(["stonefall","icicle","piston","rootburst","pressure"].includes(z.kind)){
     g.strokeStyle=col;g.lineWidth=1.5;g.setLineDash([4,5]);
     g.strokeRect(z.x-18,z.y-z.range-16,36,z.range*2+32);g.setLineDash([]);
     if(s.active&&!off){g.globalAlpha=.24;g.fillStyle=col;g.fillRect(s.x-14,s.y-22,28,44);g.globalAlpha=.94;}
     if(z.kind==="piston"||z.kind==="rootburst"){g.strokeStyle=col;g.lineWidth=5;g.beginPath();g.moveTo(z.x,z.y+z.range);g.lineTo(s.x,s.y);g.stroke();}
   }
   if(z.kind==="spore"||z.kind==="sealwave"){
     g.strokeStyle=col;g.lineWidth=z.kind==="sealwave"?4:1.5;g.setLineDash([5,5]);g.beginPath();g.arc(s.x,s.y,s.rad,0,Math.PI*2);g.stroke();g.setLineDash([]);
     if(s.active&&!off&&z.kind==="spore"){g.fillStyle=col;g.globalAlpha=.19;g.fill();g.globalAlpha=.95;g.fillStyle=col;for(let i=0;i<10;i++){const a=i*Math.PI*2/10+t*.6;g.fillRect(s.x+Math.cos(a)*s.rad*.7,s.y+Math.sin(a)*s.rad*.7,3,3);}}
   }
   if(z.kind==="draft"){
    g.strokeStyle=col;g.setLineDash([6,5]);g.strokeRect(z.x-z.range,z.y-24,z.range*2,48);g.setLineDash([]);
    if(s.active&&!off)for(let i=0;i<3;i++)Art.wind(g,z.x-z.range+20+i*z.range*.6,z.y-9+i*9,z.dir,.7);
   }
   if(z.kind==="shutter" && typeof CC0Art!=="undefined"){
      g.fillStyle="#332e3b";g.fillRect(s.x-17,s.y-30,34,60);g.strokeStyle=col;g.lineWidth=2;g.strokeRect(s.x-17,s.y-30,34,60);
      CC0Art.draw(g,"hazard_panel",s.x-15,s.y-28,30,30,1);CC0Art.draw(g,"hazard_panel",s.x-15,s.y+2,30,26,1);
   }else{
   const im=imgs[z.kind];if(im&&im.complete&&im.naturalWidth){g.imageSmoothingEnabled=false;g.drawImage(im,s.x-20,s.y-20,40,40);}else{g.fillStyle=col;g.fillRect(s.x-13,s.y-13,26,26);}}
   if(s.warn&&!off){g.fillStyle="#ffdc75";g.font="bold 12px sans-serif";g.textAlign="center";g.fillText("! "+(info[z.kind].name),s.x,s.y-25);}
   if(off){g.fillStyle="#b4eda6";g.font="bold 10px sans-serif";g.textAlign="center";g.fillText("✓",s.x,s.y-24);}
   g.restore();
  }
 }
 function drawFragile(g,p,t){
  const crumble=!!p.crumble,phase=crumble?p.crumblePhase:p.fragilePhase;
  g.save();g.strokeStyle=crumble?"#ffbd7b":"#edc88b";g.setLineDash([4,4]);g.strokeRect(p.x+1,p.y+1,p.w-2,p.h-2);g.setLineDash([]);
  if(!p.solid){
   g.globalAlpha=.16;g.fillStyle="#bda06c";g.fillRect(p.x,p.y,p.w,p.h);g.globalAlpha=1;
   if(crumble){g.fillStyle="#c69d68";for(let i=0;i<5;i++){const dx=(i*17)%Math.max(10,p.w-8),k=(t*36+i*11)%42;g.globalAlpha=.7*(1-k/46);g.fillRect(p.x+dx,p.y+p.h+k,4,3);}g.globalAlpha=1;}
  }else if(crumble && phase!=="ready"){
   g.strokeStyle="#151321";g.lineWidth=2;
   for(let x=p.x+12;x<p.x+p.w-4;x+=19){g.beginPath();g.moveTo(x,p.y+2);g.lineTo(x-3,p.y+9);g.lineTo(x+3,p.y+14);g.lineTo(x,p.y+p.h-2);g.stroke();}
   if(phase==="warn"){g.fillStyle="rgba(255,170,82,.26)";g.fillRect(p.x,p.y,p.w,p.h);}
  }
  let label=!p.solid?(crumble?"· 재생 대기":"· 재생 대기"):crumble?(phase==="ready"?"◆ 붕괴 발판":phase==="warn"?"! 붕괴 임박":Math.max(0,p.breakAt-t).toFixed(1)+"초 후 붕괴"):"! 곧 사라짐";
  g.font="bold 11px sans-serif";g.fillStyle="#ffdc8e";g.textAlign="center";g.fillText(label,p.x+p.w/2,p.y-6);g.restore();
 }
 return {info,state,nearest,step,draw,drawFragile,suppressNear};
})();

