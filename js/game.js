/* =========================================================
   game.js — 등반 화면 (1인 도전 · 연습 · 대전 공통)
   설계서 3·4·5·7·8쪽
   ========================================================= */
"use strict";

// 1인 도전 벌칙 카드 (설계서 4쪽) — 누적 상한 5개, 중복 없음
const PENALTIES = {
  slip:     { name: "미끄럼 반지", icon: "💍", desc: "착지할 때 미끄러져요" },
  boots:    { name: "무거운 부츠", icon: "🥾", desc: "걸을 수 없어요 (작은 점프로 위치 조절)" },
  headwind: { name: "역풍",       icon: "🌬️", desc: "점프 가로 거리 10% 감소" },
  unstable: { name: "불안정 충전", icon: "⚡", desc: "충전 게이지가 4칸 단위로만 보여요" },
  mist:     { name: "희미한 안개", icon: "🌫️", desc: "화면 가장자리가 흐려요 (발판은 선명)" },
  fakewarn: { name: "경고 발판",   icon: "⚠️", desc: "가짜 경고 표시 (발판은 정상)" },
};
// 대전 방해 카드 (설계서 5쪽)
const ATTACKS = {
  frostChase:{name:"서리 추적자",icon:"❄",desc:"서리 결정이 따라다녀요 — 정답으로 정화",trouble:"frost"},
  vortexChase:{name:"회오리 추적자",icon:"↻",desc:"회오리 정령이 따라다녀요 — 정답으로 정화",trouble:"vortex"},
  sparkChase:{name:"번개 추적자",icon:"⚡",desc:"충전 번개가 따라다녀요 — 정답으로 정화",trouble:"spark"},
  bindChase:{name:"덩굴 추적자",icon:"♧",desc:"속박 덩굴이 따라다녀요 — 정답으로 정화",trouble:"bind"},
  anchorChase:{name:"무게 추적자",icon:"◆",desc:"무게의 돌이 따라다녀요 — 정답으로 정화",trouble:"anchor"},
  hunterChase:{name:"돌진 박쥐",icon:"↯",desc:"조준 후 돌진하는 박쥐 — 영어로 정화",trouble:"hunter"},
  mimicChase:{name:"착지 모방체",icon:"◇",desc:"착지 지점을 가로막는 추적자",trouble:"mimic"},
  leechChase:{name:"충전 흡수령",icon:"✦",desc:"충전할 때 달려오는 추적자",trouble:"leech"},
  stalkerChase:{name:"그물 덩굴령",icon:"♧",desc:"아래에서 쫓아오는 덩굴",trouble:"stalker"},
  springChase:{name:"스프링 추적자",icon:"↑",desc:"반동 스프링이 따라다녀요 — 정답으로 정화",trouble:"spring"},
  chaser: { name: "그림자 추적자", icon: "◆", desc: "따라오는 방해물 — 영어 정답으로 없애기" },
  fog:      { name: "짧은 안개",   icon: "🌫️", ms: 3000, desc: "3초 동안 가장자리가 보라색 안개" },
  slip:     { name: "점프 미끄럼", icon: "❄️", uses: 1, desc: "다음 착지 1회 미끄러짐" },
  wind:     { name: "역풍",       icon: "🌬️", ms: 5000, desc: "5초 동안 점프 거리 감소" },
  heavy:    { name: "무게 증가",   icon: "⚓", uses: 1, desc: "다음 점프 높이 10% 감소" },
  jam:      { name: "충전 방해",   icon: "⚡", uses: 1, desc: "다음 충전 게이지가 엉터리로 보임" },
  fakewarn: { name: "가짜 경고",   icon: "⚠️", ms: 5000, desc: "5초 동안 가짜 경고 표시" },
};
const ACHIEVEMENTS = {
  glimmer4:{name:"별빛 탐험가",desc:"떠도는 별빛 조각 4개 수집"},
  first10:  { name: "첫 도약",       desc: "더 높은 발판에 10번 착지" },
  secret3:  { name: "비밀 탐험가",   desc: "비밀 통로 3곳 발견" },
  guard10:  { name: "영어 수호자",   desc: "영어 10문제 연속 정답" },
  review5:  { name: "복습 달인",     desc: "틀린 문제 5개 다시 풀어 맞히기" },
  comeback: { name: "끝없는 도전자", desc: "추락한 뒤 최고 높이 다시 갱신" },
  risky:    { name: "위험한 등반가", desc: "벌칙 3개 이상으로 지역 통과" },
  legend:   { name: "전설의 점프왕", desc: "정상 도착" },
  perfect:  { name: "완벽한 점프왕", desc: "한 번도 추락하지 않고 정상 도착" },
};

