/* =========================================================
   art.js — 그래픽 넣는 곳
   ─────────────────────────────────────────────────────────
   assets/art/ 폴더에 아래 이름으로 PNG를 넣기만 하면 자동으로 바뀌어요.
   파일이 없으면 지금처럼 단순한 도형(임시 그림)으로 그려요.

   · 캐릭터  : 18×24 px 한 칸, 여러 칸이면 가로로 이어 붙인 한 장 (예: 4칸 = 72×24)
               player_idle.png  player_walk.png  player_charge.png
               player_jump.png  player_fall.png  player_land.png
   · 발판    : 18×18 px 한 칸 (가로로 반복해서 깔아요)
               tile_<지역>.png   지역 = forest sewer wall ruins ice swamp cloud summit
               tile_ice.png tile_snow.png tile_wet.png tile_swamp.png
               tile_metal.png tile_cloud.png tile_gold.png   ← 특수 지형은 지역보다 먼저 써요
   · 배경    : bg_<지역>.png (가로 960 이상 권장, 세로로 반복)
   · 아이템  : item_coin.png item_map.png item_cape.png item_key.png item_boots.png
               item_mushroom.png item_crystal.png item_crown.png item_feather.png  (18×18)
   · 기타    : goal.png(정상 표식) gear.png(톱니) lantern.png(안전 발판 등불) secret.png(비밀 벽)
   모두 정수 배율(2배)로 또렷하게 확대해서 그려요 (Nearest Neighbor).
   ========================================================= */
