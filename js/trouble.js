"use strict";
// Local, recoverable game obstacles. Time is active play time, so quiz/pause never advances a hazard.
const Trouble = (() => {
  const kinds = {
    wisp: {name:"그림자 유령", color:"#c99ae8", desc:"천천히 따라오며 닿으면 밀려나요"},
    orb: {name:"떠도는 방해 구슬", color:"#75d5d2", desc:"좌우로 왕복하며 닿으면 반동"},
    weight: {name:"낙하 룬", color:"#f0bc65", desc:"위에서 예고 후 내려와 잠깐 방해"},
    bind: {name:"속박 덩굴", color:"#a7cf64", desc:"닿으면 6초 동안 걷기 속도 감소"},
    veil: {name:"안개 정령", color:"#a18de7", desc:"닿으면 6초 동안 가장자리 시야 흐림"},
    frost: {name:"서리 결정", color:"#8de5ff", desc:"접촉 시 6초간 미끄럼"},
    vortex: {name:"회오리 정령",color:"#71dbc9",desc:"접촉 시 6초간 도약 가로 거리 감소"},
    spark: {name:"충전 번개",color:"#ffda6c",desc:"접촉 시 6초간 충전 표시가 4단계로 제한"},
    anchor: {name:"무게의 돌",color:"#c8aadf",desc:"9초 동안 도약 높이가 낮아짐"},
    spring: {name:"반동 스프링",color:"#f5a974",desc:"접촉 시 위로 튕겨 올라가며 착지 위치 변화"},
    hunter: {name:"돌진 박쥐",color:"#f7a3a3",desc:"조준 후 빠르게 돌진, 접촉 시 옆으로 밀림"},
    mimic: {name:"착지 모방체",color:"#d5b0ff",desc:"다음 착지 지점 앞을 가로막고 반동"},
    leech: {name:"충전 흡수령",color:"#ffe597",desc:"충전할 때 접근, 닿으면 충전 눈금 제한"},
    stalker: {name:"그물 덩굴령",color:"#a4e9a0",desc:"아래쪽에서 뒤따라 올라오며 이동 둔화"}
  };
  const sprites={}, fixedSprites={};
  if(typeof Image!=="undefined") for(const k of Object.keys(kinds)){const im=new Image();im.src="assets/art/trouble_"+k+".png";sprites[k]=im;}
  if(typeof Image!=="undefined")for(const k of ["root","bubble","gust","crystal","bog","orb","rune"]){const im=new Image();im.src="assets/art/obstacle_"+k+".png";fixedSprites[k]=im;}
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function capFor(ctx){
    const base=Number(ctx.st?.troubleCap)||CFG.TROUBLE_CAP;
    return Math.max(1,Math.min(4,base+((CFG.TROUBLE_REGION_CAP||[])[ctx.region||0]||0)));
  }
  function create(ctx,kind,source) {
    const p=ctx.p;const side=p.x<CFG.W/2?1:-1;const hp=(CFG.TROUBLE_HP||[])[ctx.region||0]||1;
    return {kind,source,x:clamp(p.x+p.w/2+side*125,24,CFG.W-24),y:p.y-65, born:ctx.t, hitAt:ctx.t+2, phase:0,side,hp,maxHp:hp};
  }
  const STATUS={bind:"slowUntil",veil:"mistUntil",frost:"frostUntil",vortex:"vortexUntil",spark:"sparkUntil",anchor:"anchorUntil",leech:"sparkUntil",stalker:"slowUntil"};
  // 영어 정답 1번: 모든 방해물 체력 −1. 체력이 0이 되면 사라짐. 사라진 것들을 돌려줌
  function weakenAll(ctx){
    const gone=[];
    for(const o of ctx.troubles){o.hp=(o.hp||1)-1;o.hitAt=Math.max(o.hitAt,ctx.t+2);if(o.hp<=0)gone.push(o);}
    ctx.troubles=ctx.troubles.filter(o=>o.hp>0);
    for(const o of gone){const s=STATUS[o.kind];if(s&&!ctx.troubles.some(x=>STATUS[x.kind]===s))ctx[s]=0;}
    ctx.cleanseAt=ctx.troubles.length?ctx.t+CFG.TROUBLE_QUIZ_DELAY:Infinity;
    return gone;
  }
  function spawn(ctx,source,kind) {
    if(ctx.troubles.length>=capFor(ctx))return null;
    const available=Object.keys(kinds).filter(k=>!ctx.troubles.some(o=>o.kind===k));
    const pools=[["wisp","bind","stalker","hunter","orb"],["orb","veil","mimic","vortex","hunter"],["vortex","wisp","hunter","mimic","anchor"],["spark","anchor","spring","weight","leech"],["frost","anchor","orb","mimic","leech"],["bind","veil","stalker","wisp","hunter"],["vortex","spring","orb","hunter","mimic"],["weight","spark","anchor","leech","stalker"]];
    const local=(pools[ctx.region||0]||[]).filter(k=>available.includes(k));
    const keys=ctx.troubles.length===0 && Math.random()<.7 && local.length ?local:available;
    const k=available.includes(kind)?kind:keys[Math.floor(Math.random()*keys.length)]; if(!k)return null;
    const o=create(ctx,k,source);ctx.troubles.push(o);
    ctx.cleanseAt=Math.min(ctx.cleanseAt||Infinity,ctx.t+CFG.TROUBLE_QUIZ_DELAY);return o;
  }
  function cleanse(ctx) {
    const o=ctx.troubles.shift(); if(o){const status=STATUS[o.kind]; if(status)ctx[status]=0;}if(!ctx.troubles.length)ctx.cleanseAt=Infinity;
    else ctx.cleanseAt=ctx.t+CFG.TROUBLE_QUIZ_DELAY;
    return o;
  }
  function step(ctx){
    const p=ctx.p,t=ctx.t,px=p.x+p.w/2,py=p.y+p.h/2;
    let hit=null;
    const safe=p.onGround && (p.ground===World.floor || (p.ground && p.ground.safe));
    for(const o of ctx.troubles){
      const age=t-o.born;
      if((ctx.freezeUntil||0)>t)continue;   // 정지 수정: 방해물이 얼어붙어 움직이지도 닿지도 않음
      const ox=o.x,oy=o.y,weak=o.hp<o.maxHp,WK=CFG.TROUBLE_WEAK||0.7,W=(weak?WK:1)*((CFG.TROUBLE_EFFECT_SEC||4)/4);
      const seek=(tx,ty,speed)=>{const dx=tx-o.x,dy=ty-o.y,d=Math.hypot(dx,dy)||1,v=Math.min(speed,d);o.x+=dx/d*v;o.y+=dy/d*v;};
      // Spawn and cooldown are visible; pursuers cannot harm pupils on safe learning platforms.
      if(safe){seek(clamp(px+o.side*100,24,CFG.W-24),py-55,2);continue;}
      if(Math.abs(o.y-py)>450){o.y=py-135;o.x=clamp(px+o.side*115,24,CFG.W-24);o.hitAt=t+2;}
      if(o.kind==="hunter"){
        const phase=age%5.2;o.phase=phase;
        if(phase<2.5)seek(clamp(px+o.side*75,24,CFG.W-24),py-32,2.3);
        else if(phase<3.4){o.aimX=px+(p.vx||0)*5;o.aimY=py+(p.vy||0)*4;}
        else if(phase<4.25)seek(clamp(o.aimX??px,24,CFG.W-24),o.aimY??py,6.1);
        else seek(px+o.side*65,py-80,2.0);
      }else if(o.kind==="mimic"){
        const phase=age%4.6;o.phase=phase;
        const tx=clamp(px+(p.vx||0)*7+o.side*20,24,CFG.W-24);
        const ty=py+(p.vy>0?Math.min(45,p.vy*3):12);
        if(phase<2.8)seek(tx,ty,2.4);else seek(px,py,3.1);
      }else if(o.kind==="leech"){
        o.phase=p.charging?1:0;
        if(p.charging)seek(px,py-2,3.4);else seek(clamp(px+o.side*65,24,CFG.W-24),py-25,1.5);
      }else if(o.kind==="stalker"){
        const phase=age%4.2;o.phase=phase;
        seek(clamp(px-(p.vx||0)*7,24,CFG.W-24),py+(phase<2.4?34:0),phase<2.4?1.55:2.9);
      }else if(o.kind==="wisp"){
        const tx=px+o.side*8,ty=py-7;const dx=tx-o.x,dy=ty-o.y,d=Math.hypot(dx,dy)||1;
        const v=Math.min(age<1?0.4:1.15,d);o.x+=dx/d*v;o.y+=dy/d*v;
      }else if(o.kind==="orb"){
        const tx=clamp(px+Math.sin(age*1.35)*145,24,CFG.W-24),ty=py-38+Math.cos(age*1.7)*24;
        o.x+=clamp(tx-o.x,-2.2,2.2);o.y+=clamp(ty-o.y,-1.4,1.4);
      }else if(["frost","vortex","spark","anchor","spring"].includes(o.kind)){
        // Distinct following movement: orbit, zig-zag, slow hover, or periodic hop.
        const a=age*({frost:1.2,vortex:2.1,spark:3.1,anchor:.7,spring:1.7}[o.kind]);
        const radius={frost:65,vortex:110,spark:54,anchor:32,spring:90}[o.kind];
        const tx=clamp(px+Math.sin(a)*radius,22,CFG.W-22);
        const ty=py+Math.cos(a)*(o.kind==="spring"?55:22)- (o.kind==="anchor"?(age%5<2.5?65:6):0);
        const v=o.kind==="anchor"?1.1:2.1;o.x+=clamp(tx-o.x,-v,v);o.y+=clamp(ty-o.y,-v,v);
      }else if(o.kind==="bind"||o.kind==="veil"){
        const tx=clamp(px+o.side*(o.kind==="veil"?(age%4<2?55:5):8),20,CFG.W-20),ty=py+(o.kind==="veil"?(age%4<2?-45:0):5);const dx=tx-o.x,dy=ty-o.y,d=Math.hypot(dx,dy)||1;
        const speed=o.kind==="bind"?1.35:1.9;
        o.x+=dx/d*Math.min(speed,d);o.y+=dy/d*Math.min(speed,d);
        o.y+=Math.cos(age*2.1)*.45;
      }else {
        const phase=age%7; o.phase=phase;
        if(phase<3.4){o.x+=clamp(px-o.x,-2,2);o.y+=clamp(py-112-o.y,-2,2);}
        else if(phase<4.4){o.y+=clamp(py+18-o.y,-5,4.8);}
        else{o.y+=clamp(py-112-o.y,-3,3);}
      }
      if(weak){o.x=ox+(o.x-ox)*WK;o.y=oy+(o.y-oy)*WK;}  // 약해진 방해물은 느려짐
      o.x=clamp(o.x,15,CFG.W-15);
      if(!hit&&!safe&&!((ctx.shieldUntil||0)>t)&&t>=o.hitAt&&t>=(ctx.troubleGuard||0)&&Math.hypot(o.x-px,o.y-py)<24){
        // gentle rebound and brief shield; avoids endless chain collisions
        const dir=px>=o.x?1:-1;
        if(o.kind==="bind"||o.kind==="stalker"){ctx.slowUntil=t+4*W;}
        else if(o.kind==="veil"){ctx.mistUntil=t+4*W;}
        else if(o.kind==="frost"){ctx.frostUntil=t+4*W;}
        else if(o.kind==="vortex"){ctx.vortexUntil=t+4*W;}
        else if(o.kind==="spark"||o.kind==="leech"){ctx.sparkUntil=t+4*W;}
        else if(o.kind==="anchor"){ctx.anchorUntil=t+6*W;}
        else if(o.kind==="spring"){p.vx=dir*2.2*(weak?WK:1);p.vy=-6.5*(weak?WK:1);p.onGround=false;p.ground=null;p.charging=false;p.airT=0;}
        else if(o.kind==="weight"){p.vx=dir*1.8*(weak?WK:1);p.vy=Math.max(3*(weak?WK:1),p.vy);p.onGround=false;p.ground=null;p.charging=false;p.airT=0;}
        else {p.vx=dir*(o.kind==="hunter"?4.2:o.kind==="mimic"?3.5:o.kind==="orb"?3.6:2.7)*(weak?WK:1);p.vy=-3.4*(weak?WK:1);p.onGround=false;p.ground=null;p.charging=false;p.airT=0;}
        const gap=(CFG.TROUBLE_HIT_GAP||[])[ctx.region||0]||CFG.TROUBLE_HIT_COOLDOWN;o.hitAt=t+gap;ctx.troubleGuard=t+gap;
        o.x=clamp(o.x-dir*48,15,CFG.W-15);o.y-=36;ctx.cleanseAt=Math.min(ctx.cleanseAt,t+1.2);hit=o;
      }
    }
    return hit;
  }
  function draw(g,o,t){
    const col=kinds[o.kind].color, x=Math.round(o.x),y=Math.round(o.y);
    g.save();g.translate(x,y);
    if((o.maxHp||1)>1||o.hp<o.maxHp){const n=o.maxHp||1;for(let i=0;i<n;i++){g.fillStyle=i<o.hp?"#ff7d8a":"rgba(255,255,255,.25)";g.fillRect(-n*5+i*10+1,24,8,4);}}
    const frozen=(Trouble._ctx&&(Trouble._ctx.freezeUntil||0)>t);
    if(frozen){g.fillStyle="rgba(140,220,255,.35)";g.beginPath();g.arc(0,0,24,0,Math.PI*2);g.fill();}
    g.globalAlpha=(t<o.hitAt?0.68:1)*(o.hp<o.maxHp?0.72:1);
    const warn=(o.kind==="hunter"&&o.phase>=2.5&&o.phase<3.4)||(o.kind==="mimic"&&o.phase>2.8)||(o.kind==="leech"&&o.phase===1)||(o.kind==="stalker"&&o.phase>2.4);
    g.strokeStyle=col;g.lineWidth=1.5;g.setLineDash([3,4]);g.beginPath();g.arc(0,0,warn?27:22,0,Math.PI*2);g.stroke();g.setLineDash([]);
    if(o.kind==="hunter"&&warn&&Number.isFinite(o.aimX)){g.strokeStyle=col;g.setLineDash([5,6]);g.beginPath();g.moveTo(0,0);g.lineTo(o.aimX-x,o.aimY-y);g.stroke();g.setLineDash([]);}
    if(warn){g.fillStyle=col;g.font="bold 10px sans-serif";g.textAlign="center";g.fillText(o.kind==="hunter"?"돌진 예고":o.kind==="mimic"?"가로막기":o.kind==="leech"?"흡수":"추격",0,-34);}
    const im=sprites[o.kind];
    if(im && im.complete && im.naturalWidth){
      g.imageSmoothingEnabled=false;g.drawImage(im,-20,-20,40,40);
      if(o.kind==="weight"&&o.phase>2.5&&o.phase<3.4){g.strokeStyle="#f0bc65";g.setLineDash([3,3]);g.strokeRect(-23,-23,46,46);}
      g.globalAlpha=1;g.fillStyle="#fff";g.font="bold 11px sans-serif";g.textAlign="center";g.fillText("!",0,-24);g.restore();return;
    }
    g.fillStyle="rgba(10,12,25,.75)";g.fillRect(-15,-15,30,30);
    g.fillStyle=col;g.fillRect(-10,-12,20,3);g.fillRect(-13,-9,26,14);
    if(o.kind==="wisp"){
      g.fillRect(-11,5,7,7);g.fillRect(2,5,7,7);g.fillStyle="#655080";g.fillRect(-11,-4,22,8);
      g.fillStyle="#fff0fa";g.fillRect(-6,-5,3,4);g.fillRect(4,-5,3,4);
    }else if(o.kind==="orb"){
      g.fillRect(-8,5,16,6);g.fillStyle="#155b68";g.fillRect(-7,-8,14,16);
      g.fillStyle="#d4ffef";g.fillRect(-2,-9,4,18);g.fillRect(-9,-2,18,4);
    }else {
      g.fillRect(-9,5,18,5);g.fillStyle="#5a453c";g.fillRect(-8,-8,16,16);g.fillStyle="#ffdd89";
      g.fillRect(-2,-8,4,13);g.fillRect(-6,0,12,4);
      if(o.phase>2.5&&o.phase<3.4){g.strokeStyle="#f0bc65";g.setLineDash([3,3]);g.strokeRect(-19,-19,38,38);}
    }
    g.globalAlpha=1;g.fillStyle="#fff";g.font="bold 10px sans-serif";g.textAlign="center";g.fillText("!",0,-19);
    g.restore();
  }
  function drawFixed(g,b,t){
    const x=b.x,y=b.y,r=b.r,colors={root:"#b2bc68",bubble:"#6fd2c6",gust:"#b9d8ef",crystal:"#a6efff",bog:"#b4c46b",orb:"#c3b8ff",rune:"#f3d383"};
    const col=colors[b.kind]||"#e7aa71";g.save();g.translate(x,y);
    const img=fixedSprites[b.kind];
    if(img&&img.complete&&img.naturalWidth){g.imageSmoothingEnabled=false;g.drawImage(img,-r-3,-r-3,2*r+6,2*r+6);g.restore();return;}
    g.fillStyle="#162032";g.fillRect(-r,-r,2*r,2*r);g.strokeStyle=col;g.lineWidth=2;g.strokeRect(-r+1,-r+1,2*r-2,2*r-2);
    g.fillStyle=col;
    if(b.kind==="root"){g.fillRect(-r/2,-r+4,r,2*r-8);g.fillRect(-r+3,-3,2*r-6,6);}
    else if(b.kind==="crystal"||b.kind==="rune"){g.beginPath();g.moveTo(0,-r+3);g.lineTo(r-3,0);g.lineTo(0,r-3);g.lineTo(-r+3,0);g.fill();}
    else{g.beginPath();g.arc(0,0,r-4,0,Math.PI*2);g.fill();g.fillStyle="#162032";g.fillRect(-3,-3,6,6);}
    g.restore();
  }
  return {weakenAll,capFor,_ctx:null,kinds,spawn,cleanse,step,draw,drawFixed};
})();