const Game = (() => {
  let G = null;          // 현재 판 상태
  let raf = 0;
  const canvas = () => document.getElementById("cv");
  const prefs = () => App.prefs;
  const troubleInterval = (st, region=0) => {const n=Number(st?.troubleInterval ?? CFG.TROUBLE_INTERVAL);if(!(n>0))return Infinity;const k=(CFG.TROUBLE_REGION_SPEED||[])[region]??1;return Math.max(10,n*k);};
  // ---------------- 아이템 가방 (먹어서 쓰는 아이템) ----------------
  const BAG = {
    feather: { name: "정화의 깃털", icon: "assets/art/item_feather.png", desc: "방해물 하나를 바로 없애요" },
    cape:    { name: "수호 망토",   icon: "assets/art/item_cape.png",    desc: "8초 동안 방해물에 닿아도 괜찮아요" },
    crystal: { name: "정지 수정",   icon: "assets/art/item_crystal.png", desc: "6초 동안 모든 방해물이 얼어붙어요" },
  };

  // ---------------- 시작 ----------------
  function start(opt) {
    stop();
    const st = opt.settings;
    const startPlat = opt.startRegion ? World.safes.find((s) => s.region === opt.startRegion) || World.main.find((p) => p.region === opt.startRegion) : null;
    const p = Physics.newPlayer(CFG.W / 2 - CFG.PLAYER_W / 2, CFG.WORLD_H - CFG.PLAYER_H);
    if (startPlat) { p.x = startPlat.x + startPlat.w / 2 - p.w / 2; p.y = startPlat.y - p.h; }
    p.onGround = true; p.ground = startPlat || World.floor; p.lastLandY = p.y + p.h;
    G = {
      opt, mode: opt.mode, st, bank: opt.bank, net: opt.net || null,
      p, t: 0, acc: 0, last: performance.now(), camY: Math.max(0, p.y - CFG.H * 0.6), shake: 0,
      input: { left: false, right: false, charge: false },
      paused: false, quiz: false, ended: false,
      runId: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      startedAt: Date.now(), playMs: 0,
      stats: { best: World.heightM(p.y + p.h), falls: 0, asked: 0, correct: 0, noAns: 0, wrong: [], streak: 0, maxStreak: 0, climbs: 0, sent: 0, received: 0, blocked: 0 },
      penalties: [], effects: [], troubles: [], nextTrouble: Number.isFinite(troubleInterval(st)) ? CFG.TROUBLE_FIRST : Infinity, bag: [], coinCount: 0, shieldUntil: 0, freezeUntil: 0, cleanseAt: Infinity, troubleGuard:0, queue: null, shield: 0, lastHit: -1e9, feathers: 0,
      visitedSafe: new Set(), collected: new Set(), secrets: new Set(),
      region: World.regionAt(p.y), bestBeforeFall: 0, fellAfterBest: false, ach: new Set(),
      toasts: [], banner: null, savedAt: 0, warnSeed: 1,
    };
    if (opt.resume && opt.resume.mapVersion === CFG.MAP_VERSION) restore(opt.resume);
    Trouble._ctx = G;
    document.getElementById("btnDispel").onclick = requestCleanse;
    document.querySelectorAll("#bag button").forEach((b, i) => (b.onclick = () => useBag(i)));
    G.regionBanner = { i: G.region, t: 2.5 };
    bindInput();
    document.getElementById("hudMode").textContent = { solo: "1인 도전", practice: "연습", multi: "대전" }[G.mode];
    App.show("play");
    resize();
    raf = requestAnimationFrame(loop);
    if (G.net) G.net.attach(api);
  }

  function restore(s) {
    const p = G.p;
    p.x = s.x; p.y = s.y; p.lastLandY = p.y + p.h;
    G.penalties = s.penalties || [];
    (s.visitedSafe || []).forEach((id) => G.visitedSafe.add(id));
    (s.collected || []).forEach((id) => G.collected.add(id));
    (s.secrets || []).forEach((id) => G.secrets.add(id));
    Object.assign(G.stats, s.stats || {});
    G.feathers = s.feathers || 0;
    G.bag = (s.bag || []).filter((k) => BAG[k]).slice(0, CFG.BAG_MAX); G.coinCount = s.coinCount || 0;
    if (s.runId) G.runId = s.runId;
    G.playMs = s.playMs || 0;
    G.nextTrouble = Number.isFinite(troubleInterval(G.st)) ? Math.max(5, s.nextTrouble || troubleInterval(G.st)) : Infinity;
    for(const k of (s.troubles||[])) if(Trouble.kinds[k]) Trouble.spawn(G,"이어하기",k);
    G.camY = Math.max(0, p.y - CFG.H * 0.6);
    // 착지 판정 다시 (안전 좌표에 서 있게)
    p.onGround = false; p.vy = 0;
  }

  function stop() {
    cancelAnimationFrame(raf);
    unbindInput();
    if (G && G.net) G.net.detach();
    G = null;
    document.getElementById("pause").hidden = true;
  }

  // ---------------- 반복 (60Hz 고정 업데이트) ----------------
  function loop(now) {
    if (!G) return;
    const dt = Math.min(0.25, (now - G.last) / 1000);
    G.last = now;
    if (!G.paused && !G.quiz && !G.ended) {
      G.acc += dt * (Game.speed || 1);
      while (G.acc >= 1 / CFG.FPS) { tick(); G.acc -= 1 / CFG.FPS; if (!G || G.quiz || G.ended) break; if (Game.onTick) Game.onTick(G); }
    } else if (G) G.acc = 0;
    if (!G) return;
    if (G.net) G.net.tick(dt);
    render(dt);
    raf = requestAnimationFrame(loop);
  }

  function mods() {
    const m = {};
    if(G.t<(G.slowUntil||0))m.walkScale=.35;
    if(G.t<(G.frostUntil||0))m.slip=true;
    if(G.t<(G.vortexUntil||0))m.headwind=.82;
    if(G.t<(G.anchorUntil||0))m.heavy=.86;
    const has = (k) => G.penalties.includes(k);
    if (has("slip")) m.slip = true;
    if (has("boots")) m.boots = true;
    if (has("headwind")) m.headwind = 0.9;
    for (const e of G.effects) {
      if (e.card === "slip") m.slip = true;
      if (e.card === "wind") m.headwind = (m.headwind || 1) * 0.85;
      if (e.card === "heavy") m.heavy = 0.9;
    }
    return m;
  }

  function tick() {
    const p = G.p;
    G.t += 1 / CFG.FPS;
    G.playMs += 1000 / CFG.FPS;
    World.update(G.t,p);
    const before = p.y + p.h;
    const ev = Physics.step(p, G.input, World, mods(), G.t);

    if (ev.jumped !== undefined) {
      Sound.play("jump");
      G.anchorUntil=0;
      consume("heavy"); consume("jam");
    }
    if(ev.bonk)Sound.play("bonk");
    if(ev.rebound){Sound.play("bonk");toast("↟ 반동 벽 성공! 반대쪽 발판을 노려요","#f4ce7d");}
    if(ev.slope)toast("↘ 경사면은 자동으로 미끄러져요","#e8c888");
    if (ev.landed) onLand(ev.landed);
    if (G.quiz || G.ended) return;
    const mapHit=Scenario.step(G);
    if(mapHit){G.troubleGuard=Math.max(G.troubleGuard||0,G.t+4);toast("⚠ "+Scenario.info[mapHit.kind].name+" — "+Scenario.info[mapHit.kind].hint,"#f0c887");Sound.play("bonk");}
    if (G.mode !== "practice" || G.st.practiceQuiz) {
      if (G.t >= G.nextTrouble && !p.ground?.goal) {
        G.nextTrouble = G.t + troubleInterval(G.st, G.region);
        summon("시간 경과");
      }
      const hit=Trouble.step(G);
      if(hit){G.scenarioGuard=Math.max(G.scenarioGuard||0,G.t+4);toast(Trouble.kinds[hit.kind].name+"에 닿았어요! 착지 후 정화 문제", "#e0a2f2");Sound.play("bonk");}
      if (G.troubles.length && G.t >= G.cleanseAt && p.onGround && !p.charging && !p.ground?.goal) { requestCleanse(); if(G.quiz)return; }
    }
    const db=document.getElementById("btnDispel");db.hidden=!G.troubles.length;db.disabled=!p.onGround||p.charging||G.quiz;
    updateBag();

    // 효과 시간 만료
    const now = G.t * 1000;
    G.effects = G.effects.filter((e) => !(e.until && now > e.until) && !(e.consumeAt && now > e.consumeAt));
    // 대기 중인 방해: 1초 경고 → 다음 안전 착지 뒤 발동
    if (G.queue && !G.queue.armed && now > G.queue.warnUntil) G.queue.armed = true;
    if(G.queue && G.queue.armed && p.onGround && !p.charging) activate(G.queue);

    // 높이 기록
    const h = World.heightM(p.y + p.h);
    if (p.onGround && h > G.stats.best) {
      if (G.fellAfterBest && h > G.bestBeforeFall) unlock("comeback");
      G.stats.best = h;
    }
    // 지역 변화
    const r = World.regionAt(p.y + p.h);
    if (p.onGround && r !== G.region) {
      if (r > G.region && G.penalties.length >= 3) unlock("risky");
      G.region = r; G.regionBanner = { i: r, t: 2.5 };
    }
    // 수집품
    for (const it of World.items) {
      if (G.collected.has(it.id)) continue;
      if (Math.abs(it.x - (p.x + p.w / 2)) < 20 && Math.abs(it.y - (p.y + p.h / 2)) < 26) collect(it);
    }
    // 비밀 통로
    for (const s of World.secrets) {
      if (G.secrets.has(s.id)) continue;
      if (Physics.overlap(p, s) && p.onGround) { G.secrets.add(s.id); onSecret(s); return; }
    }
    if (G.respawnAt && G.t >= G.respawnAt && p.onGround) { respawn("full"); return; }
    // 정상
    const gp = World.goal;
    if (gp && p.onGround && p.ground === gp) { onSummit(); return; }
    // 수업 시간 제한
    if (G.st.sessionMin && G.mode !== "practice" && G.playMs > G.st.sessionMin * 60000) { end("time"); return; }
    // 자동 저장 (10초마다, 서 있을 때)
    if (p.onGround && !p.charging && G.mode !== "practice" && Date.now() - G.savedAt > 10000) save();
  }

  function onLand(L) {
    const p = G.p;
    const drop = L.y - L.fromY;
    if (drop > CFG.FALL_EVENT_PX) {       // 추락 1회
      G.stats.falls++;
      if (!G.fellAfterBest) { G.fellAfterBest = true; G.bestBeforeFall = G.stats.best; }
      Sound.play("fall");
      if (!prefs().noShake) G.shake = Math.min(14, drop / 60);
      toast(`추락! ${Math.round(drop / CFG.PX_PER_M)}m`, "#e07a5f");
      // 다 틀려서 벌칙이 가득 찬 채 떨어지면 → 지역 시작점에서 벌칙 없이 다시 시작
      // 누적 벌칙과 방해물은 영어 정답 또는 명시적 지역 재도전으로 해제합니다.
    } else Sound.play("land");
    if (drop < -20) { G.stats.climbs++; if (G.stats.climbs >= 10) unlock("first10"); }
    // 점프 미끄럼 카드: 착지 1회 후 잠시 뒤 사라짐
    for (const e of G.effects) if (e.card === "slip" && !e.consumeAt) e.consumeAt = G.t * 1000 + 2500;
    // 대기 중인 방해 발동
    if (G.queue && G.queue.armed) activate(G.queue);
    // 안전 발판 → 영어 문제 (처음 착지할 때만)
    const plat = L.plat;
    if(plat){const a=World.geometricRoutes.find(z=>z.source===plat.id);if(a)toast(a.kind==="slope"?"경사: 높은 쪽에 착지해 반대편으로 미끄러지기":a.kind==="lift"?"이동 발판: 낮을 때 탑승하고 높은 쪽에서 다음 점프":"반동: 벽에 부딪혀 높은 선반으로 이동","#f4ce7d");}
    if(plat?.complexTransition==="crumble")toast("붕괴 발판! "+plat.crumble.delay.toFixed(1)+"초 안에 다음 점프","#ffbd7b");
    if(plat?.geometric==="landing")toast("✓ 지형 공략 성공 · 계속 등반하세요","#9be8af");
    if(plat?.reboundStart)toast("금빛 반동 벽 쪽으로 도약 → 튕겨서 보너스 발판","#f4ce7d"); if(plat?.surface&&plat.surface!=="mud"&&plat.surface!=="grip"&&G.mode==="practice")toast("미끄럼 발판! 반대 방향키로 속도를 줄여요","#c5e8f4");
    if (plat && plat.safe && !G.visitedSafe.has(plat.id)) {
      G.visitedSafe.add(plat.id);
      if (G.mode !== "practice" || G.st.practiceQuiz) askQuestion(plat);
      else save();
    }
  }

  // ---------------- 영어 문제 ----------------
  function summon(source,kind) {
    const o=Trouble.spawn(G,source,kind);
    if(o){toast("⚠ "+Trouble.kinds[o.kind].name+" 등장! 영어 정답으로 해제", "#e0a2f2"); Sound.play("attack");}
    return o;
  }
  function requestCleanse(){
    if(!G||G.ended||G.quiz||G.paused||!G.troubles.length||!G.p.onGround||G.p.charging)return;
    if(G.t < (G.lastCleanseRequest||0))return;
    G.lastCleanseRequest=G.t+CFG.TROUBLE_Q_COOLDOWN;
    askQuestion({region:World.regionAt(G.p.y+G.p.h),safeNo:0},true);
  }
  async function askQuestion(plat,cleanseOnly=false) {
    if (!G || G.quiz || G.ended) return;
    const active=G;
    const q = Quiz.next(G.bank, plat.region) || (cleanseOnly && Quiz.next(G.bank,7));
    if (!q) { if(cleanseOnly) G.cleanseAt=G.t+12; return; }
    G.quiz = true; G.input.charge = false; G.p.charging = false;
    const no = G.stats.asked + 1;
    const res = await Quiz.ask(q, {
      no, time: G.st.quizTime, tts: !App.prefs.noTTS,
      title: cleanseOnly ? "◆ 방해물 정화 문제 — 정답이면 모든 방해물 체력 −1, 0이 되면 사라져요!" : `${REGIONS[plat.region].name} · 안전 발판 ${plat.safeNo}/${World.safes.length} · ${REGIONS[plat.region].learn}`,
      effect: (ok, timeout) => (G && G.troubles.length && ok ? "모든 방해물 체력 −1!" : previewEffect(ok, timeout)),
    });
    if (G!==active || G.ended) return;
    G.stats.asked++;
    const entry = { key: q.key, prompt: q.prompt, answer: q.full || q.answer, given: res.answer, unit: q.unit, type: q.type, ms: res.ms };
    if (res.correct) {
      G.stats.correct++; G.stats.streak++; G.stats.maxStreak = Math.max(G.stats.maxStreak, G.stats.streak);
      if (G.stats.streak >= 10) unlock("guard10");
    } else {
      G.stats.streak = 0;
      if (res.timeout) G.stats.noAns++;
      G.stats.wrong.push(Object.assign(entry, { timeout: res.timeout }));
    }
    App.logAnswer(G, entry, res);
    const hadTrouble=G.troubles.length>0;
    if(res.correct){const zone=Scenario.suppressNear(G);if(zone)toast("✓ "+Scenario.info[zone.kind].name+" 18초 정지", "#a4dc9e");}
    if(res.correct && hadTrouble){
      const before=G.troubles.length, gone=Trouble.weakenAll(G);
      for(const o of gone){toast("✨ "+Trouble.kinds[o.kind].name+" 사라짐!", "#a4dc9e");G.stats.cleansed=(G.stats.cleansed||0)+1;}
      if(G.troubles.length)toast("⚡ 남은 방해물 "+G.troubles.length+"개가 약해졌어요 (느려지고 효과 절반)", "#a4dc9e");
      for(let i=0;i<gone.length;i++) if(Math.random()<CFG.TROUBLE_DROP) addBag(null,"방해물이 떨어뜨린");
    }else if(!res.correct && (G.mode==="solo" || (G.mode==="practice"&&G.st.practiceQuiz)) && (!res.timeout || G.st.timeoutPenalty)){
      summon("영어 오답");
      G.cleanseAt=G.t+CFG.TROUBLE_QUIZ_DELAY;
    }
    if(cleanseOnly && G.troubles.length)G.cleanseAt=G.t+CFG.TROUBLE_QUIZ_DELAY;
    if (G.mode === "solo") {
      applySolo(res.correct, res.timeout);
      // 가지고 있던 벌칙이 다음 구간 지형과 합쳐 갈 수 없게 만들면, 가장 최근 것부터 잠시 내려놓음
      while (G.penalties.length && !segmentOK(G.penalties)) {
        const k = G.penalties.pop(); toast(`지형 때문에 ${PENALTIES[k].name} 효과가 사라졌어요`, "#e0b04a");
      }
    }
    else if (G.mode === "multi" && !(res.correct && hadTrouble)) await applyMulti(res.correct, res.timeout);
    if (G!==active || G.ended) return;
    G.quiz = false; G.last = performance.now();
    save();
  }

  // 정답/오답 뒤 상태 변화 미리 보여 주기 (문제 카드 오른쪽 아래 태그)
  function previewEffect(ok, timeout) {
    if (G.mode === "solo") {
      if (ok) {
        const n = G.penalties.length;
        const extra = G.st.streakBonus && (G.stats.streak + 1) % 3 === 0 ? 1 : 0;
        return n ? `벌칙 −${Math.min(n, 1 + extra)}` : "벌칙 없음 ✓";
      }
      if (timeout && !G.st.timeoutPenalty) return "미응답 기록";
      return G.penalties.length >= G.st.penaltyCap ? "벌칙 상한 (유지)" : "벌칙 +1";
    }
    if (G.mode === "multi") {
      if (ok) return G.queue || G.effects.length ? "방해 1개 제거" : G.shield ? "방어 유지" : "방어 +1";
      return G.stats.sent >= CFG.SEND_CAP ? "발송 상한" : "방해 카드 획득!";
    }
    return "";
  }

  function applySolo(ok, timeout) {
    if (ok) {
      let n = 1;
      if (G.st.streakBonus && G.stats.streak > 0 && G.stats.streak % 3 === 0) n = 2;   // 정답 3연속 → 1개 더 해제
      for (let i = 0; i < n && G.penalties.length; i++) { const k = G.penalties.shift(); toast(`${PENALTIES[k].icon} ${PENALTIES[k].name} 해제!`, "#9cc46b"); }
      return;
    }
    if (timeout && !G.st.timeoutPenalty) return;
    addPenalty();
  }

  // 지역 시작점으로 돌아가 벌칙 없이 다시 시작 (이 지역 안전 발판 문제도 다시 열림)
  function respawn(why) {
    const p = G.p;
    G.respawnAt = 0;
    const r = World.regionAt(Math.min(p.y + p.h, G.lastSafe ? G.lastSafe.y + p.h : p.y + p.h));
    const reg = Math.max(0, Math.min(r, G.region));
    const st = reg === 0 ? World.floor : World.main.find((pl) => pl.region === reg) || World.floor;
    p.x = st === World.floor ? CFG.W / 2 - p.w / 2 : st.x + st.w / 2 - p.w / 2;
    p.y = (st === World.floor ? CFG.WORLD_H : st.y) - p.h;
    p.vx = p.vy = 0; p.onGround = false; p.charging = false; p.lastLandY = p.y + p.h;
    G.penalties = []; G.slowUntil=G.mistUntil=G.frostUntil=G.vortexUntil=G.sparkUntil=G.anchorUntil=0;G.troubles=[]; G.cleanseAt=Infinity; G.nextTrouble=G.t+troubleInterval(G.st, G.region);
    for (const s of World.safes) if (s.region === reg) G.visitedSafe.delete(s.id);
    G.region = reg; G.regionBanner = { i: reg, t: 2.5 };
    G.camY = Math.max(0, p.y - CFG.H * 0.6);
    G.stats.restarts = (G.stats.restarts || 0) + 1;
    toast(why === "full" ? `벌칙이 가득 차서 ${REGIONS[reg].name} 시작점에서 다시 시작해요` : `${REGIONS[reg].name} 시작점에서 다시 시작해요`, "#f2c14e");
    toast("벌칙이 모두 사라졌어요 — 다시 도전!", "#9cc46b");
    save();
  }

  // 지금 벌칙으로 다음 안전 발판까지 갈 수 있는지 (실제 점프 물리로 확인) — 갇힘 방지
  function modsFor(list) {
    const m = {};
    if (list.includes("slip")) m.slip = true;
    if (list.includes("boots")) m.boots = true;
    if (list.includes("headwind")) m.headwind = 0.9;
    return m;
  }
  function segmentOK(list) {
    const m = modsFor(list);
    if (!m.slip && !m.boots && !m.headwind) return true;
    const M = World.main, feet = G.p.y + G.p.h;
    let i = 0;
    for (let k = 0; k < M.length; k++) if (M[k].y >= feet - 4) i = k;
    let end = M.length - 1;
    for (let k = i + 1; k < M.length; k++) if (M[k].safe && !G.visitedSafe.has(M[k].id)) { end = k; break; }
    for (let k = i; k < end; k++) if (!linkOK(M[k], M[k + 1], m)) return false;
    return true;
  }
  function linkOK(from, to, m) {
    const PW = CFG.PLAYER_W, PH = CFG.PLAYER_H;
    const x0 = Math.max(0, from.x), x1 = Math.min(CFG.W - PW, from.x + from.w - PW);
    const route=World.geometricRoutes.find(z=>z.source===from.id&&z.target===to.id);
    const slope=route?.kind==="slope"?World.byId.get(route.tech):null;
    if(route?.kind==="lift"){
      const lift=World.byId.get(route.tech);if(!lift)return false;
      const ox=lift.x,oy=lift.y;let enter=false,exit=false;
      const jump=(a,b)=>{const ax0=Math.max(0,a.x),ax1=Math.min(CFG.W-PW,a.x+a.w-PW);for(const dir of [1,-1,0])for(let ki=0;ki<=16;ki++)for(let q=0;q<=4;q++){const z=Physics.simulate(World,ax0+(ax1-ax0)*q/4,a.y-PH,dir,ki/16,260,{bumpers:true,headwind:m.headwind,mods:m});if(z.plat===b)return true;}return false;};
      for(const k of [1,0,-1]){lift.x=lift.baseX+k*(lift.range||0);lift.y=lift.baseY+k*(lift.rangeY||0);enter=enter||jump(from,lift);exit=exit||jump(lift,to);}
      lift.x=ox;lift.y=oy;return enter&&exit;
    }
    for (const dir of [1, -1, 0]) for (let ki = 0; ki <= 16; ki++) for (let s = 0; s <= 4; s++) {
      const r = Physics.simulate(World, x0 + (x1 - x0) * s / 4, (from === World.floor ? CFG.WORLD_H : from.y) - PH, dir, ki / 16, 300, { bumpers: true, headwind: m.headwind, mods: m });
      if(r.plat===to)return true;
      if(slope&&r.plat===slope){const q=Physics.newPlayer(r.x,r.y);q.onGround=true;q.ground=slope;q.vx=slope.slope.dir*1.6;
       for(let f=0;f<260;f++){Physics.step(q,{}, {near:World.near.bind(World),floor:World.floor},m,f/60);if(q.onGround&&q.ground===to)return true;if(q.y>to.y+80)break;}}
    }
    return false;
  }
  function addPenalty() {
    if (G.feathers > 0) { G.feathers--; toast("🪶 보관한 깃털이 벌칙을 막았어요", "#9cc46b"); return; }
    if (G.penalties.length >= G.st.penaltyCap) { toast("벌칙 상한 — 유지", "#e0b04a"); return; }
    const key = REGIONS[G.region].key;
    const pool = Object.keys(PENALTIES).filter((k) => !G.penalties.includes(k)
      && !(k === "slip" && (key === "ice" || key === "summit"))   // 얼음 지형 + 미끄럼 반지는 너무 가혹해서 제외
      && !(k === "boots" && key === "cloud"));                    // 작은 구름 발판 + 걷기 불가 제외
    // 맵 지형과 합쳐서 다음 안전 발판까지 갈 수 없게 되는 카드는 추첨에서 뺌 (설계서 4쪽)
    const shuffled = pool.sort(() => Math.random() - 0.5);
    const k = shuffled.find((c) => segmentOK(G.penalties.concat(c)));
    if (!k) { toast("이 구간에서는 벌칙을 더 받지 않아요", "#e0b04a"); return; }
    G.penalties.push(k);
    toast(`${PENALTIES[k].icon} 벌칙: ${PENALTIES[k].name}`, "#e07a5f");
  }

  // ---------------- 대전: 방해와 방어 ----------------
  async function applyMulti(ok, timeout) {
    if (ok) {
      if (G.queue) { toast(`🛡️ ${ATTACKS[G.queue.card].name} 막음!`, "#9cc46b"); G.queue = null; }
      else if (G.effects.length) { const e = G.effects.shift(); toast(`✨ ${ATTACKS[e.card].name} 해제!`, "#9cc46b"); }
      else if (!G.shield) { G.shield = 1; toast("🛡️ 방어 1회 충전", "#7fb6e8"); Sound.play("shield"); }
      return;
    }
    if (G.stats.sent >= CFG.SEND_CAP) { toast("이번 판 방해 발송 상한", "#e0b04a"); return; }
    const card = Object.keys(ATTACKS)[Math.floor(Math.random() * Object.keys(ATTACKS).length)];
    const target = await App.pickTarget(card, G.net.opponents());
    if (!G || !target) return;
    G.stats.sent++;
    G.net.sendAttack(target, card);
    Sound.play("attack");
    toast(`${ATTACKS[card].icon} ${target.label}에게 ${ATTACKS[card].name} 보냄`, "#d6c29a");
  }

  // 상대가 보낸 방해 받기
  function receiveAttack(a) {
    if (!G || G.ended || !ATTACKS[a.card]) return "gone";
    const now = G.t * 1000;
    G.stats.received++;
    if (G.shield) { G.shield = 0; G.stats.blocked++; toast(`🛡️ ${a.fromLabel}의 ${ATTACKS[a.card].name} 방어!`, "#7fb6e8"); Sound.play("shield"); return "blocked"; }
    if (now - G.lastHit < CFG.HIT_PROTECT_MS) { toast("재피격 보호 중 — 방해 무효", "#aaa"); return "protected"; }
    if (G.queue || G.effects.length) return "busy";           // 한 번에 1효과, 대기열 1개
    G.queue = { card: a.card, from: a.fromLabel, warnUntil: now + CFG.ATTACK_WARN_MS, armed: false };
    Sound.play("attack");
    return "queued";
  }
  function activate(q) {
    const A = ATTACKS[q.card], now = G.t * 1000;
    const e = { card: q.card, from: q.from };
    if (A.ms) e.until = now + A.ms;
    if(q.card==="chaser" || A.trouble) { summon("상대 방해",A.trouble||"wisp"); } else G.effects.push(e);
    G.queue = null; G.lastHit = now;
    if (q.card === "fakewarn") G.warnSeed = Math.random() * 1000;
    toast(`${A.icon} ${A.name}! (${q.from})`, "#c792ea");
  }
  function consume(card) {
    const i = G.effects.findIndex((e) => e.card === card);
    if (i >= 0) G.effects.splice(i, 1);
  }

  function addBag(kind, why) {
    if (!G) return;
    const keys = Object.keys(BAG);
    // 방해물이 있으면 깃털·수정이 조금 더 잘 나와요
    const k = kind || (G.troubles.length && Math.random() < 0.5 ? (Math.random() < 0.5 ? "feather" : "crystal") : keys[Math.floor(Math.random() * keys.length)]);
    if (G.bag.length >= CFG.BAG_MAX) { toast(`가방이 꽉 찼어요 (${BAG[k].name}을 못 담았어요)`, "#c9b98a"); return; }
    G.bag.push(k); Sound.play("coin");
    toast(`🎒 ${why ? why + " " : ""}${BAG[k].name}! ${G.bag.length}번 키로 사용 · ${BAG[k].desc}`, "#f2c14e");
  }
  function useBag(i) {
    if (!G || G.ended || G.quiz || G.paused) return;
    const k = G.bag[i]; if (!k) return;
    if (k === "feather") {
      if (G.troubles.length) { const o = Trouble.cleanse(G); toast("🪶 정화의 깃털: " + Trouble.kinds[o.kind].name + " 사라짐!", "#9cc46b"); G.stats.cleansed = (G.stats.cleansed || 0) + 1; }
      else if (G.mode === "solo" && G.penalties.length) { const p = G.penalties.shift(); toast(`🪶 정화의 깃털: ${PENALTIES[p].name} 해제`, "#9cc46b"); }
      else { toast("지금은 없앨 방해물이 없어요 — 아껴 둘게요", "#c9b98a"); return; }
    } else if (k === "cape") { G.shieldUntil = G.t + 8; toast("🧥 수호 망토: 8초 동안 방해물 무시!", "#9cc46b"); }
    else if (k === "crystal") {
      if (!G.troubles.length) { toast("지금은 얼릴 방해물이 없어요 — 아껴 둘게요", "#c9b98a"); return; }
      G.freezeUntil = G.t + 6; toast("💎 정지 수정: 6초 동안 방해물이 얼어붙어요!", "#9cc46b");
    }
    G.bag.splice(i, 1); Sound.play("right"); save();
  }
  function updateBag() {
    const bar = document.getElementById("bag"); if (!bar) return;
    bar.querySelectorAll("button").forEach((b, i) => {
      const k = G.bag[i], key = k || "";
      if (b.dataset.k !== key) { b.dataset.k = key; b.innerHTML = k ? `<img src="${BAG[k].icon}" alt=""><small>${i + 1}</small>` : `<small>${i + 1}</small>`; b.title = k ? `${BAG[k].name} — ${BAG[k].desc}` : "빈 칸"; }
      b.disabled = !k;
    });
    const sh = document.getElementById("bagState");
    if (sh) { const a = []; if (G.shieldUntil > G.t) a.push("🧥 " + Math.ceil(G.shieldUntil - G.t)); if (G.freezeUntil > G.t) a.push("💎 " + Math.ceil(G.freezeUntil - G.t)); sh.textContent = a.join("  "); }
  }

  // ---------------- 수집품 · 비밀 통로 · 정상 ----------------
  function collect(it) {
    G.collected.add(it.id);
    Sound.play("coin");
    const name = it.type === "coin" ? "은화" : it.type === "glimmer" ? "떠도는 별빛 조각" : REGIONS[it.region].itemName;
    toast(`✦ ${name} 획득!`, "#f2c14e");
    App.addCollection(G, it.type);
    if (it.type === "coin") { G.coinCount = (G.coinCount || 0) + 1; if (G.coinCount % CFG.COINS_PER_ITEM === 0) addBag(null, `은화 ${CFG.COINS_PER_ITEM}개로 얻은`); }
    else addBag(null, name + "에서 나온");
    if(it.type==="glimmer"&&[...G.collected].filter(id=>id.startsWith("glimmer_")).length>=4)unlock("glimmer4");
  }
  async function onSecret(s) {
    Sound.play("coin");
    toast("✦ 비밀 통로 발견!", "#f2c14e");
    if (G.secrets.size >= 3) unlock("secret3");
    App.addCollection(G, "secret");
    if (G.mode === "practice") return;
    // 보너스 문제: 맞히면 정화의 깃털
    G.quiz = true; G.input.charge = false;
    const q = Quiz.next(G.bank, s.region);
    if (q) {
      const res = await Quiz.ask(q, { no: 0, time: G.st.quizTime, title: "✦ 비밀 통로 보너스 문제 — 맞히면 정화의 깃털", tts: !App.prefs.noTTS,
        effect: (ok) => (ok ? "정화의 깃털 획득" : "보너스 실패 (벌칙 없음)") });
      if (!G) return;
      if (res.correct) {
        App.addCollection(G, "feather");
        if(G.troubles.length){const o=Trouble.cleanse(G); toast("정화의 깃털: "+Trouble.kinds[o.kind].name+" 해제", "#9cc46b");}
        if (G.mode === "solo" && G.penalties.length) { const k = G.penalties.shift(); toast(`🪶 깃털로 ${PENALTIES[k].name} 해제`, "#9cc46b"); }
        else if (G.mode === "multi") { if (G.queue) G.queue = null; else if (G.effects.length) G.effects.shift(); else G.shield = 1; toast("🪶 정화의 깃털!", "#9cc46b"); }
        else { G.feathers++; toast("🪶 정화의 깃털 보관 (다음 벌칙 때 자동 사용)", "#9cc46b"); }
      }
    }
    if (!G) return;
    G.quiz = false; G.last = performance.now();
  }
  async function onSummit() {
    if (G.ended) return;
    unlock("legend");
    if (G.stats.falls === 0) unlock("perfect");
    Sound.play("win");
    if (G.mode === "multi" && G.net) await G.net.claimWin();
    end("summit");
  }

  function unlock(k) {
    if (G.ach.has(k) || G.mode === "practice") return;
    G.ach.add(k);
    toast(`🏆 업적: ${ACHIEVEMENTS[k].name}`, "#f2c14e");
    App.unlock(G, k);
  }

  function saveState() {
    const p = G.p;
    const stand = p.onGround ? { x: p.x, y: p.y } : G.lastSafe || { x: p.x, y: p.y };
    return { mapVersion:CFG.MAP_VERSION, troubles:G.troubles.map(o=>o.kind), nextTrouble:Number.isFinite(G.nextTrouble)?Math.max(5,G.nextTrouble-G.t):null, x: stand.x, y: stand.y, penalties: G.penalties, visitedSafe: [...G.visitedSafe], collected: [...G.collected], secrets: [...G.secrets],
      stats: G.stats, feathers: G.feathers, bag: G.bag, coinCount: G.coinCount, runId: G.runId, playMs: G.playMs, t: Date.now(), mode: G.mode };
  }
  function save() {
    if (!G || G.mode === "practice") return;
    if (G.p.onGround) G.lastSafe = { x: G.p.x, y: G.p.y };
    G.savedAt = Date.now();
    App.saveRun(G, saveState(), false);
  }

  function end(reason) {
    if (!G || G.ended) return;
    G.ended = true;
    G.input.charge = false;
    const summary = {
      reason, mode: G.mode, runId: G.runId, height: World.heightM(G.p.y + G.p.h), best: G.stats.best, falls: G.stats.falls,
      asked: G.stats.asked, correct: G.stats.correct, noAns: G.stats.noAns, wrong: G.stats.wrong, maxStreak: G.stats.maxStreak,
      collected: [...G.collected], secrets: [...G.secrets], ach: [...G.ach], playMs: Math.round(G.playMs), summit: reason === "summit",
      cleansed:G.stats.cleansed||0, sent: G.stats.sent, received: G.stats.received, blocked: G.stats.blocked, penalties: G.penalties.slice(),
    };
    const state = saveState();
    const g = G;
    setTimeout(() => { App.saveRun(g, state, true, summary); stop(); App.showResult(summary, g); }, reason === "summit" ? 1600 : 0);
  }

  // ---------------- 그리기 ----------------
  function resize() {
    const c = canvas(); if (!c) return;
    const box = c.parentElement.getBoundingClientRect();
    const k = Math.min(box.width / CFG.W, box.height / CFG.H);
    c.style.width = Math.floor(CFG.W * k) + "px"; c.style.height = Math.floor(CFG.H * k) + "px";
    const buttons=document.querySelector(".topbtns");
    if(buttons){buttons.style.top=Math.max(0, (box.height-CFG.H*k)/2 + (prefs().bigText?44:35)*k+7)+"px";buttons.style.right=Math.max(8,(box.width-CFG.W*k)/2+12)+"px";}

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(CFG.W * Math.max(1, Math.round(k * dpr))); c.height = Math.round(CFG.H * Math.max(1, Math.round(k * dpr)));
  }

  function render(dt) {
    const c = canvas(), g = c.getContext("2d");
    const p = G.p, t = G.t;
    g.setTransform(c.width / CFG.W, 0, 0, c.height / CFG.H, 0, 0);
    g.imageSmoothingEnabled = false;
    // 카메라: 연속 스크롤 (층별 문 없음)
    const target = Math.max(-190, Math.min(CFG.WORLD_H - CFG.H + 40, p.y - CFG.H * 0.58));   // 정상 표식이 잘리지 않게 맨 위는 조금 더
    G.camY += (target - G.camY) * Math.min(1, dt * 7);
    let sx = 0, sy = 0;
    if (G.shake > 0) { sx = (Math.random() - 0.5) * G.shake; sy = (Math.random() - 0.5) * G.shake; G.shake = Math.max(0, G.shake - dt * 30); }
    const cam = G.camY;
    Art.background(g, cam, t);
    g.save(); g.translate(sx, -cam + sy);

    const vis = World.near(cam - 60, cam + CFG.H + 60); CC0Art.structureBack(g,cam,t);
    // 물기둥
    for (const w of World.water) {
      if (w.y1 < cam || w.y0 > cam + CFG.H) continue;
      const ph = World.waterPhase(w, t);
      if (ph.s === "warn") { g.fillStyle = `rgba(127,224,216,${0.15 + 0.2 * Math.sin(t * 20)})`; g.fillRect(w.x, w.y1 - 20, w.w, 20); g.fillStyle = "#7fe0d8"; g.font = "bold 14px sans-serif"; g.textAlign = "center"; g.fillText("▲", w.x + w.w / 2, w.y1 - 26); }
      if (ph.s === "up") { const hh = (w.y1 - w.y0) * Math.min(1, ph.k * 3); g.fillStyle = "rgba(90,190,200,0.55)"; g.fillRect(w.x, w.y1 - hh, w.w, hh); g.fillStyle = "rgba(220,255,255,0.6)"; g.fillRect(w.x, w.y1 - hh, w.w, 3); }
      g.fillStyle = "#2a3a3e"; g.fillRect(w.x - 4, w.y1, w.w + 8, 10);
    }
    // 발판
    const fake = G.penalties.includes("fakewarn") || G.effects.some((e) => e.card === "fakewarn");
    for (const pl of vis) {
      if (pl === World.floor) {
        if (Art.has("tile_forest")) Art.platform(g, { x: 0, y: pl.y, w: CFG.W, h: 72, type: "stone", region: 0 }, 0, pl.y, t, {});
        else { g.fillStyle = "#2d3a26"; g.fillRect(0, pl.y, CFG.W, 200); g.fillStyle = "#5b7a45"; g.fillRect(0, pl.y, CFG.W, 4); }
        continue;
      }
      if(pl.slope){Art.slope(g,pl,t);continue;}
      if((pl.fragile||pl.crumble)&&!pl.solid){Scenario.drawFragile(g,pl,t);continue;}
      
      if(pl.barrier==="terrain"){
        CC0Art.wall(g,pl,t);
        if(prefs().contrast){g.strokeStyle="#fff";g.strokeRect(pl.x+1,pl.y+1,pl.w-2,pl.h-2);}
        CC0Art.terrain(g,pl,t); CC0Art.structureTrim(g,pl,t);
      }else if(pl.barrier){
        Art.platform(g,pl,pl.x,pl.y,t,{contrast:prefs().contrast});g.strokeStyle=REGIONS[pl.region].edge;g.lineWidth=2;g.strokeRect(pl.x+1,pl.y+1,pl.w-2,pl.h-2);
        g.fillStyle=REGIONS[pl.region].edge;
        for(let j=5;j<pl.h-4;j+=12){g.fillRect(pl.x+5,pl.y+j,pl.w-10,2);}
        CC0Art.draw(g,"warning",pl.x+pl.w/2-12,pl.y-24,24,24,.95);
        if(pl.region===3)CC0Art.draw(g,"hazard_panel",pl.x+pl.w/2-13,pl.y+7,26,26,.85);
      }else if(pl.reveal){const close=Math.hypot(p.x+p.w/2-pl.x-pl.w/2,p.y+p.h/2-pl.y)<pl.reveal.near;const visible=close||Math.sin((t+pl.reveal.phase)*2*Math.PI/pl.reveal.period)>.1;g.save();g.globalAlpha=visible?1:.22;Art.platform(g,pl,pl.x,pl.y,t,{contrast:prefs().contrast});g.restore();if(!visible){g.strokeStyle="rgba(196,217,240,.48)";g.setLineDash([3,4]);g.strokeRect(pl.x+1,pl.y+1,pl.w-2,pl.h-2);g.setLineDash([]);}}else Art.platform(g, pl, pl.x, pl.y, t, { contrast: prefs().contrast });
      if(pl.surface)Art.surface(g,pl,t);if(pl.rebound)Art.rebound(g,pl,t);
      if(pl.geometric==="start"||pl.geometric==="landing"){
       const next=World.geometricRoutes.find(a=>a.source===pl.id),z=next||World.geometricRoutes.find(a=>a.target===pl.id);
       if(z){const label=next?(z.kind==="slope"?"◆ 경사 ":z.kind==="rebound"?"◆ 반동 ":"◆ 승강 진입 ")+(z.direction>0?"→":"←"):"◆ 연결 착지";g.save();g.font="bold 10px sans-serif";g.textAlign="center";const w=g.measureText(label).width+10,dy=pl.complexTransition==="crumble"?48:27;g.fillStyle="rgba(13,17,29,.82)";g.fillRect(pl.x+pl.w/2-w/2,pl.y-dy,w,15);g.fillStyle=next?"#f8d781":"#9de6d2";g.fillText(label,pl.x+pl.w/2,pl.y-dy+12);g.restore();}
      }if(pl.reboundStart){g.save();g.fillStyle="#f8d781";g.font="bold 10px sans-serif";g.textAlign="center";g.fillText(pl.reboundStart.direction>0?"반동 출발 →":"← 반동 출발",pl.x+pl.w/2,pl.y-5);g.restore();}
      if(pl.structureMove&&!pl.branch){g.fillStyle=REGIONS[pl.region].edge;g.font="bold 10px sans-serif";g.textAlign="center";g.fillText(pl.geometric==="requiredLift"?(pl.move?.axis==="diag"?"◆ 필수 대각 이송":"◆ 필수 승강"):pl.move?.axis==="y"?"↕ 승강":pl.move?.axis==="diag"?"↗ 대각 이동":"◀ 이동 ▶",pl.x+pl.w/2,pl.y-5);}
      if(pl.technical&&!pl.branch){g.fillStyle=REGIONS[pl.region].edge;g.fillRect(pl.x+2,pl.y,3,8);g.fillRect(pl.x+pl.w-5,pl.y,3,8);}
      if(pl.branch){
        g.fillStyle="#82d9df";g.fillRect(pl.x+3,pl.y+3,5,5);
        if(pl.fragilePhase==="warn"||pl.crumblePhase==="warn"||pl.crumblePhase==="armed")Scenario.drawFragile(g,pl,t);
        else{g.font="bold 10px sans-serif";g.textAlign="left";g.fillText(pl.reboundTarget?"◆ 반동 보너스":pl.crumble?"◆ 붕괴 발판":pl.fragile?"◆ 시간 발판":pl.move?.axis==="y"?"◆ 승강 발판":pl.move?.axis==="diag"?"◆ 대각 이동":pl.structureMove?"◆ 이동 보너스":"◆ 보너스 경로",pl.x,pl.y-5);}
      }
      if(pl.crumble&&!pl.branch)Scenario.drawFragile(g,pl,t);
      if(World.complexRegions.some(c=>c.throat?.host===pl.id||c.extraThroat?.host===pl.id||c.internalThroats?.some(t=>t.host===pl.id))){const cave=World.complexRegions.flatMap(a=>[a.connectedPassage,...(a.auxConnectedPassages||[])]).filter(Boolean).find(q=>q.host===pl.id);g.save();g.font="bold 10px sans-serif";g.textAlign="center";g.fillStyle="#a9e8d9";g.fillText(cave?(cave.shape==="low-ceiling"?"◆ 낮은 천장":"◆ 굴곡 회랑"):"◆ 좁은 통로",pl.x+pl.w/2,pl.y-(pl.geometric==="landing"?(pl.crumble?67:42):pl.crumble?22:6));g.restore();}
      if (pl.safe) {
        Art.lantern(g, pl, pl.x, pl.y, t, G.visitedSafe.has(pl.id));
        const idx=World.main.indexOf(pl),next=World.main[idx+1];if(next)CC0Art.draw(g,next.x+next.w/2>pl.x+pl.w/2?"sign_right":"sign_left",pl.x+6,pl.y-36,36,36,.85);
      }
      if (pl.goal) Art.goal(g, pl, pl.x, pl.y, t);
      if (fake && hash(pl.id + Math.floor(t / 2.5) + G.warnSeed) % 3 === 0) {   // 가짜 경고 (충돌은 정상)
        g.fillStyle = "#f2c14e"; g.beginPath(); g.moveTo(pl.x + pl.w / 2, pl.y - 22); g.lineTo(pl.x + pl.w / 2 + 10, pl.y - 4); g.lineTo(pl.x + pl.w / 2 - 10, pl.y - 4); g.fill();
        g.fillStyle = "#1b1b1b"; g.font = "bold 12px sans-serif"; g.textAlign = "center"; g.fillText("!", pl.x + pl.w / 2, pl.y - 7);
      }
    }
    Scenario.draw(g,cam,t,G);
    for (const b of World.bumpers) if (b.y > cam - 30 && b.y < cam + CFG.H + 30) (b.kind && b.kind!=="gear") ? Trouble.drawFixed(g,b,t) : Art.gear(g, b, b.x, b.y, t);
    for (const it of World.items) if (!G.collected.has(it.id) && it.y > cam - 30 && it.y < cam + CFG.H + 30) Art.item(g, it.type, it.x, it.y, t);
    for (const s of World.secrets) {
      if (s.y > cam + CFG.H || s.y + s.h < cam) continue;
      const d = Math.hypot((p.x + p.w / 2) - (s.x + s.w / 2), (p.y + p.h / 2) - (s.y + s.h / 2));
      const reveal = G.secrets.has(s.id) ? 1 : Math.max(0, Math.min(1, (150 - d) / 90));
      Art.secret(g, s, s.x, s.y, reveal, G.secrets.has(s.id));
    }
    // 강풍 표시
    const ws = World.windState(p.y, t);
    if (ws && ws.dir) {
      g.strokeStyle = "rgba(230,230,255,0.25)"; g.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const yy = ws.zone.y0 + ((i * 337) % (ws.zone.y1 - ws.zone.y0));
        if (yy < cam || yy > cam + CFG.H) continue;
        const xx = ((i * 211 + t * 160 * ws.dir) % (CFG.W + 80) + CFG.W + 80) % (CFG.W + 80) - 40;
        if (!Art.wind(g, xx, yy, ws.dir, 0.55)) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 30 * ws.dir, yy); g.lineTo(xx + 22 * ws.dir, yy - 5); g.stroke(); }
      }
    }
    // 다른 학생 (충돌 없음, 반투명)
    if (G.net) for (const o of G.net.ghosts()) {
      if (o.y < cam - 60 || o.y > cam + CFG.H + 60) { o.offscreen = true; continue; }
      o.offscreen = false;
      Art.player(g, o, o.x, o.y, t, { alpha: 0.55, color: o.color, label: o.label });
    }
    // 연습 모드: 궤적 안내 (점프 장갑)
    if (p.charging && (G.mode === "practice" && prefs().guide !== false)) {
      const k = Math.max(0, Math.min(1, (p.chargeT - CFG.CHARGE_MIN) / (CFG.CHARGE_MAX - CFG.CHARGE_MIN)));
      const dir = G.input.left ? -1 : G.input.right ? 1 : 0;
      const r = Physics.simulate(World, p.x, p.y, dir, k, 200, { path: true, mods: mods() });
      g.fillStyle = "rgba(255,255,255,0.6)";
      r.path.forEach((pt, i) => { if (i % 3 === 0) g.fillRect(pt[0] - 1.5, pt[1] - 1.5, 3, 3); });
    }
    for(const o of G.troubles)Trouble.draw(g,o,t);
    if(G.shieldUntil>G.t){g.save();g.strokeStyle=`rgba(242,193,78,${0.55+0.3*Math.sin(G.t*8)})`;g.lineWidth=3;g.beginPath();g.arc(p.x+p.w/2,p.y+p.h/2,26,0,Math.PI*2);g.stroke();g.restore();}
    const prof = App.profile || {};
    Art.player(g, p, p.x, p.y, t, { color: prefs().hood || "#c0603a", crown: prof.crown, cape: G.collected.has("i2") || (prof.collection && prof.collection.cape) });
    g.restore();

    // 안개 (희미한 안개 벌칙 15% / 짧은 안개 방해 보라색) · 늪 지역 옅은 안개
    const mist = G.penalties.includes("mist") || t < (G.mistUntil||0);
    const fog = G.effects.some((e) => e.card === "fog");
    const swamp = REGIONS[World.regionAt(p.y)].key === "swamp";
    if (mist || fog || swamp) {
      vignette(g, fog ? "120,60,170" : "200,200,210", fog ? 0.6 : mist ? 0.5 : 0.25, mist || fog ? 0.15 : 0.1);
      Art.mist(g, t, fog || mist ? 0.9 : 0.45);
    }
    drawHUD(g, dt);
  }

  function vignette(g, rgb, a, edge) {
    const ex = CFG.W * edge, ey = CFG.H * edge;
    const mk = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); return gr; };
    g.fillStyle = mk(0, 0, ex, 0); g.fillRect(0, 0, ex, CFG.H);
    g.fillStyle = mk(CFG.W, 0, CFG.W - ex, 0); g.fillRect(CFG.W - ex, 0, ex, CFG.H);
    g.fillStyle = mk(0, 0, 0, ey); g.fillRect(0, 0, CFG.W, ey);
    g.fillStyle = mk(0, CFG.H, 0, CFG.H - ey); g.fillRect(0, CFG.H - ey, CFG.W, ey);
  }

  function drawHUD(g, dt) {
    const p = G.p, s = G.stats;
    const big = prefs().bigText ? 1.25 : 1;
    // 위쪽 기록 줄 (설계서 3쪽 시안)
    g.fillStyle = "rgba(10,8,16,0.72)"; g.fillRect(0, 0, CFG.W, 34 * big);
    g.font = `bold ${15 * big}px "Galmuri11", monospace, sans-serif`; g.textAlign = "left"; g.fillStyle = "#f2c14e";
    const now = World.heightM(p.y + p.h);
    const parts = [`▲ 최고 ${s.best}m`, `현재 ${now}m`, `▼ 추락 ${s.falls}`, `영어 ${s.correct}/${s.asked}`];
    if (G.mode === "solo") parts.push(`벌칙 ${G.penalties.length}`);
    if (G.mode === "multi") parts.push(`🛡️ ${G.shield ? "방어 1" : "방어 0"}`);
    let x = 12;
    parts.forEach((t, i) => { g.fillStyle = i === 0 ? "#f2c14e" : "#e8e4f0"; g.fillText(t, x, 23 * big); x += g.measureText(t).width + 22; });
    g.textAlign = "right"; g.fillStyle = "#9b95ad";
    let right = REGIONS[G.region].name;
    if (G.st.sessionMin && G.mode !== "practice") { const left = Math.max(0, G.st.sessionMin * 60 - G.playMs / 1000); right += `  ⏱ ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`; }
    g.fillText(right, CFG.W - 12, 23 * big);

    // 벌칙/방해 카드 아이콘
    let iy = 44 * big;
    g.textAlign = "left"; g.font = `${13 * big}px sans-serif`;
    const cards = G.penalties.map((k) => ({ icon: PENALTIES[k].icon, name: PENALTIES[k].name, c: "#e07a5f" }))
      .concat(G.effects.map((e) => ({ icon: ATTACKS[e.card].icon, name: ATTACKS[e.card].name + (e.until ? ` ${Math.ceil((e.until - G.t * 1000) / 1000)}초` : ""), c: "#c792ea" }))).concat(G.troubles.map(o=>({icon:"◆",name:Trouble.kinds[o.kind].name+" · "+Trouble.kinds[o.kind].desc,c:Trouble.kinds[o.kind].color})));
    for (const cd of cards) {
      const w = g.measureText(cd.icon + " " + cd.name).width + 14;
      g.fillStyle = "rgba(10,8,16,0.7)"; g.fillRect(10, iy, w, 22 * big); g.fillStyle = cd.c; g.fillRect(10, iy, 3, 22 * big);
      g.fillStyle = "#fff"; g.fillText(cd.icon + " " + cd.name, 18, iy + 16 * big); iy += 26 * big;
    }
    if (G.queue) {
      const warn = !G.queue.armed;
      g.fillStyle = warn ? `rgba(199,146,234,${0.5 + 0.5 * Math.sin(G.t * 20)})` : "rgba(199,146,234,0.8)";
      const txt = warn ? `⚠ ${G.queue.from}의 방해가 와요! ${ATTACKS[G.queue.card].icon}` : `⏳ 다음 착지 뒤 ${ATTACKS[G.queue.card].name}`;
      g.fillRect(10, iy, g.measureText(txt).width + 16, 22 * big); g.fillStyle = "#1b1030"; g.fillText(txt, 18, iy + 16 * big);
    }

    if(G.mode!=="practice"||G.st.practiceQuiz){
      const text=G.troubles.length ? "방해물 "+G.troubles.length+"/"+Trouble.capFor(G)+" · 영어 정답마다 모두 약해짐 · Q 정화 문제" : Number.isFinite(G.nextTrouble)?"다음 방해물까지 "+Math.max(0,Math.ceil(G.nextTrouble-G.t))+"초":"시간 방해 꺼짐 · 오답 방해는 활성";
      g.font=`bold ${13*big}px sans-serif`;g.textAlign="left";g.fillStyle="rgba(10,8,16,.82)";g.fillRect(10,iy+28,g.measureText(text).width+18,22*big);g.fillStyle=G.troubles.length?"#d6a4e8":"#a9c4d0";g.fillText(text,19,iy+28+16*big);
    }
    const nearby=Scenario.nearest(G.p,220);
    if(nearby){
      const state=Scenario.state(nearby,G.t),off=G.scenarioDisabled?.[nearby.id]>G.t;const msg=Scenario.info[nearby.kind].name+" · "+(off?"정화됨":state.active?"작동 중":state.warn?"곧 작동":"대기 중")+" · "+Scenario.info[nearby.kind].hint;
      g.font=`bold ${12*big}px sans-serif`;g.textAlign="center";
      g.fillStyle="rgba(15,17,29,.8)";g.fillRect(CFG.W/2-g.measureText(msg).width/2-9,36*big,g.measureText(msg).width+18,21*big);
      g.fillStyle="#f0d094";g.fillText(msg,CFG.W/2,51*big);
    }
    const area=World.complexRegions?.find(z=>p.y+p.h<=z.bottom+50&&p.y+p.h>=z.top-30);
    if(area){const stages=area.steps.map(id=>World.geometricRoutes.find(z=>z.id===id)).filter(Boolean),feet=p.y+p.h;
      let chamber=stages.find(z=>p.ground?.id===z.source)||stages.find(z=>p.ground?.id===z.tech)||stages.find(z=>feet>=z.top-20&&feet<=z.bottom+25)||stages[0];
      const names={slope:"경사",rebound:"반동",lift:"이동",crumble:"붕괴",throat:"협로"},idx=stages.indexOf(chamber),sequence=(area.features||stages).map(z=>names[z.kind]).join(" → ");
      const cave=[area.connectedPassage,...(area.auxConnectedPassages||[])].filter(Boolean).find(q=>{const pl=World.byId.get(q.host);return p.ground?.id===q.host||pl&&Math.abs(feet-pl.y)<114;});
      const msg=(cave?cave.name:area.title.split(" · ")[0])+" · "+(area.steps.length===3?"복합 코스 1":"복합 코스 2");
      const src=World.byId.get(chamber.source),nearSource=src&&Math.abs(feet-src.y)<135;
      const current=p.ground,throat=[area.throat,area.extraThroat,...(area.internalThroats||[])].filter(Boolean).find(z=>current?.id===z.host||Math.abs(feet-z.y)<50);
      const hint=current?.complexTransition==="crumble"?"붕괴 임박 전 점프 · "+(current.breakAt!=null?Math.max(0,current.breakAt-G.t).toFixed(1):current.crumble.delay.toFixed(1))+"초":cave?(cave.shape==="low-ceiling"?"낮은 천장 · 열린 쪽에서 도약":"굴곡진 벽 · 돌출 턱을 피해 도약"):throat?"좁은 통로 · 벽과 충돌하지 않도록 도약":G.mode==="practice"&&nearSource?"연습: "+(chamber.direction>0?"→":"←")+" 약 "+Math.round(chamber.charge*100)+"% 충전":chamber.kind==="slope"?"높은 쪽에 착지 → 경사를 따라 활강":chamber.kind==="rebound"?"금빛 반동 벽 → 높은 연결 선반":"발판이 내려오면 탑승 → 상승 후 다음 점프";
      g.save();g.font="bold "+(12*big)+"px sans-serif";g.textAlign="right";const ww=Math.max(g.measureText(msg).width,g.measureText(sequence).width,g.measureText(hint).width)+20;g.fillStyle="rgba(15,16,31,.84)";g.fillRect(CFG.W-ww-9,74*big,ww,51*big);g.fillStyle="#ffdb83";g.fillText(msg,CFG.W-19,88*big);g.fillStyle="#f8d9a2";g.fillText(sequence,CFG.W-19,103*big);g.fillStyle="#cde5e3";g.fillText(hint,CFG.W-19,118*big);g.restore();
    }
    // 아래쪽 충전 게이지 (8칸)
    const k = p.charging ? Math.max(0, Math.min(1, (p.chargeT - CFG.CHARGE_MIN) / (CFG.CHARGE_MAX - CFG.CHARGE_MIN))) : 0;
    const jam = G.effects.some((e) => e.card === "jam");
    const unstable = G.penalties.includes("unstable") || G.t < (G.sparkUntil||0);
    let show = jam ? Math.min(1, (k * 1.6 + 0.2 * Math.sin(G.t * 9)) % 1.05) : k;
    if (unstable) show = Math.floor(show * 4) / 4;
    const by = CFG.H - 30 * big;
    g.fillStyle = "rgba(10,8,16,0.72)"; g.fillRect(0, by - 8, CFG.W, 38 * big);
    if (prefs().gauge !== false || G.mode === "practice") {
      g.font = `bold ${15 * big}px monospace, sans-serif`; g.textAlign = "left";
      const cells = 8, filled = Math.round(show * cells);
      const col = p.charging ? (k >= 1 ? "#f2c14e" : "#e8e4f0") : "#77718a";
      for (let i = 0; i < cells; i++) {   // ▮▮▮▮▯▯▯▯ 칸 게이지
        g.fillStyle = col; g.fillRect(12 + i * 13, by + 1, 10, 16 * big);
        if (i >= filled) { g.fillStyle = "#14111c"; g.fillRect(14 + i * 13, by + 3, 6, 16 * big - 4); }
      }
      g.fillStyle = col;
      g.fillText(`충전 ${unstable || jam ? "??" : Math.round(show * 100)}%`, 124, by + 14 * big);
    }
    g.textAlign = "right"; g.fillStyle = "#9b95ad"; g.font = `${13 * big}px sans-serif`;
    g.fillText(p.charging ? (G.input.left ? "◀ 왼쪽으로" : G.input.right ? "오른쪽으로 ▶" : "▲ 제자리 위로") + " — 놓으면 점프" : "[SPACE] 길게 누르고 놓기 · ←/→ 방향", CFG.W - 12, by + 14 * big);

    // 지역 이름 배너
    if (G.regionBanner && G.regionBanner.t > 0) {
      G.regionBanner.t -= dt;
      const R = REGIONS[G.regionBanner.i], a = Math.min(1, G.regionBanner.t);
      g.globalAlpha = a; g.textAlign = "center";
      g.fillStyle = "rgba(10,8,16,0.6)"; g.fillRect(CFG.W / 2 - 200, 120, 400, 70);
      g.fillStyle = "#f2c14e"; g.font = `bold ${26 * big}px sans-serif`; g.fillText(R.name, CFG.W / 2, 156);
      g.fillStyle = "#cfc9dd"; g.font = `${13 * big}px sans-serif`; g.fillText(`${R.en} · ${R.from}–${R.to}m · ${R.learn}`, CFG.W / 2, 178);
      g.globalAlpha = 1;
    }
    // 알림
    let ty = 210;
    G.toasts = G.toasts.filter((tt) => (tt.t -= dt) > 0);
    for (const tt of G.toasts) {
      g.globalAlpha = Math.min(1, tt.t); g.textAlign = "center"; g.font = `bold ${16 * big}px sans-serif`;
      const w = g.measureText(tt.text).width + 24;
      g.fillStyle = "rgba(10,8,16,0.75)"; g.fillRect(CFG.W / 2 - w / 2, ty, w, 28); g.fillStyle = tt.color; g.fillText(tt.text, CFG.W / 2, ty + 20);
      ty += 32; g.globalAlpha = 1;
    }
    // 대전: 오른쪽 높이 막대
    if (G.net) {
      const list = G.net.ghosts().concat([{ label: "나", y: p.y, color: "#fff", me: true }]);
      const top = 50, bottom = CFG.H - 60, x0 = CFG.W - 26;
      g.fillStyle = "rgba(10,8,16,0.6)"; g.fillRect(x0 - 6, top - 6, 18, bottom - top + 12);
      for (const o of list) {
        const m = (CFG.WORLD_H - o.y) / CFG.WORLD_H;
        const yy = bottom - (bottom - top) * Math.max(0, Math.min(1, m));
        g.fillStyle = o.color || "#fff"; g.fillRect(x0 - 4, yy - 3, 14, 6);
        g.textAlign = "right"; g.font = "bold 11px sans-serif"; g.fillText(o.me ? "나" : o.label, x0 - 8, yy + 4);
      }
      if (G.net.status) { g.textAlign = "center"; g.font = `bold ${14 * big}px sans-serif`; g.fillStyle = "#f2c14e"; if (G.net.status) g.fillText(G.net.status, CFG.W / 2, 56); }
    }
  }

  function toast(text, color) { if (G) G.toasts.push({ text, color: color || "#fff", t: 2.6 }); }
  function hash(s) { s = String(s); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

  // ---------------- 조작 (키보드 + 터치) ----------------
  const KEY = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Space: "charge", ArrowUp: "charge", KeyW: "charge" };
  function onKey(e) {
    if (!G) return;
    if (e.code === "KeyQ" && e.type === "keydown" && !e.repeat) { e.preventDefault();requestCleanse();return; }
    if (/^Digit[1-3]$/.test(e.code) && e.type === "keydown" && !e.repeat) { e.preventDefault(); useBag(+e.code.slice(5) - 1); return; }
    if (e.code === "Escape" && e.type === "keydown") { togglePause(); return; }
    const k = KEY[e.code]; if (!k) return;
    if (document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    e.preventDefault();
    if (G.quiz) { G.input[k] = false; return; }
    G.input[k] = e.type === "keydown";
  }
  function touch(id, key) {
    const el = document.getElementById(id);
    const on = (e) => { e.preventDefault(); if (G && !G.quiz) G.input[key] = true; el.classList.add("on"); };
    const off = (e) => { e.preventDefault(); if (G) G.input[key] = false; el.classList.remove("on"); };
    el.onpointerdown = on; el.onpointerup = off; el.onpointercancel = off; el.onpointerleave = off;
  }
  function blur() { if (G) G.input = { left: false, right: false, charge: false }; }
  function bindInput() {
    window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKey);
    window.addEventListener("blur", blur); window.addEventListener("resize", resize);
    touch("tLeft", "left"); touch("tRight", "right"); touch("tJump", "charge");
  }
  function unbindInput() {
    window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey);
    window.removeEventListener("blur", blur); window.removeEventListener("resize", resize);
  }
  function togglePause(force) {
    if (!G || G.quiz || G.ended) return;
    G.paused = force !== undefined ? force : !G.paused;
    G.input = { left: false, right: false, charge: false };
    document.getElementById("pause").hidden = !G.paused;
    const rb = document.getElementById("btnPRestart");
    if (rb) {
      rb.hidden = !(G.mode === "practice" || (G.mode === "solo" && G.penalties.length >= 3));
      rb.textContent = G.mode === "practice" ? "이 지역 처음부터" : "지역 시작점에서 다시 (벌칙 모두 없애기)";
    }
    if (!G.paused) G.last = performance.now();
  }

  const api = {
    start, stop, end, togglePause, receiveAttack, resize,
    mods: () => (G ? mods() : {}),
    get state() { return G; },
    get player() { return G && G.p; },
    toast,
    // 연습 모드: 지역 처음부터 다시
    restartRegion() {
      if (!G) return;
      if (G.mode === "solo") { if (G.penalties.length >= 3) { togglePause(false); respawn("menu"); } return; }
      if (G.mode !== "practice") return;
      const sp = World.main.find((pl) => pl.region === G.region && pl !== World.floor) || World.floor;
      const st = G.region === 0 ? World.floor : sp;
      G.p.x = st === World.floor ? CFG.W / 2 : st.x + st.w / 2 - G.p.w / 2; G.p.y = (st === World.floor ? CFG.WORLD_H : st.y) - G.p.h;
      G.p.vx = G.p.vy = 0; G.p.onGround = false; G.p.lastLandY = G.p.y + G.p.h; G.troubles=[];G.cleanseAt=Infinity;G.nextTrouble=G.t+troubleInterval(G.st, G.region);togglePause(false);
    },
  };
  return api;
})();
CFG.SEND_CAP = 8;   // 대전: 한 판에 보낼 수 있는 방해 카드 수 (일부러 틀리는 것 방지)






