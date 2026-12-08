/* =========================================================
   world.js — 끊기지 않는 수직 세계 (설계서 6·7쪽)
   맵 배치는 js/world-data.js (tools/genmap.js 로 만들고 모든 점프를 자동 검사)
   ========================================================= */
"use strict";
const REGIONS = [
  { key: "forest", name: "숲의 절벽",   en: "Forest Cliffs",    from: 0,   to: 100, sky: ["#1d2a24", "#2b3d2f"], tile: "#5b7a45", edge: "#9cc46b", item: "coin",   itemName: "은화",       learn: "기본 어휘",  types: ["en2ko", "ko2en", "pic2en"] },
  { key: "sewer",  name: "버려진 하수도", en: "Old Sewers",      from: 100, to: 200, sky: ["#141d24", "#1f2d36"], tile: "#4a5a5e", edge: "#7fc8c2", item: "map",      itemName: "비밀 지도",   learn: "문장 완성",  types: ["blank"] },
  { key: "wall",   name: "바람의 성벽",  en: "Wind Ramparts",    from: 200, to: 300, sky: ["#1f1c2c", "#33304a"], tile: "#7a6a58", edge: "#d6c29a", item: "cape",     itemName: "망토",       learn: "대화 응답",  types: ["talk"] },
  { key: "ruins",  name: "기계 폐허",   en: "Gear Ruins",       from: 300, to: 400, sky: ["#251a19", "#3c2722"], tile: "#7a3f34", edge: "#e07a5f", item: "key",      itemName: "고대 열쇠",   learn: "어순",      types: ["order"] },
  { key: "ice",    name: "얼음 첨벽",   en: "Ice Spires",       from: 400, to: 500, sky: ["#131c2e", "#1f3150"], tile: "#4f74a8", edge: "#bfe3ff", item: "boots",    itemName: "안정 부츠",   learn: "혼합 문제",  types: ["en2ko", "ko2en", "blank", "talk"] },
  { key: "swamp",  name: "안개의 늪",   en: "Misty Marsh",      from: 500, to: 600, sky: ["#1a1f1a", "#2c332a"], tile: "#4d5e3a", edge: "#a7b88a", item: "mushroom", itemName: "신비 버섯",   learn: "문장 이해",  types: ["sent2ko"] },
  { key: "cloud",  name: "구름 유적",   en: "Cloud Ruins",      from: 600, to: 700, sky: ["#2a2f4a", "#4a5280"], tile: "#c9cde6", edge: "#ffffff", item: "crystal",  itemName: "희귀 수정",   learn: "짧은 지문",  types: ["sent2ko", "talk"] },
  { key: "summit", name: "정상의 성소",  en: "Summit Sanctum",   from: 700, to: 800, sky: ["#0d0c1a", "#24203d"], tile: "#5a4f7a", edge: "#f2c14e", item: "crown",    itemName: "정복 왕관",   learn: "종합 복습",  types: ["en2ko", "ko2en", "blank", "talk", "order", "sent2ko"] },
];

