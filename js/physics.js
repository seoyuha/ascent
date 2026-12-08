/* =========================================================
   physics.js — 충전 점프 물리 (게임과 맵 검사기가 같은 코드를 씀)
   - Space(또는 점프 버튼)를 누르는 동안 충전, 떼면 발사
   - 공중에서는 방향을 바꿀 수 없음, 벽에 부딪히면 반대로 튕김
   - 떨어지면 실제 발판에 닿을 때까지 계속 떨어짐
   ========================================================= */
"use strict";
const Physics = (() => {
  // 미끄러운 정도: 얼음(많이) · 젖은 바위(약간) · 미끄럼 반지/점프 미끄럼(얼음처럼)
  const FRICTION = {
    ice:{acc:.14,damp:.95,charge:.92,land:.45},wet:{acc:.3,damp:.85,charge:.85,land:.2},
    moss:{acc:.25,damp:.90,charge:.88,land:.32},
    slime:{acc:.21,damp:.94,charge:.91,land:.48},
    oil:{acc:.16,damp:.965,charge:.94,land:.62},
    glaze:{acc:.13,damp:.975,charge:.95,land:.72},
    polish:{acc:.23,damp:.935,charge:.90,land:.42}
  };
  const frictionOf=(type,mods)=>FRICTION[type]||(mods&&mods.slip?FRICTION.ice:null);
  // Top-only diagonal surfaces: the actual collision height follows the slope, never its bounding rectangle.
  function slopeY(s,x){const k=Math.max(0,Math.min(1,(x-s.x)/s.w));return s.y+s.slope.rise*(s.slope.dir>0?k:1-k);}
  const onSlope=(s,x)=>s.slope&&x>=s.x&&x<=s.x+s.w;

  function newPlayer(x, y) {
    return {
      x, y, w: CFG.PLAYER_W, h: CFG.PLAYER_H, vx: 0, vy: 0,
      onGround: false, ground: null, charging: false, chargeT: 0,
      face: 1, anim: "idle", landT: 0, airT: 0, lastLandY: y + CFG.PLAYER_H, reboundUsed:false,
    };
  }

  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // mods: 벌칙/방해 효과 { slip, boots, headwind(0.9), heavy(0.9), wind(가속) }
  // ev: 이번 프레임에 일어난 일을 담아 돌려줌 { jumped, landed, bonk, wall, gear, water }
  function step(p, input, world, mods, t) {
    mods = mods || {};
    const ev = {};
    const dt = 1 / CFG.FPS;
    let plat=p.onGround?p.ground:null;
    // When a clock/weight-triggered platform vanishes, the rider falls; never lets them charge on air.
    if(plat&&!plat.solid){p.onGround=false;p.ground=null;p.charging=false;p.vy=0;p.airT=0;plat=null;}

    if(p.onGround&&plat?.slope){
      // Slopes automatically slide downhill; no standing/charging on the inclined face.
      p.charging=false;p.chargeT=0;
      const dir=plat.slope.dir,speed=plat.slope.speed||2.8;
      p.vx=dir*Math.min(speed,Math.max(1.25,Math.abs(p.vx)+.20));p.vy=0;
    }else if (p.onGround) {
      // 움직이는 발판 위에 있으면 같이 이동
      if (plat && plat.dx) p.x += plat.dx; if(plat&&plat.dy)p.y+=plat.dy;
      const surf = plat ? (plat.surface||plat.type) : "stone";
      const slippery = frictionOf(surf, mods);
      const slow = surf==="mud"?.32:(surf==="snow"||surf==="swamp")?.45:1;

      if (input.charge && !p.charging) { p.charging = true; p.chargeT = 0; }
      if (p.charging) {
        p.chargeT = Math.min(CFG.CHARGE_MAX + 10, p.chargeT + dt);   // 다 차도 기다림
        if (slippery) { p.vx *= slippery.charge; } else p.vx = 0;
        if (input.left) p.face = -1; else if (input.right) p.face = 1;
        if (!input.charge) {                                         // 떼는 순간 발사
          const k = Math.max(0, Math.min(1, (p.chargeT - CFG.CHARGE_MIN) / (CFG.CHARGE_MAX - CFG.CHARGE_MIN)));
          const dir = input.left ? -1 : input.right ? 1 : 0;
          p.vy = -(CFG.JV_MIN + k * (CFG.JV_MAX - CFG.JV_MIN)) * (mods.heavy || 1);
          p.vx = dir * (CFG.JH_MIN + k * (CFG.JH_MAX - CFG.JH_MIN)) * (mods.headwind || 1);
          if (dir) p.face = dir;
          p.charging = false; p.onGround = false; p.ground = null; p.airT = 0; p.reboundUsed=false;
          ev.jumped = k;
        }
      } else {
        const dir = input.left ? -1 : input.right ? 1 : 0;
        const speed = CFG.WALK * slow * (mods.walkScale || 1) * (mods.boots ? 0 : 1);
        if (slippery) {
          p.vx += dir * slippery.acc * (mods.boots ? 0 : 1);
          p.vx *= slippery.damp;
          p.vx = Math.max(-speed - 1, Math.min(speed + 1, p.vx));
        } else p.vx = dir * speed;
        if (dir) p.face = dir;
      }
    } else {
      p.airT++;
      if (p.skipG) p.skipG = false;   // 점프한 바로 그 프레임과 똑같이 (시뮬레이션 = 실제 게임)
      else p.vy = Math.min(CFG.MAX_FALL, p.vy + CFG.G);
      const wind = world.windAt ? world.windAt(p.x + p.w / 2, p.y + p.h / 2, t) : 0;
      const w2 = p.airT > 1 ? wind + (mods.wind || 0) : 0;
      if (w2) p.vx = Math.max(-7, Math.min(7, p.vx + w2));
    }

    // ---- 가로 이동 + 벽 ----
    p.x += p.vx;
    if (p.x < 0) { p.x = 0; bounceX(p, ev); }
    if (p.x + p.w > CFG.W) { p.x = CFG.W - p.w; bounceX(p, ev); }
    const near = world.near(p.y - 40, p.y + p.h + 40);
    for (const s of near) {
      if (!s.solid || s.slope || !overlap(p, s)) continue;
      if(!p.onGround&&s.dy&&p.y+p.h<=s.y-s.dy+2)continue;
      if (p.vx > 0 || (p.vx === 0 && p.x + p.w / 2 < s.x + s.w / 2)) p.x = s.x - p.w; else p.x = s.x + s.w;
      bounceX(p, ev, s, mods);
    }

    // ---- 세로 이동 + 착지/머리 부딪힘 ----
    const wasGround = p.onGround;
    if (!p.onGround) {
      const prevFoot=p.y+p.h;p.y+=p.vy;
      // Resolve slope tops using the actual swept foot point. Slopes are passable from below.
      let sl=null,slY=Infinity;
      if(p.vy>=0)for(const s of near){if(!s.solid||!onSlope(s,p.x+p.w/2))continue;const sy=slopeY(s,p.x+p.w/2);
       if(prevFoot<=sy+2&&p.y+p.h>=sy&&sy<slY){sl=s;slY=sy;}}
      // Ordinary platforms retain their existing collision order. When a slope is the highest crossed surface, land there.
      if(sl){let flat=near.some(s=>s!==sl&&s.solid&&!s.slope&&p.x<s.x+s.w&&p.x+p.w>s.x&&prevFoot<=s.y+1&&p.y+p.h>=s.y&&s.y<slY);
       if(!flat){p.y=slY-p.h;land(p,sl,mods,ev);p.vx=sl.slope.dir*Math.max(1.6,Math.abs(p.vx));ev.slope=true;}}
      if(!p.onGround)for (const s of near) {
        if (!s.solid || s.slope || !overlap(p, s)) continue;
        if (p.vy-(s.dy||0)>0) {
          p.y = s.y - p.h; land(p, s, mods, ev);
        } else if (p.vy < 0) {
          p.y = s.y + s.h; p.vy = 0; ev.bonk = true;
        }
      }
      if (p.y + p.h > CFG.WORLD_H) { p.y = CFG.WORLD_H - p.h; land(p, world.floor, mods, ev); }
    } else {
      // 발판 끝에서 걸어 나가면 그대로 떨어짐
      let support=null;
      const cx=p.x+p.w/2;
      if(plat?.slope){
        if(onSlope(plat,cx)){p.y=slopeY(plat,cx)-p.h;support=plat;}
        else{p.y=slopeY(plat,cx)-p.h;}
      }
      const foot={x:p.x,y:p.y+p.h,w:p.w,h:2};
      if(!support){
        if(p.y+p.h>=CFG.WORLD_H-.5)support=world.floor;
        else for(const s of near)if(s.solid&&!s.slope&&overlap(foot,s)){support=s;break;}
      }
      if (!support) { p.onGround = false; p.ground = null; p.vy = 0; p.charging = false; p.airT = 0; }
      else if (support !== p.ground) {p.ground=support;p.y=support.slope?slopeY(support,cx)-p.h:support.y-p.h;if(!support.slope)p.vx*=frictionOf(support.surface||support.type,mods)?.land||0;}
      else p.y=(support.slope?slopeY(support,cx):support.y)-p.h;   // 움직이는 발판 높이 맞추기
    }

    // ---- 톱니(작은 반동) · 물기둥(위로 밀림) ----
    if (world.bumpers) for (const g of world.bumpers) {
      if (Math.abs(g.y - p.y) > 200) continue;
      const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      const dx = cx - g.x, dy = cy - g.y, d = Math.hypot(dx, dy);
      if (d < g.r + p.w / 2) {
        const nx = dx / (d || 1), ny = dy / (d || 1);
        p.x += nx * (g.r + p.w / 2 - d + 1); p.y += ny * (g.r + p.w / 2 - d + 1);
        p.vx = nx * 4.5; p.vy = Math.min(-3, ny * 4.5);
        p.onGround = false; p.ground = null; p.charging = false; ev.gear = true;
      }
    }
    if (world.waterAt) {
      const wc = world.waterAt(p, t);
      if (wc) {
        const side = (p.x + p.w / 2) < (wc.x + wc.w / 2) ? -1 : 1;   // 위로 + 옆으로 밀림
        p.vy = Math.min(p.vy, -9); p.vx = Math.max(-5, Math.min(5, p.vx + side * 1.6));
        p.onGround = false; p.ground = null; p.charging = false; ev.water = true;
      }
    }

    // ---- 애니메이션 상태 (그래픽 6상태: idle walk charge jump fall land) ----
    if (p.onGround) {
      if (ev.landed) p.landT = 8;
      if (p.landT > 0) { p.landT--; p.anim = "land"; }
      else p.anim = p.charging ? "charge" : Math.abs(p.vx) > 0.3 ? "walk" : "idle";
    } else p.anim = p.vy < 0 ? "jump" : "fall";
    ev.wasGround = wasGround;
    return ev;
  }

  function bounceX(p,ev,wall,mods){
    if(p.onGround){p.vx=0;return;}
    const strong=wall?.rebound&&!p.reboundUsed&&!mods?.disableRebound&&Math.abs(p.vx)>.7;
    p.vx=-p.vx*(strong?(wall.rebound.factor||.88):CFG.WALL_BOUNCE);ev.wall=true;
    if(strong){p.reboundUsed=true;p.vy=Math.min(p.vy,-(wall.rebound.lift||8.2));ev.rebound=wall.id;}
  }

  function land(p, s, mods, ev) {
    p.vy=0;p.onGround=true;p.ground=s;p.charging=false;p.reboundUsed=false;
    const slippery = frictionOf(s.surface||s.type, mods);
    if (slippery) p.vx *= slippery.land;
    else p.vx = 0;
    ev.landed = { plat: s, fromY: p.lastLandY, y: p.y + p.h };
    p.lastLandY = p.y + p.h;
  }

  // 점프 결과 미리 계산 (연습 모드 궤적 안내 · 맵 검사기)
  function simulate(world, sx, sy, dir, k, maxFrames, opt) {
    opt = opt || {};
    const p = newPlayer(sx, sy);
    p.onGround = false; p.skipG = true; p.airT = -1; p.vy = -(CFG.JV_MIN + k * (CFG.JV_MAX - CFG.JV_MIN)) * (opt.heavy || 1);
    p.vx = dir * (CFG.JH_MIN + k * (CFG.JH_MAX - CFG.JH_MIN)) * (opt.headwind || 1);
    const path=[],rebounds=[],frames=[];
    const w2 = { near: world.near.bind(world), floor: world.floor, windAt: opt.wind ? world.windAt : null, bumpers: opt.bumpers ? world.bumpers : null };
    for (let i = 0; i < (maxFrames || 240); i++) {
      const ev=step(p,{},w2,{...(opt.mods||{}),disableRebound:!!opt.disableRebound},opt.t||0);
      if(ev.rebound)rebounds.push(ev.rebound);
      if(opt.path){path.push([p.x+p.w/2,p.y+p.h]);frames.push({x:p.x+p.w/2,y:p.y+p.h,vx:p.vx,vy:p.vy,rebounds:rebounds.length});}
      if(ev.landed)return {plat:ev.landed.plat,x:p.x,y:p.y,vx:p.vx,path,rebounds,frames};
    }
    return {plat:null,x:p.x,y:p.y,vx:p.vx,path,rebounds,frames};
  }

  return {newPlayer,step,simulate,overlap,frictionOf,slopeY};
})();
