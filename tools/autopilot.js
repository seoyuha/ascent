/* 개발용 자동 등반 봇 — 브라우저 콘솔에 붙여 넣거나 테스트에서 주입. 정답률 ACC 로 영어 문제도 풀어요. */
(function () {
  const ACC = window.AUTOPILOT_ACC == null ? 0.75 : window.AUTOPILOT_ACC;
  let plan = null, phase = "idle", stuck = 0;
  function findPlan(G) {
    const p = G.p, cur = p.ground; if (!cur) return null;
    const idx = World.main.indexOf(cur);
    const targets = [];
    if (idx >= 0) for (let k = 1; k <= 3; k++) if (World.main[idx + k]) targets.push(World.main[idx + k]);
    const xs = [];
    const x0 = Math.max(0, cur.x), x1 = Math.min(CFG.W - p.w, cur.x + cur.w - p.w);
    for (let i = 0; i <= 12; i++) xs.push(x0 + (x1 - x0) * i / 12);
    let best = null;
    const m = Game.mods();
    for (const sx of xs) for (const dir of [1, -1, 0]) for (let ki = 0; ki <= 20; ki++) {
      const r = simT(sx, cur.y - p.h, dir, ki / 20, G.t + 0.5, m);
      if (!r.plat) continue;
      let score = -1;
      const ti = targets.indexOf(r.plat);
      if (ti >= 0) score = 10 - ti;
      else if (r.plat.y < cur.y - 20) score = 1;
      if (score > 0) {
        // 가장자리보다 가운데 착지 선호
        const mid = Math.abs((r.x + p.w / 2) - (r.plat.x + r.plat.w / 2)) / r.plat.w;
        score -= mid;
        if (!best || score > best.score) best = { sx, dir, k: ki / 20, score, plat: r.plat };
      }
    }
    return best;
  }
  function answerQuiz() {
    const el = document.getElementById("quiz");
    if (el.hidden || el.dataset.auto) return;
    el.dataset.auto = "1";
    setTimeout(() => {
      const right = Math.random() < ACC;
      const qc = [...el.querySelectorAll(".choice")];
      if (qc.length) {
        const G = Game.state; const ans = window.__lastQ && window.__lastQ.answer;
        let btn = qc.find((b) => Quiz.check({ answer: ans }, b.dataset.c));
        if (!right || !btn) btn = qc.find((b) => b !== btn) || qc[0];
        btn.click();
      } else {
        const pcs = [...el.querySelectorAll("#oPieces .chip")];
        const words = (window.__lastQ && window.__lastQ.answer || "").split(/\s+/);
        if (right) for (const w of words) { const b = [...el.querySelectorAll("#oPieces .chip:not([disabled])")].find((x) => x.textContent === w); if (b) b.click(); }
        else pcs.reverse().forEach((b) => b.click());
        const ok = el.querySelector("#oOk"); if (ok) ok.click();
      }
      setTimeout(() => delete el.dataset.auto, 2500);
    }, 400);
  }
  const origAsk = Quiz.ask;
  Quiz.ask = function (q, o) { window.__lastQ = q; return origAsk(q, o); };
  Game.onTick = (G) => {
    const p = G.p, I = G.input;
    if (!p.onGround) { if (phase !== "air" && plan) window.__log && window.__log.push({ from: plan.fromId, x: Math.round(p.x), dir: plan.dir, n: plan.n, want: plan.plat && plan.plat.id, vx: +p.vx.toFixed(2), vy: +p.vy.toFixed(2) }); phase = "air"; I.charge = false; return; }
    if (phase === "air") { const L = window.__log && window.__log[window.__log.length - 1]; if (L && !L.got) L.got = p.ground && p.ground.id; phase = "idle"; plan = null; }
    if (!plan) { plan = findPlan(G); if (plan) plan.fromId = p.ground && p.ground.id; stuck++; if (!plan) { I.left = I.right = false; return; } }
    if (phase === "idle") phase = "walk";
    if (phase === "walk") {
      const dx = plan.sx - p.x;
      const slick = Physics.frictionOf(p.ground && p.ground.type, Game.mods());
      const boots = G.penalties.includes("boots");
      if (Math.abs(dx) > (boots ? 30 : slick ? 12 : 1.5)) {
        if (G.penalties.includes("boots")) { plan = { dir: dx < 0 ? -1 : 1, n: 9, fromId: plan.fromId, plat: plan.plat }; phase = "charge"; return; }   // 무거운 부츠: 작은 점프로 이동
        I.left = dx < 0; I.right = dx > 0; return;
      }
      I.left = I.right = false;
      if (Math.abs(p.vx) > 0.05) return;     // 미끄러짐 멈출 때까지
      // 실제 위치에서 다시 계산
      const re = findPlanAt(G, p.x); if (re) Object.assign(plan, re); else { plan = null; phase = "idle"; return; }
      phase = "charge";
    }
    if (phase === "charge") {
      I.left = plan.dir < 0; I.right = plan.dir > 0; I.charge = true;
      const n = plan.n || Math.round((CFG.CHARGE_MIN + plan.k * (CFG.CHARGE_MAX - CFG.CHARGE_MIN)) * 60);
      if (p.charging && p.chargeT >= (n - 1) / 60 - 1e-6) { I.charge = false; phase = "release"; }
    }
    if (phase === "release") { I.charge = false; }
  };
  // 움직이는 발판·물기둥·바람까지 시간에 맞춰 시뮬레이션
  function simT(sx, sy, dir, k, t0, m) {
    const p = Physics.newPlayer(sx, sy); p.onGround = false; p.skipG = true; p.airT = -1;
    p.vy = -(CFG.JV_MIN + k * (CFG.JV_MAX - CFG.JV_MIN)) * (m.heavy || 1);
    p.vx = dir * (CFG.JH_MIN + k * (CFG.JH_MAX - CFG.JH_MIN)) * (m.headwind || 1);
    const saved = World.moving.map((q) => [q.x, q.dx]);
    let res = { plat: null };
    for (let f = 1; f < 300; f++) { const t = t0 + f / 60; World.update(t); const ev = Physics.step(p, {}, World, m, t); if (ev.landed) { res = { plat: ev.landed.plat, x: p.x }; break; } }
    World.moving.forEach((q, i) => { q.x = saved[i][0]; q.dx = saved[i][1]; });
    return res;
  }
  function findPlanAt(G, sx) {
    const p = G.p, cur = p.ground; const idx = World.main.indexOf(cur);
    const targets = idx >= 0 ? [World.main[idx + 1], World.main[idx + 2]].filter(Boolean) : [];
    let best = null;
    const m = Game.mods();
    for (const dir of [1, -1, 0]) for (let n = 9; n <= 51; n++) {
      const kk = Math.max(0, Math.min(1, (n / 60 - CFG.CHARGE_MIN) / (CFG.CHARGE_MAX - CFG.CHARGE_MIN)));
      const r = simT(sx, cur.y - p.h, dir, kk, G.t + n / 60, m);
      if (!r.plat) continue;
      const ti = targets.indexOf(r.plat);
      const score = ti >= 0 ? 10 - ti - Math.abs((r.x + p.w / 2) - (r.plat.x + r.plat.w / 2)) / r.plat.w : r.plat.y < cur.y - 20 ? 1 : -1;
      if (score > 0 && (!best || score > best.score)) best = { dir, n, score };
    }
    return best;
  }
  window.__log = [];
  setInterval(answerQuiz, 200);
  window.__autopilot = true;
})();