"use strict";
const Art = (() => {
  const DIR = "assets/art/";
  const NAMES = [
    "player_idle", "player_walk", "player_charge", "player_jump", "player_fall", "player_land",
    ...REGIONS.map((r) => "tile_" + r.key), ...REGIONS.map((r) => "wall_" + r.key), ...REGIONS.map((r,i) => "detail_" + i), "tile_ice", "tile_snow", "tile_wet", "tile_swamp", "tile_metal", "tile_cloud", "tile_gold",
    ...REGIONS.map((r) => "bg_" + r.key),
    "item_glimmer", "item_coin", "item_map", "item_cape", "item_key", "item_boots", "item_mushroom", "item_crystal", "item_crown", "item_feather",
    "goal", "gear", "lantern", "secret",
    "../effects/wind_left", "../effects/wind_right", "../effects/mist_wisp",
  ];
  const img = {};
  const S = CFG.PIXEL;

  function load() {
    return Promise.all(NAMES.map((n) => new Promise((res) => {
      const im = new Image();
      im.onload = () => { img[n.replace("../effects/", "fx_")] = im; res(); };
      im.onerror = () => res();
      im.src = DIR + n + ".png";
    })));
  }
  const has = (n) => !!img[n];

  // ---------- 색 (어두운 도트 팔레트, 설계서 13쪽) ----------
  const PAL = {
    night: "#16131f", moss: "#5b7a45", ice: "#7fb6e8", ruin: "#b0503c", goal: "#f2c14e",
    stone: "#6b6672", wet: "#3f6e70", snow: "#e6eef7", swamp: "#4d5a33", metal: "#8a4a3c", cloud: "#dfe3f5", gold: "#f2c14e",
  };
  const TYPE_EDGE = { ice: "#cfeaff", snow: "#ffffff", wet: "#7fe0d8", swamp: "#b5c77a", metal: "#ff9a7a", cloud: "#ffffff", gold: "#fff2b0" };

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r * k))); g = Math.max(0, Math.min(255, Math.round(g * k))); b = Math.max(0, Math.min(255, Math.round(b * k)));
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  function mix(a, b, k) {
    const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
    const c = (s) => Math.round(((A >> s) & 255) * (1 - k) + ((B >> s) & 255) * k);
    return "#" + ((1 << 24) + (c(16) << 16) + (c(8) << 8) + c(0)).toString(16).slice(1);
  }

  // ---------- 배경 ----------
  function background(g, camY, t, opt) {
    const midY = camY + CFG.H / 2;
    const m = (CFG.WORLD_H - midY) / CFG.PX_PER_M;
    let i = 0; for (let k = 0; k < REGIONS.length; k++) if (m >= REGIONS[k].from) i = k;
    const R = REGIONS[i], N = REGIONS[Math.min(7, i + 1)];
    const k = Math.max(0, Math.min(1, (m - (R.to - 15)) / 15));   // 지역 경계는 자연스럽게 섞임
    const top = mix(R.sky[0], N.sky[0], k), bot = mix(R.sky[1], N.sky[1], k);
    // 그림 배경: 지역 안에서 올라갈수록 배경도 위로 천천히 이동, 경계에서는 다음 지역 배경과 섞임
    if (has("bg_" + R.key)) {
      const prog = Math.max(0, Math.min(1, (m - R.from) / (R.to - R.from)));
      drawBg(g, img["bg_" + R.key], prog, 1);
      if (k > 0 && N !== R && has("bg_" + N.key)) drawBg(g, img["bg_" + N.key], 0, k);
      return;
    }
    const grd = g.createLinearGradient(0, 0, 0, CFG.H);
    grd.addColorStop(0, top); grd.addColorStop(1, bot);
    g.fillStyle = grd; g.fillRect(0, 0, CFG.W, CFG.H);
    // 별
    g.fillStyle = "rgba(255,255,255,0.35)";
    for (let s = 0; s < 40; s++) {
      const x = (s * 197) % CFG.W, y = ((s * 131 - camY * 0.08) % CFG.H + CFG.H) % CFG.H;
      if ((s + Math.floor(t * 2)) % 7) g.fillRect(x, y, 2, 2);
    }
    // 먼 실루엣 (지역마다 모양이 다름)
    g.fillStyle = shade(bot, 0.7);
    const par = camY * 0.25;
    for (let s = 0; s < 14; s++) {
      const x = (s * 83) % CFG.W, hh = 60 + ((s * 37) % 90);
      const y = ((s * 211 - par) % (CFG.H + 200) + CFG.H + 200) % (CFG.H + 200) - 100;
      if (R.key === "cloud") { g.beginPath(); g.ellipse(x, y, 50, 14, 0, 0, 7); g.fill(); }
      else if (R.key === "ruins") g.fillRect(x, y, 16, hh);
      else if (R.key === "ice") { g.beginPath(); g.moveTo(x, y + hh); g.lineTo(x + 18, y); g.lineTo(x + 36, y + hh); g.fill(); }
      else g.fillRect(x, y, 26, hh * 0.6);
    }
  }

  function drawBg(g, im, prog, alpha) {
    const sc = CFG.W / im.width, h = im.height * sc;
    const y = -(1 - prog) * Math.max(0, h - CFG.H);
    g.globalAlpha = alpha; g.imageSmoothingEnabled = false;
    g.drawImage(im, 0, y, CFG.W, h);
    g.globalAlpha = 1;
  }

  // ---------- 발판 ----------
  // The trim follows the exact solid collision rectangles; it never draws fake walkable geometry.
  function caveTrim(g,p,x,y,t){
    if(!p.connectedCave)return;
    const r=p.region||0,roof=p.structure==="caveRoof",edge=REGIONS[r].edge;
    g.save();g.beginPath();g.rect(x,y,p.w,p.h);g.clip();
    g.fillStyle="rgba(4,9,16,.28)";g.fillRect(x,y,p.w,p.h);
    g.fillStyle="rgba(6,9,16,.48)";g.fillRect(x,y+p.h-Math.min(6,p.h),p.w,Math.min(6,p.h));
    if(r===0||r===5){
      // Root and moss strata in the original regional palette.
      g.fillStyle=r===0?"rgba(74,52,35,.56)":"rgba(46,67,38,.62)";
      for(let xx=4;xx<p.w;xx+=13){const n=(xx*7+p.y)%9;g.fillRect(x+xx,y,3,p.h);g.fillRect(x+xx-3,y+n*4,7,3);}
      g.fillStyle=r===0?"#8aaf67":"#819b5a";for(let xx=3;xx<p.w;xx+=17)g.fillRect(x+xx,y+3,7,2);
    }else if(r===1||r===3){
      // Pipe/beam seams and pixel rivets.
      g.fillStyle=r===1?"rgba(20,52,55,.60)":"rgba(44,30,28,.60)";
      for(let yy=5;yy<p.h;yy+=15)g.fillRect(x,y+yy,p.w,2);
      g.fillStyle=r===1?"#75b7b6":"#c58f62";for(let xx=4;xx<p.w;xx+=17)for(let yy=4;yy<p.h;yy+=23)g.fillRect(x+xx,y+yy,2,2);
    }else if(r===4){
      g.fillStyle="rgba(156,218,255,.22)";for(let xx=3;xx<p.w;xx+=13){g.fillRect(x+xx,y+2,2,p.h-3);g.fillRect(x+xx+2,y+4,4,2);}
      g.fillStyle="#8dc9ef";g.fillRect(x,y+p.h-3,p.w,2);
    }else{
      // Staggered masonry, rather than a second floating pair of identical rails.
      g.fillStyle="rgba(13,16,28,.35)";for(let yy=10;yy<p.h;yy+=12){g.fillRect(x,y+yy,p.w,1);for(let xx=(yy%24===10?7:19);xx<p.w;xx+=24)g.fillRect(x+xx,y+yy-10,1,10);}
      g.fillStyle=edge;g.globalAlpha=.6;g.fillRect(x+1,y+1,Math.min(3,p.w),p.h-2);g.globalAlpha=1;
    }
    if(roof){g.fillStyle="rgba(0,0,0,.62)";g.fillRect(x,y+p.h-5,p.w,5);g.fillStyle=edge;g.globalAlpha=.77;for(let xx=3;xx<p.w;xx+=10)g.fillRect(x+xx,y+p.h-4,3,2);g.globalAlpha=1;}
    g.restore();
  }
  function platform(g, p, x, y, t, opt) {
    opt = opt || {};
    const R = REGIONS[p.region || 0];
    const special = ["ice", "snow", "wet", "swamp", "metal", "cloud", "gold"].includes(p.type) ? "tile_" + p.type : null;
    const tileName = special && has(special) ? special : has("tile_" + R.key) ? "tile_" + R.key : null;
    if (tileName) {
      const im = img[tileName], ts = 18 * S;
      g.imageSmoothingEnabled = false;
      g.save(); g.beginPath(); g.rect(x, y, p.w, p.h); g.clip();
      for (let yy = 0; yy < p.h; yy += ts) for (let xx = 0; xx < p.w; xx += ts) g.drawImage(im, x + xx, y + yy, ts, ts);
      if(p.w>=72){ const cap=img["detail_"+(p.region||0)]; if(cap){g.save();g.globalAlpha=.65;g.drawImage(cap,x+3,y+3,Math.min(24,p.h-3),Math.min(24,p.h-3));if(p.w>=124)g.drawImage(cap,x+p.w-26,y+3,Math.min(24,p.h-3),Math.min(24,p.h-3));g.restore();}}
      g.restore();
      g.fillStyle = TYPE_EDGE[p.type] || R.edge; g.fillRect(x, y, p.w, 2);
      g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(x, y + p.h - 3, p.w, 3);          // 아래 그림자로 발판 경계 또렷하게
      if (opt.contrast) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, p.w - 2, p.h - 2); }
      caveTrim(g,p,x,y,t);
      if (p.move) rail(g, p, y);
      return;
    }
    const base = p.type === "stone" ? R.tile : PAL[p.type] || R.tile;
    const edge = TYPE_EDGE[p.type] || R.edge;
    if (p.type === "cloud") {
      g.fillStyle = base; roundRect(g, x, y, p.w, p.h, 8); g.fill();
      g.strokeStyle = edge; g.lineWidth = 2; g.stroke();
    } else {
      g.fillStyle = shade(base, 0.6); g.fillRect(x, y + 4, p.w, p.h - 4);
      g.fillStyle = base; g.fillRect(x, y, p.w, p.h - 6);
      g.fillStyle = edge; g.fillRect(x, y, p.w, 3);                 // 발판 외곽 2px 강조
      if (opt.contrast) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, p.w - 2, p.h - 2); }
    }
    // 색만이 아니라 무늬로도 구분 (색각 보조)
    g.fillStyle = "rgba(255,255,255,0.55)";
    if (p.type === "ice") for (let xx = 8; xx < p.w - 6; xx += 22) { g.fillRect(x + xx, y + 6, 6, 2); g.fillRect(x + xx + 2, y + 4, 2, 6); }
    if (p.type === "snow") for (let xx = 6; xx < p.w - 4; xx += 14) g.fillRect(x + xx, y + 7, 4, 4);
    if (p.type === "wet") { g.fillStyle = "rgba(127,224,216,0.6)"; for (let xx = 10; xx < p.w - 8; xx += 26) g.fillRect(x + xx, y + 6, 10, 2); }
    if (p.type === "swamp") { g.fillStyle = "rgba(30,40,20,0.7)"; for (let xx = 6; xx < p.w - 8; xx += 18) { g.beginPath(); g.arc(x + xx + 4, y + 8, 3, 0, 7); g.fill(); } }
    if (p.type === "metal") { g.fillStyle = "rgba(0,0,0,0.35)"; for (let xx = 6; xx < p.w - 4; xx += 16) g.fillRect(x + xx, y + 6, 3, 3); }
    if (p.type === "gold") { g.fillStyle = "#fff6c8"; g.fillRect(x + 4, y + 4, p.w - 8, 2); }
    caveTrim(g,p,x,y,t);
    if (p.move) rail(g, p, y);
  }
  function rail(g,p,y){
    if(p.move?.axis==="y"||p.move?.axis==="diag"){
      const cx=p.baseX+p.w/2,cy=p.baseY+p.h/2,rx=p.range||0,ry=p.rangeY||0;
      g.save();g.strokeStyle=REGIONS[p.region].edge;g.globalAlpha=.62;g.lineWidth=2;g.setLineDash([5,5]);g.beginPath();
      if(p.move.axis==="y"){g.moveTo(cx,cy-ry);g.lineTo(cx,cy+ry);}else{g.moveTo(cx-rx,cy-ry);g.lineTo(cx+rx,cy+ry);}
      g.stroke();g.setLineDash([]);g.fillStyle=REGIONS[p.region].edge;
      for(const sign of [-1,1]){g.fillRect(cx+sign*rx-5,cy+sign*ry-3,10,6);}
      g.restore();return;
    }
    { // 왕복 레일
      g.strokeStyle = "rgba(255,180,150,0.35)"; g.setLineDash([4, 4]); g.lineWidth = 2;
      g.beginPath(); g.moveTo(p.baseX - p.range, y + p.h + 6); g.lineTo(p.baseX + p.w + p.range, y + p.h + 6); g.stroke(); g.setLineDash([]); if(p.structureMove){g.save();g.strokeStyle=REGIONS[p.region].edge;g.globalAlpha=.45;g.lineWidth=2;g.beginPath();g.moveTo(p.baseX-p.range,y+p.h+9);g.lineTo(p.baseX+p.w+p.range,y+p.h+9);g.stroke();g.fillStyle=REGIONS[p.region].edge;g.fillRect(p.baseX-p.range-3,y+p.h+4,6,10);g.fillRect(p.baseX+p.w+p.range-3,y+p.h+4,6,10);g.restore();}
    }
  }

  // 안전 발판 표시 (영어 문제가 나오는 곳)
  function lantern(g, p, x, y, t, done) {
    if (has("lantern")) {
      g.imageSmoothingEnabled = false;
      if (!done) { g.fillStyle = `rgba(255,211,107,${0.12 + 0.08 * Math.sin(t * 4)})`; g.beginPath(); g.arc(x + p.w - 22, y - 20, 26, 0, 7); g.fill(); }
      g.globalAlpha = done ? 0.5 : 1; g.drawImage(img.lantern, x + p.w - 40, y - 36, 18 * S, 18 * S); g.globalAlpha = 1;
      return;
    }
    const lx = x + p.w - 22, ly = y - 34;
    g.fillStyle = "#3b3428"; g.fillRect(lx + 6, ly + 10, 4, 24);
    const glow = done ? "#7d7a70" : "#ffd36b";
    g.fillStyle = glow; g.fillRect(lx, ly, 16, 14);
    g.fillStyle = "#2a2418"; g.fillRect(lx + 2, ly + 2, 12, 2);
    if (!done) { g.fillStyle = `rgba(255,211,107,${0.15 + 0.1 * Math.sin(t * 4)})`; g.beginPath(); g.arc(lx + 8, ly + 7, 22, 0, 7); g.fill(); }
    g.fillStyle = done ? "#cfcab8" : "#2a2418"; g.font = "bold 11px sans-serif"; g.textAlign = "center"; g.fillText(done ? "✓" : "?", lx + 8, ly + 12);
  }

  // ---------- 캐릭터 (두건 탐험가 임시 그림) ----------
  function player(g, p, x, y, t, opt) {
    opt = opt || {};
    const anim = p.anim || "idle";
    const sp = "player_" + anim;
    const cx = x + p.w / 2, by = y + p.h;
    if (has(sp)) {
      const im = img[sp], n = Math.max(1, Math.floor(im.width / 18));
      const f = Math.floor(t * 8) % n;
      g.imageSmoothingEnabled = false;
      g.save(); g.translate(cx, by);
      if (p.face < 0) g.scale(-1, 1);
      g.globalAlpha = opt.alpha || 1;
      g.drawImage(im, f * 18, 0, 18, 24, -9 * S, -24 * S, 18 * S, 24 * S);
      g.restore();
    } else {
      g.save(); g.translate(cx, by); g.globalAlpha = opt.alpha || 1;
      let sx = 1, sy = 1;
      if (anim === "charge") { const k = Math.min(1, (p.chargeT || 0) / CFG.CHARGE_MAX); sx = 1 + 0.18 * k; sy = 1 - 0.22 * k; }
      if (anim === "land") { sx = 1.15; sy = 0.85; }
      if (anim === "jump") { sx = 0.9; sy = 1.1; }
      g.scale(sx * (p.face < 0 ? -1 : 1), sy);
      const hood = opt.color || "#c0603a";
      if (opt.cape) { g.fillStyle = "#6b3fa0"; g.fillRect(-13, -26, 6, 22); }
      g.fillStyle = shade(hood, 0.7); g.fillRect(-10, -18, 20, 18);       // 몸
      g.fillStyle = "#3a2c22"; g.fillRect(-9, -4, 7, 4); g.fillRect(2, -4, 7, 4); // 발
      g.fillStyle = hood; g.fillRect(-11, -32, 22, 16);                    // 두건
      g.fillRect(-13, -26, 4, 10);
      g.fillStyle = "#f1c9a0"; g.fillRect(-4, -28, 13, 10);                // 얼굴
      g.fillStyle = "#1b1b1b"; g.fillRect(4, -25, 3, 3);                   // 눈 (바라보는 쪽)
      if (opt.crown) { g.fillStyle = PAL.goal; g.fillRect(-8, -38, 16, 5); g.fillRect(-8, -42, 3, 4); g.fillRect(-2, -43, 3, 5); g.fillRect(5, -42, 3, 4); }
      g.restore();
    }
    if (opt.label) {
      g.font = "bold 12px sans-serif"; g.textAlign = "center";
      const w = g.measureText(opt.label).width + 10;
      g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(cx - w / 2, y - 30, w, 16);
      g.fillStyle = opt.color || "#fff"; g.fillText(opt.label, cx, y - 18);
    }
  }

  // Terrain skills: physical slope surfaces are drawn with the same diagonal used by collision.
  const SKILL_STYLE={grip:["#e9c68d","거친 석재"],moss:["#b5cf79","이끼"],slime:["#79ddd2","물때"],polish:["#d8cae6","광택석"],oil:["#f1bb66","기름막"],glaze:["#a2e9ff","강결빙"],mud:["#b4b36c","진흙"]};
  function slope(g,p,t){
    const l=Physics.slopeY(p,p.x),r=Physics.slopeY(p,p.x+p.w),b=p.y+p.h;
    const R=REGIONS[p.region],name="tile_"+R.key,im=img["wall_"+R.key]||img[name];g.save();g.imageSmoothingEnabled=false;
    g.beginPath();g.moveTo(p.x,l);g.lineTo(p.x+p.w,r);g.lineTo(p.x+p.w,b);g.lineTo(p.x,b);g.closePath();g.clip();
    if(im){for(let yy=p.y;yy<b;yy+=36)for(let xx=p.x;xx<p.x+p.w;xx+=36)g.drawImage(im,xx,yy,36,36);}
    else{g.fillStyle=R.tile;g.fillRect(p.x,p.y,p.w,p.h);}
    g.fillStyle="rgba(6,9,16,.19)";g.fillRect(p.x,p.y,p.w,p.h);
    g.restore();g.save();
    // One-way angled surface has a continuous regional rim, rather than repeated flat turf layers.
    g.imageSmoothingEnabled=false;g.fillStyle=R.edge;
    for(let xx=0;xx<p.w;xx+=5){const sy=Math.round(Physics.slopeY(p,p.x+xx+2));g.fillRect(p.x+xx,sy-1,Math.min(5,p.w-xx),4);}
    g.strokeStyle=R.edge;g.lineWidth=2;g.beginPath();g.moveTo(p.x,l);g.lineTo(p.x+p.w,r);g.stroke();
    // Downhill arrows on the visible face make slide direction explicit.
    g.strokeStyle="#f8d886";g.lineWidth=2;g.globalAlpha=.9;
    for(let k=p.w>220?.12:.25;k<.92;k+=p.w>220?.14:.25){
      const x=p.x+p.w*k,sy=Physics.slopeY(p,x)-6,dir=p.slope.dir;
      g.beginPath();g.moveTo(x-dir*7,sy-4);g.lineTo(x+dir*4,sy+5);g.lineTo(x+dir*6,sy-4);g.stroke();
    }
    g.globalAlpha=1;g.fillStyle="#ffdb8f";g.font="bold 10px sans-serif";g.textAlign="center";g.fillText((p.slope.dir>0?"↘":"↙")+(p.geometric==="requiredSlope"?" 필수 경사 · 자동 미끄럼":" 경사 · 자동 미끄럼"),p.x+p.w/2,p.y-7);g.restore();
  }
  function surface(g,p,t){
    const z=SKILL_STYLE[p.surface];if(!z)return;g.save();g.beginPath();g.rect(p.x,p.y,p.w,p.h);g.clip();
    g.fillStyle=z[0];g.globalAlpha=.32;g.fillRect(p.x,p.y,p.w,Math.min(8,p.h));
    g.globalAlpha=.85;
    if(p.surface==="mud"||p.surface==="moss"){for(let x=p.x+6;x<p.x+p.w-3;x+=14)g.fillRect(x,p.y+3,5,3);}
    else for(let x=p.x+6;x<p.x+p.w-3;x+=18){g.fillRect(x,p.y+2,9,2);g.fillRect(x+6,p.y+5,5,2);}
    g.restore();if(p.complexTransition==="crumble")return;g.save();g.fillStyle=z[0];g.font="bold 9px sans-serif";g.textAlign="center";g.fillText(z[1]+" · "+(p.surface==="mud"?"보행 둔화":p.surface==="grip"?"접지력":"미끄럼"),p.x+p.w/2,p.y-5);g.restore();
  }
  function rebound(g,p,t){
    if(!p.rebound)return;g.save();g.imageSmoothingEnabled=false;
    g.fillStyle="#322d48";g.fillRect(p.x+2,p.y+2,p.w-4,p.h-4);
    g.strokeStyle="#f6ce78";g.lineWidth=2;g.strokeRect(p.x+2,p.y+2,p.w-4,p.h-4);
    g.fillStyle="#ffd78a";for(let y=p.y+13;y<p.y+p.h-10;y+=22){const cx=p.x+p.w/2;
      g.beginPath();g.moveTo(cx-7,y+5);g.lineTo(cx,y-6);g.lineTo(cx+7,y+5);g.lineTo(cx,y+1);g.closePath();g.fill();}
    g.fillStyle="#ffdb8a";g.font="bold 10px sans-serif";g.textAlign="center";g.fillText(p.geometric==="requiredRebound"?"↟ 필수 반동 벽":"↟ 반동 벽",p.x+p.w/2,p.y-5);g.restore();
  }

  // ---------- 아이템 ----------
  const ITEM_LOOK = {
    coin: ["#d8dde6", "●"], map: ["#d9c48f", "▤"], cape: ["#8e5cc7", "▼"], key: ["#e0b04a", "⚿"], boots: ["#7fb6e8", "▙"],
    mushroom: ["#d0607a", "♠"], crystal: ["#9ff0ff", "◆"], crown: ["#f2c14e", "♛"], feather: ["#f6f1e1", "✎"],
  };
  function item(g, type, x, y, t) {
    const bob = Math.sin(t * 3 + x) * 3;
    const n = "item_" + type;
    if (has(n)) { g.imageSmoothingEnabled = false; g.drawImage(img[n], x - 9 * S, y - 9 * S + bob, 18 * S, 18 * S); return; }
    const [c, ch] = ITEM_LOOK[type] || ["#fff", "?"];
    g.fillStyle = "rgba(0,0,0,0.35)"; g.beginPath(); g.arc(x, y + bob, 12, 0, 7); g.fill();
    g.fillStyle = c; g.beginPath(); g.arc(x, y + bob, 9, 0, 7); g.fill();
    g.fillStyle = "#1b1b1b"; g.font = "bold 11px sans-serif"; g.textAlign = "center"; g.fillText(ch, x, y + bob + 4);
  }

  function gear(g, b, x, y, t) {
    if (has("gear")) { const d = b.r * 2 + 10; g.imageSmoothingEnabled = false; g.save(); g.translate(x, y); g.rotate(t * 2); g.drawImage(img.gear, -d / 2, -d / 2, d, d); g.restore(); return; }
    g.save(); g.translate(x, y); g.rotate(t * 2);
    g.fillStyle = "#c46a4a";
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-3, -b.r - 4, 6, 6); }
    g.beginPath(); g.arc(0, 0, b.r, 0, 7); g.fill();
    g.fillStyle = "#3a1f18"; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill();
    g.restore();
  }

  function goal(g, p, x, y, t) {
    if (has("goal")) {
      g.fillStyle = `rgba(242,193,78,${0.12 + 0.08 * Math.sin(t * 3)})`; g.beginPath(); g.arc(x + p.w / 2, y - 80, 80, 0, 7); g.fill();
      g.imageSmoothingEnabled = false; g.drawImage(img.goal, x + p.w / 2 - 36, y - 144, 72, 144); return;
    }
    const fx = x + p.w / 2;
    g.fillStyle = "#d9d2c0"; g.fillRect(fx - 2, y - 80, 4, 80);
    g.fillStyle = PAL.goal; g.beginPath(); g.moveTo(fx + 2, y - 80); g.lineTo(fx + 40 + Math.sin(t * 5) * 3, y - 70); g.lineTo(fx + 2, y - 58); g.fill();
    g.fillStyle = `rgba(242,193,78,${0.15 + 0.1 * Math.sin(t * 3)})`; g.beginPath(); g.arc(fx, y - 50, 60, 0, 7); g.fill();
    g.fillStyle = "#fff6c8"; g.font = "bold 14px sans-serif"; g.textAlign = "center"; g.fillText("SUMMIT", fx, y - 88);
  }

  // 비밀 벽: 멀리서는 벽처럼 보이고, 가까이 가면 윤곽만 남음
  function secret(g, s, x, y, reveal, found) {
    const a = 1 - reveal * 0.8;
    const r=REGIONS[World.regionAt(y+s.h/2)]||REGIONS[0], wall=img["wall_"+r.key]; if(wall){g.save();g.globalAlpha=a;g.imageSmoothingEnabled=false;g.beginPath();g.rect(x,y,s.w,s.h);g.clip();for(let yy=0;yy<s.h;yy+=36)for(let xx=0;xx<s.w;xx+=36)g.drawImage(wall,x+xx,y+yy,36,36);if(has("secret")){g.globalAlpha=a*0.3;g.drawImage(img.secret,x,y,s.w,s.h);}g.restore();} else if (has("secret")) { g.globalAlpha = a; g.drawImage(img.secret, x, y, s.w, s.h); g.globalAlpha = 1; }
    else {
      g.fillStyle = `rgba(70,64,80,${a})`; g.fillRect(x, y, s.w, s.h);
      g.fillStyle = `rgba(120,112,135,${a})`;
      for (let yy = 0; yy < s.h; yy += 13) for (let xx = (yy / 13) % 2 ? 0 : 9; xx < s.w; xx += 18) g.fillRect(x + xx, y + yy, 16, 11);
      g.fillStyle = `rgba(242,193,78,${0.12 + reveal * 0.3})`; g.fillRect(x + s.w / 2 - 2, y + s.h / 2 - 6, 4, 4); // 미세한 문양
    }
    if (reveal > 0.05) { g.strokeStyle = `rgba(242,193,78,${reveal})`; g.setLineDash([3, 3]); g.lineWidth = 2; g.strokeRect(x + 1, y + 1, s.w - 2, s.h - 2); g.setLineDash([]); }
    if (!found && reveal > 0.3) item(g, "feather", x + s.w / 2, y + s.h - 20, performance.now() / 1000);
  }

  // ---------- 효과 (강풍 화살표 · 안개) ----------
  function wind(g, x, y, dir, a) {
    const n = dir > 0 ? "fx_wind_right" : "fx_wind_left";
    if (has(n)) { g.globalAlpha = a; g.imageSmoothingEnabled = false; g.drawImage(img[n], x - 36, y - 12, 72, 24); g.globalAlpha = 1; return true; }
    return false;
  }
  // 화면 가장자리에 안개 덩어리가 천천히 흐름 (색은 tint: 보라 = 방해 카드)
  function mist(g, t, strength, tint) {
    if (!has("fx_mist_wisp")) return false;
    const im = img.fx_mist_wisp;
    g.imageSmoothingEnabled = false;
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      const yy = ((i * 97 + t * 14 * (i % 3 + 1)) % (CFG.H + 80)) - 40;
      const xx = side < 0 ? -90 + Math.sin(t * 0.7 + i) * 20 : CFG.W - 150 + Math.sin(t * 0.6 + i) * 20;
      g.globalAlpha = strength * (0.55 + 0.25 * Math.sin(t + i));
      g.drawImage(im, xx, yy, 240, 80);
    }
    g.globalAlpha = 1;
    return true;
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  return { load, has, img, background, wind, mist, platform, slope, surface, rebound, lantern, player, item, gear, goal, secret, roundRect, shade, mix, PAL, ITEM_LOOK, NAMES };
})();




