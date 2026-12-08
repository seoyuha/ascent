#!/usr/bin/env node
/* =========================================================
   맵 만들기 + 자동 검사 (개발용)  —  node tools/genmap.js [seed]
   - 8개 지역의 발판을 아래에서 위로 이어 붙이고
   - 이어지는 발판마다 실제 점프 물리로 "갈 수 있는지" 직접 시뮬레이션해서 확인
   - 결과를 js/world-data.js 로 저장
   ========================================================= */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
const ctx = { console, Math, Map, Set, Object, Array, JSON };
vm.createContext(ctx);
for (const f of ["js/config.js", "js/physics.js", "js/world.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const CFG = vm.runInContext("CFG", ctx), Physics = vm.runInContext("Physics", ctx), REGIONS = vm.runInContext("REGIONS", ctx);

const SEED = +(process.argv[2] || 20261207);
let s = SEED >>> 0;
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const R = (a, b) => a + rnd() * (b - a);
const RI = (a, b) => Math.floor(R(a, b + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];

const PW = CFG.PLAYER_W, PH = CFG.PLAYER_H, WW = CFG.W, WH = CFG.WORLD_H, M = CFG.PX_PER_M;
const NEED = [8, 7, 6, 5, 5, 5, 4, 4]; // 지역별로 성공하는 점프 방법이 최소 몇 가지는 있어야 함 (너무 정밀한 점프 방지)
const RP = [ // 지역별 난이도: 폭, 높이 차, 최대 가로 간격
  { w: [60, 122], dy: [46, 84], gap: 102 },
  { w: [50, 104], dy: [48, 88], gap: 110 },
  { w: [46, 94], dy: [48, 92], gap: 115 },
  { w: [44, 88], dy: [46, 92], gap: 115 },
  { w: [44, 84], dy: [48, 92], gap: 105 },
  { w: [43, 84], dy: [48, 94], gap: 112 },
  { w: [40, 80], dy: [49, 96], gap: 118 },
  { w: [40, 86], dy: [49, 96], gap: 118 },
];
const regionOfY = (y) => { const m = (WH - y) / M; for (let i = REGIONS.length - 1; i >= 0; i--) if (m >= REGIONS[i].from) return i; return 0; };
const regionBottom = (r) => WH - REGIONS[r].from * M, regionTop = (r) => WH - REGIONS[r].to * M;

// ---------- 시뮬레이션용 세계 ----------
const BUCKET = 270;
const G = { plats: [], buckets: new Map(), bumpers: [], floor: { x: -100, y: WH, w: WW + 200, h: 200, type: "stone", solid: true, id: "floor" } };
function bucketAdd(p) { const b0 = Math.floor((p.y - 200) / BUCKET), b1 = Math.floor((p.y + p.h + 200) / BUCKET); for (let b = b0; b <= b1; b++) { if (!G.buckets.has(b)) G.buckets.set(b, []); G.buckets.get(b).push(p); } }
function bucketDel(p) { for (const a of G.buckets.values()) { const i = a.indexOf(p); if (i >= 0) a.splice(i, 1); } }
G.near = (y0, y1) => { const out = []; for (let b = Math.floor(y0 / BUCKET); b <= Math.floor(y1 / BUCKET); b++) { const a = G.buckets.get(b); if (a) for (const p of a) if (!out.includes(p)) out.push(p); } return out; };
bucketAdd(G.floor);
function addPlat(p) { p.solid = true; G.plats.push(p); bucketAdd(p); return p; }
function delPlat(p) { G.plats.splice(G.plats.indexOf(p), 1); bucketDel(p); }

// from 에서 to 로 뛸 수 있는가 (출발 위치 5곳 × 방향 3 × 충전 17단계)
function reach(from, to, opt) {
  const xs = [];
  const x0 = Math.max(0, from.x), x1 = Math.min(WW - PW, from.x + from.w - PW);
  for (let i = 0; i <= 4; i++) xs.push(x0 + (x1 - x0) * i / 4);
  let n = 0;
  for (const dir of [1, -1, 0]) for (let ki = 0; ki <= 16; ki++) for (const sx of xs) {
    const r = Physics.simulate(G, sx, from.y - PH, dir, ki / 16, 300, opt);
    if (r.plat === to) { n++; if (!(opt && opt.count) && n >= ((opt && opt.need) || 1)) return n; }
  }
  return n;
}

// 보통 점프로는 need 가지 이상, 벌칙(역풍 −10%)+방해(무게 −10%)가 걸려도 최소 1가지는 갈 수 있어야 함 (갇힘 방지)
function okLink(from, to, need, bumpers) {
  if (reach(from, to, { need, bumpers }) < need) return false;
  return reach(from, to, { need: 1, bumpers, headwind: 0.9, heavy: 0.9 }) >= 1;
}
function clear(c, pad) {
  pad = pad || 0;
  const box = { x: c.x - 14 - (c.move ? c.move.range : 0) - pad, y: c.y - PH - 26 - pad, w: c.w + 28 + (c.move ? c.move.range * 2 : 0) + pad * 2, h: c.h + PH + 52 + pad * 2 };
  for (const p of G.near(box.y - 50, box.y + box.h + 50)) {
    if (p === G.floor) { if (box.y + box.h > WH) return false; continue; }
    const pb = { x: p.x - (p.move ? p.move.range : 0), y: p.y, w: p.w + (p.move ? p.move.range * 2 : 0), h: p.h };
    if (Physics.overlap(box, pb)) return false;
  }
  return true;
}

// ---------- 1) 정상까지 이어지는 주 경로 ----------
const main = [G.floor];
const safeMade = new Set(), secretTry = new Set();
let fails = 0;
while (true) {
  const cur = main[main.length - 1];
  const r = regionOfY(cur.y - 60);
  const P = RP[r];
  const isLast = cur.y < 60 + 200 + 40;
  const fracInRegion = (regionBottom(r) - cur.y) / (regionBottom(r) - regionTop(r));
  let wantSafe = null;
  for (const f of [0.28, 0.68]) if (fracInRegion >= f - 0.12 && !safeMade.has(r + ":" + f)) { wantSafe = f; break; }
  const wantSecret = fracInRegion > 0.3 && fracInRegion < 0.85 && !secretTry.has(r) && r !== 7 || (r === 7 && fracInRegion > 0.2 && fracInRegion < 0.6 && !secretTry.has(r));

  let placed = null;
  for (let tries = 0; tries < 120 && !placed; tries++) {
    let w, dy, x;
    if (isLast) { w = 200; dy = cur.y - 60; x = R(0, WW - w); }
    else {
      w = wantSafe ? 154 : (main.length < 4 ? R(100,155) : R(P.w[0], P.w[1]));
      dy = R(P.dy[0], P.dy[1]) * (tries > 60 ? 0.8 : 1);
      if (wantSecret && tries < 60) x = rnd() < 0.5 ? 0 : WW - w;
      else {
        const spaceL = cur.x, spaceR = WW - (cur.x + cur.w);
        let dir = rnd() < (spaceR / (spaceL + spaceR + 1)) ? 1 : -1;
        // Short zig-zag chains: preferentially reverse the last horizontal jump; retain fallback paths.
        if (main.length > 2 && tries < 80 && rnd() < (r===1||r===4||r===6?.97:.82)) {
          const prev = main[main.length - 2];
          dir = (cur.x + cur.w/2 > prev.x + prev.w/2) ? -1 : 1;
          if ((dir > 0 && spaceR < 75) || (dir < 0 && spaceL < 75)) dir *= -1;
        }
        if (cur === G.floor) dir = rnd() < 0.5 ? 1 : -1;
        const gap = R(r===0?22:28, P.gap);
        x = cur === G.floor ? R(0, WW - w) : dir > 0 ? cur.x + cur.w + gap : cur.x - gap - w;
        if (x < 0 || x + w > WW) x = cur === G.floor ? R(0, WW - w) : (dir > 0 ? cur.x - gap - w : cur.x + cur.w + gap);
        x = Math.max(0, Math.min(WW - w, x));
      }
    }
    const y = Math.round(cur.y - dy);
    const reg = regionOfY(y);
    let type = "stone";
    const RK = REGIONS[reg].key;
    if (RK === "sewer") type = rnd() < 0.45 ? "wet" : "stone";
    if (RK === "ruins") type = "metal";
    if (RK === "ice") type = rnd() < 0.5 ? "ice" : rnd() < 0.5 ? "snow" : "stone";
    if (RK === "swamp") type = rnd() < 0.5 ? "swamp" : "stone";
    if (RK === "cloud") type = "cloud";
    if (RK === "summit") type = rnd() < 0.3 ? "ice" : "stone";
    if (wantSafe && (type === "ice" || type === "wet" || type === "swamp")) type = "stone";
    const c = { x: Math.round(x), y, w: Math.round(w), h: 36, type, region: reg, main: true };
    if (RK === "ruins" && !wantSafe && rnd() < 0.35 && !isLast) c.move = { range: RI(40, 80), speed: +R(0.7, 1.3).toFixed(2), phase: +R(0, 6).toFixed(2) };
    if (c.move && (c.x - c.move.range < 0 || c.x + c.w + c.move.range > WW)) delete c.move;
    if (isLast) { c.goal = true; c.type = "gold"; c.h = 36; }
    if (wantSafe) { c.safe = true; c.safeKey = r + ":" + wantSafe; }
    if (!clear(c)) continue;
    addPlat(c);
    // 새 발판이 갈 수 있고, 이전 연결(두 단계 전까지)도 막지 않아야 함
    const need = isLast ? 3 : NEED[reg];
    let ok = okLink(cur, c, need);
    for (let k = 1; ok && k <= 2 && main.length - k >= 1; k++) ok = okLink(main[main.length - 1 - k], main[main.length - k], NEED[main[main.length - k].region]);
    if (!ok) { delPlat(c); continue; }
    placed = c;
  }
  if (!placed) { // 막혔으면 한 칸 되돌아가서 다시
    fails++;
    if (fails > 400) throw new Error("맵 생성 실패");
    const back = main.pop(); if (back === G.floor) throw new Error("처음부터 막힘");
    delPlat(back);
    if (back.safeKey) safeMade.delete(back.safeKey);
    continue;
  }
  main.push(placed);
  if (wantSafe) safeMade.add(r + ":" + wantSafe);
  if (placed.x <= 2 || placed.x + placed.w >= WW - 2) secretTry.add(placed.region);
  if (placed.goal) break;
}
console.log("주 경로 발판", main.length - 1, "개, 되돌아가기", fails, "번");

// ---------- 2) 지역별 특수 장치 ----------
const bumpers = [], water = [], winds = [], items = [], secrets = [];
// Fixed side obstacles at height-route choke points. Each accepted block is checked against nearby jumps.
const barrierTypes = ["root","masonry","wall","metal","crystal","root","rune","rune"];
let barriers = 0;
for (let r=0;r<8;r++) {
  const route=main.filter(p=>p.region===r && p!==G.floor && !p.goal && !p.safe && !p.move);
  for (let n=0,tries=0;n<6 && tries<250;tries++) {
    const target=route[RI(2,Math.max(2,route.length-2))]; if(!target) continue;
    const w=RI(28,48), h=RI(65,130), cx=target.x+target.w/2;
    const x=Math.round(Math.max(0,Math.min(WW-w,cx+(rnd()<.5?-1:1)*RI(95,175)-w/2)));
    const c={x,y:target.y+RI(-95,10),w,h,type:"stone",region:r,barrier:barrierTypes[r]};
    const body={x:c.x-8,y:c.y-8,w:c.w+16,h:c.h+16};
    if(G.near(c.y-100,c.y+h+100).some(p=>Physics.overlap(body,{x:p.x-5,y:p.y-35,w:p.w+10,h:p.h+35})))continue;
    addPlat(c); let ok=true;
    for(let i=1;ok&&i<main.length;i++) if(Math.abs(main[i].y-c.y)<350) ok=okLink(main[i-1],main[i],main[i].goal?3:NEED[main[i].region],true);
    if(!ok){delPlat(c);continue;} n++;barriers++;
  }
}
console.log("고정 장애 벽",barriers,"개");
// 톱니 (기계 폐허): 발판 아래 모서리. 경로를 막으면 뺌
for (let i = 1; i < main.length; i++) {
  const p = main[i]; if (REGIONS[p.region].key !== "ruins" || p.move || p.safe || rnd() > 0.45) continue;
  const g = { kind:"gear", x: rnd() < 0.5 ? p.x + 6 : p.x + p.w - 6, y: p.y + p.h + 12, r: 13 };
  G.bumpers.push(g);
  let ok = true;
  for (let k = Math.max(1, i - 2); ok && k <= Math.min(main.length - 1, i + 2); k++) ok = okLink(main[k - 1], main[k], NEED[main[k].region], true);
  if (ok) bumpers.push(g); else G.bumpers.pop();
}
// More fixed round obstacles: a regional kind with same tested nonlethal bounce physics.
const regionalKinds=["root","bubble","gust","gear","crystal","bog","orb","rune"];
for(let r=0;r<8;r++){
 if(r===3) continue;
 let n=0;
 for(let tries=0; n<4 && tries<100; tries++){
  const pool=main.filter(p=>p.region===r&&!p.safe&&!p.goal&&!p.move&&p!==G.floor);
  const p=pick(pool.slice(3)); if(!p)continue;
  const g={kind:regionalKinds[r],x:Math.round(Math.max(22,Math.min(WW-22,p.x+p.w/2+(rnd()<.5?-1:1)*RI(65,120)))),y:p.y+RI(35,72),r:RI(11,16)};
  if(bumpers.some(o=>Math.hypot(o.x-g.x,o.y-g.y)<100)||G.near(g.y-50,g.y+50).some(q=>Physics.overlap({x:g.x-g.r-10,y:g.y-g.r-6,w:g.r*2+20,h:g.r*2+12},{x:q.x,y:q.y-24,w:q.w,h:q.h+24})))continue;
  G.bumpers.push(g);let ok=true;
  for(let i=1;ok&&i<main.length;i++)if(Math.abs(main[i].y-g.y)<300)ok=okLink(main[i-1],main[i],main[i].goal?3:NEED[main[i].region],true);
  if(ok){bumpers.push(g);n++;}else G.bumpers.pop();
 }
}
G.bumpers = bumpers;
// 강풍 (바람의 성벽, 정상)
winds.push({ y0: regionTop(2), y1: regionBottom(2), dir: 1, power: 0.045, period: 4, phase: 0 });
winds.push({ y0: regionTop(7), y1: regionBottom(7) - 400, dir: -1, power: 0.035, period: 4, phase: 2 });
// 물기둥 (하수도)
for (let n = 0, tries = 0; n < 4 && tries < 400; tries++) {
  const c = { x: RI(20, WW - 60), w: 40, y0: RI(regionTop(1) + 200, regionBottom(1) - 600) };
  c.y1 = c.y0 + 360; c.period = 4; c.phase = +R(0, 4).toFixed(2);
  const box = { x: c.x - 10, y: c.y0, w: c.w + 20, h: c.y1 - c.y0 };
  if (G.near(c.y0, c.y1).some((p) => p !== G.floor && Physics.overlap(box, { x: p.x, y: p.y - PH, w: p.w, h: p.h + PH }))) continue;
  if (water.some((o) => Math.abs(o.y0 - c.y0) < 500)) continue;
  // 물기둥이 솟을 때 주 경로 점프를 가로막지 않는지: 기둥을 벽으로 놓고 검사
  const wall = addPlat({ x: c.x, y: c.y0, w: c.w, h: c.y1 - c.y0, type: "water", region: 1 });
  let ok = true;
  for (let i = 1; ok && i < main.length; i++) if (main[i].y > c.y0 - 300 && main[i].y < c.y1 + 300) ok = okLink(main[i - 1], main[i], NEED[main[i].region]);
  delPlat(wall);
  if (!ok) continue;
  water.push(c); n++;
}

// ---------- 3) 완충 발판 (떨어질 때 받쳐 주는 곁가지 발판) ----------
let buffers = 0;
for (let r = 0; r < 8; r++) {
  for (let n = 0, tries = 0; n < 5 && tries < 80; tries++) {
    const w = RI(50, 105);
    const forceWall = n < 2 && tries < 50;
    const c = { x: forceWall ? (rnd() < 0.5 ? 0 : WW - w) : RI(0, WW - w), y: RI(regionTop(r) + 150, regionBottom(r) - 120), w, h: 36, type: REGIONS[r].key === "cloud" ? "cloud" : REGIONS[r].key === "ruins" ? "metal" : "stone", region: r, buffer: true };
    if (!clear(c, 20)) continue;
    addPlat(c);
    let ok = true;
    for (let i = 1; ok && i < main.length; i++) if (Math.abs(main[i].y - c.y) < 360) ok = okLink(main[i - 1], main[i], main[i].goal ? 3 : NEED[main[i].region], true);
    if (!ok) { delPlat(c); continue; }
    n++; buffers++;
  }
}
console.log("완충 발판", buffers, "개");

// ---------- 4) 비밀 통로 · 수집품 ----------
for (let r = 0; r < 8; r++) {
  const wallPlats = main.concat(G.plats.filter((p) => p.buffer)).filter((p) => p.region === r && !p.goal && !p.move && !p.safe && (p.x <= 2 || p.x + p.w >= WW - 2));
  wallPlats.slice(0, 3).forEach((p, i) => {
    const left = p.x <= 2;
    secrets.push({ id: `s${r}_${i}`, region: r, x: left ? 0 : WW - 54, y: p.y - 78, w: 54, h: 78, side: left ? "left" : "right" });
  });
  const pool = main.filter((p) => p.region === r && !p.safe && !p.goal && p !== G.floor);
  for (let i = 0; i < 3 && pool.length; i++) {
    const p = pool.splice(RI(0, pool.length - 1), 1)[0];
    items.push({ id: `c${r}_${i}`, type: "coin", region: r, x: Math.round(p.x + p.w / 2), y: p.y - 22, on: p.id });
  }
  const bufs = G.plats.filter((p) => p.buffer && p.region === r);
  const host = bufs.length ? pick(bufs) : pick(main.filter((p) => p.region === r && !p.goal));
  if (r === 7) { // 정복 왕관은 정상 표식 옆
    const gp = main[main.length - 1];
    items.push({ id: `i7`, type: "crown", region: 7, x: gp.x + gp.w - 30, y: gp.y - 24 });
  } else items.push({ id: `i${r}`, type: REGIONS[r].item, region: r, x: Math.round(host.x + host.w / 2), y: host.y - 24 });
}
console.log("지역별 비밀 통로", [0,1,2,3,4,5,6,7].map(r=>secrets.filter(x=>x.region===r).length).join(","), "총", secrets.length, "곳, 수집품", items.length, "개");

// ---------- 5) 최종 검사: 바닥부터 정상까지 모든 연결 ----------
let bad = 0;
const counts = [];
for (let i = 1; i < main.length; i++) {
  const n = reach(main[i - 1], main[i], { bumpers: true, count: true });
  counts.push(n);
  const nd = main[i].goal ? 3 : NEED[main[i].region];
  const hard = reach(main[i - 1], main[i], { bumpers: true, headwind: 0.9, heavy: 0.9 });
  if (n < nd || !hard) { bad++; console.log("✗ 너무 어렵거나 끊김", i, main[i].y, n); }
}
const hardest = counts.map((n, i) => [n, i + 1]).sort((a, b) => a[0] - b[0]).slice(0, 5);
console.log(bad ? `✗ 끊긴 연결 ${bad}곳` : "✓ 모든 연결 검사 통과", "| 가장 어려운 점프(성공 경우의 수):", hardest.map((h) => h[0]).join(", "));
if (bad) process.exit(1);

// ---------- 저장 ----------
let id = 0;
const out = G.plats.map((p) => {
  const o = { id: "p" + (id++), x: p.x, y: p.y, w: p.w, h: p.h, type: p.type, region: p.region };
  for (const k of ["main", "safe", "goal", "buffer", "move", "barrier"]) if (p[k]) o[k] = p[k];
  p._id = o.id; return o;
});
items.forEach((it) => { delete it.on; });
const data = { version: CFG.MAP_VERSION, seed: SEED, platforms: out, bumpers, water, winds, items, secrets };
const js = `/* 자동 생성 맵 — node tools/genmap.js ${SEED} (직접 고치지 말고 다시 생성하세요) */\nwindow.WORLD_DATA = ${JSON.stringify(data)};\n`;
fs.writeFileSync(path.join(ROOT, "js/world-data.js"), js);
const safes = main.filter((p) => p.safe).length;
console.log(`저장: js/world-data.js  (발판 ${out.length}개, 안전 발판 ${safes}개, 톱니 ${bumpers.length}, 물기둥 ${water.length})`);