const World = (() => {
  const BUCKET = 270;
  const W = {
    platforms: [], buckets: new Map(), moving: [], fragile:[], crumble:[], scenarios:[], bumpers: [], water: [], winds: [],
    items: [], secrets: [], safes: [], main: [], goal: null, floor: null, structures: [], climbLessons: [], geometricRoutes: [], complexRegions: [], byId: new Map(),
  };

  function add(p) {
    W.platforms.push(p);
    const vr=p.rangeY||0; const b0 = Math.floor((p.y - vr - 200) / BUCKET), b1 = Math.floor((p.y + p.h + vr + 200) / BUCKET);
    for (let b = b0; b <= b1; b++) { if (!W.buckets.has(b)) W.buckets.set(b, []); W.buckets.get(b).push(p); }
  }

  W.near = function (y0, y1) {
    const out = [];
    const b0 = Math.floor(y0 / BUCKET), b1 = Math.floor(y1 / BUCKET);
    for (let b = b0; b <= b1; b++) { const a = W.buckets.get(b); if (a) for (const p of a) if (!out.includes(p)) out.push(p); }
    return out;
  };

  W.regionAt = function (y) {
    const m = (CFG.WORLD_H - y) / CFG.PX_PER_M;
    for (let i = REGIONS.length - 1; i >= 0; i--) if (m >= REGIONS[i].from) return i;
    return 0;
  };
  W.heightM = (feetY) => Math.max(0, Math.floor((CFG.WORLD_H - feetY) / CFG.PX_PER_M));

  // 강풍: 방향 화살표, 4초마다 방향이 바뀜
  W.windAt = function (x, y, t) {
    for (const z of W.winds) {
      if (y < z.y0 || y > z.y1) continue;
      const phase = Math.floor((t + z.phase) / z.period) % 2;
      const u=((t+z.phase)%z.period+z.period)%z.period; if(u<.45||u>z.period-.3)return 0; return (phase ? -1 : 1) * z.dir * z.power;
    }
    return 0;
  };
  W.windState = function (y, t) {
    for (const z of W.winds) {
      if (y < z.y0 - 300 || y > z.y1 + 300) continue;
      const phase = Math.floor((t + z.phase) / z.period) % 2;
      const left = z.period - ((t + z.phase) % z.period);
      const u=((t+z.phase)%z.period+z.period)%z.period; return {dir:u<.45||u>z.period-.3?0:(phase?-1:1)*z.dir,left,zone:z};
    }
    return null;
  };

  // 물기둥: 2초 예고 → 1초 솟음 (주기 4초)
  W.waterPhase = function (c, t) {
    const u = ((t + c.phase) % c.period);
    if (u < c.period - 3) return { s: "idle" };
    if (u < c.period - 1) return { s: "warn", k: (u - (c.period - 3)) / 2 };
    return { s: "up", k: (u - (c.period - 1)) };
  };
  W.waterAt = function (p, t) {
    for (const c of W.water) {
      if (p.x + p.w < c.x || p.x > c.x + c.w) continue;
      if (p.y + p.h < c.y0 || p.y > c.y1) continue;
      if (W.waterPhase(c, t).s === "up") return c;
    }
    return null;
  };

  // 움직이는 발판 위치 갱신 (매 프레임)
  W.update = function (t,actor=null) {
    if(W.lastT!=null&&t<W.lastT-.04){for(const f of W.crumble){f.breakAt=null;f.rebuildAt=null;f.crumblePhase="ready";f.solid=true}}
    W.lastT=t;
    for(const f of W.crumble){
      const touch=actor?.onGround&&actor.ground===f;
      if(f.crumblePhase==="off"){
        if(t>=f.rebuildAt&&!(actor&&Physics.overlap(actor,f))){f.solid=true;f.crumblePhase="ready";f.breakAt=null;f.rebuildAt=null;}
      }else{
        if(touch&&f.breakAt==null)f.breakAt=t+f.crumble.delay;
        if(f.breakAt!=null){
          f.crumblePhase=f.breakAt-t<.55?"warn":"armed";
          if(t>=f.breakAt){f.solid=false;f.crumblePhase="off";f.rebuildAt=t+f.crumble.rebuild;}
        }
      }
    }
    for(const f of W.fragile){
      const u=((t+f.fragile.phase)%f.fragile.period+f.fragile.period)%f.fragile.period;
      f.fragilePhase=u<3.5?"on":u<4.6?"warn":"off";f.solid=f.fragilePhase!=="off";
    }
    for(const it of W.items)if(it.roam){it.x=it.baseX+Math.sin(t*1.25+it.roam.phase)*it.roam.range;it.y=it.baseY+Math.sin(t*2.2+it.roam.phase)*8;}
    for (const m of W.moving) {
      const a=(t+m.phase)*m.speed;
      const nx=m.baseX+Math.sin(a)*m.range;
      const ny=m.baseY+Math.sin(a)*m.rangeY;
      m.dx=nx-m.x;m.dy=ny-m.y;m.x=nx;m.y=ny;
    }
    for(const it of W.items)if(it.carrierId){const p=W.byId.get(it.carrierId);if(p){it.x=p.x+it.carrierOffset;it.y=p.y+(it.carrierOffsetY!=null?it.carrierOffsetY:it.baseY-p.baseY);}}
  };

  W.load = function (data) {
    W.floor = { x: -100, y: CFG.WORLD_H, w: CFG.W + 200, h: 200, type: "stone", solid: true, id: "floor", region: 0 };
    add(W.floor);
    data.platforms.forEach((d, i) => {
      const p = Object.assign({ solid: true, h: 36, dx: 0 }, d);
      p.id = d.id || "p" + i;
      if(p.fragile) W.fragile.push(p); if(p.crumble){p.crumblePhase="ready";p.breakAt=null;p.rebuildAt=null;W.crumble.push(p);}
      if (p.move) { p.baseX=p.x;p.baseY=p.y;p.range=p.move.axis==="y"?0:(p.move.range||0);p.rangeY=p.move.rangeY|| (p.move.axis==="y"?p.move.range||0:0);p.speed=p.move.speed;p.phase=p.move.phase||0;p.dy=0;W.moving.push(p); }
      add(p);
      if (p.main) W.main.push(p);
      if (p.safe) W.safes.push(p);
      if (p.goal) W.goal = p;
    });
    W.scenarios=data.scenarios||[];W.structures=data.structures||[];W.climbLessons=data.climbLessons||[];W.geometricRoutes=data.geometricRoutes||[];W.complexRegions=data.complexRegions||[];W.byId=new Map(W.platforms.map(p=>[p.id,p]));
    W.bumpers = data.bumpers || [];
    W.water = data.water || [];
    W.winds = data.winds || [];
    W.items = (data.items || []).map(it=>Object.assign({},it,{baseX:it.x,baseY:it.y}));
    W.secrets = data.secrets || [];
    W.main.sort((a, b) => b.y - a.y);
    W.safes.sort((a, b) => b.y - a.y);
    W.safes.forEach((s, i) => { s.safeNo = i + 1; });
    // 움직이는 발판은 여러 칸에 걸칠 수 있게 넓은 범위 버킷에도 넣어 둠
    return W;
  };

  return W;
})();



