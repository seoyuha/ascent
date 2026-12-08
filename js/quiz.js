/* =========================================================
   quiz.js — 영어 문제 (설계서 9쪽)
   · 문제는 공통 문제 은행(qbank, 6학년 1~12단원)에서 불러와요. 인터넷이 안 되면 들어 있는 사본을 써요.
   · 지역마다 문제 유형이 달라요: 숲=어휘, 하수도=문장 완성, 성벽=대화, 폐허=어순, 늪=문장 이해 …
   · 판을 시작할 때 문제 세트를 고정 (교사가 고치면 다음 판부터 반영)
   ========================================================= */
"use strict";
const Quiz = (() => {
  const TYPE_NAME = { en2ko: "단어 뜻", ko2en: "뜻 → 단어", pic2en: "그림 선택", blank: "문장 완성", talk: "대화", order: "어순", sent2ko: "문장 이해", custom: "선생님 문제" };
  const keyOf = (q) => (q.type + "|" + (q.prompt || "") + "|" + (q.answer || "")).replace(/[.#$\[\]\/\n]/g, "_").slice(0, 200);   // Firebase 키로 쓸 수 있게
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // 문장 → 우리말 뜻 고르기 (문장 이해 / 짧은 지문)
  function makeSent2ko(d) {
    const ss = (d.sents || []).filter((s) => s.en && s.ko);
    const talks = (d.talks || []).filter((t) => t.q && t.a && t.ko && t.ko.includes(" - "));
    const src = ss.map((s) => ({ en: s.en, ko: s.ko, unit: s.unit }))
      .concat(talks.map((t) => ({ en: `A: ${t.q}\nB: ${t.a}`, ko: t.ko.split(" - ")[1], unit: t.unit, read: true })));
    return src.map((s) => {
      const pool = shuffle(src.filter((o) => o.ko !== s.ko).map((o) => o.ko)).slice(0, 3);
      return { type: "sent2ko", prompt: s.read ? s.en + "\n\nB의 말은 무슨 뜻일까요?" : s.en, sub: "알맞은 뜻을 고르세요.", answer: s.ko, choices: shuffle([s.ko, ...pool]), speak: s.en.replace(/^A: |\nB: /g, " "), ko: s.ko, unit: s.unit };
    }).filter((q) => q.choices.length >= 3);
  }

  async function loadUnits(units) {
    const parts = await Promise.all(units.map(async (u) => {
      const seed = (window.QBANK_SEED || {})["u" + u];
      try { if (window.QBank) { const d = await QBank.load(u, { fallback: seed, timeout: 5000 }); if (d.words.length || d.sents.length) return d; } } catch (e) {}
      return Object.assign({ unit: u, title: "", words: [], talks: [], sents: [] }, seed || {}, { unit: u, source: "seed" });
    }));
    const tag = (arr, u) => (arr || []).map((x) => Object.assign({}, x, { unit: u }));
    return {
      unit: units, source: parts.map((p) => p.source).join(","),
      words: parts.flatMap((p) => tag(p.words, p.unit)), talks: parts.flatMap((p) => tag(p.talks, p.unit)), sents: parts.flatMap((p) => tag(p.sents, p.unit)),
      titles: Object.fromEntries(parts.map((p) => [p.unit, p.title])),
    };
  }

  // 판마다 지역별 문제 줄 만들기
  async function buildBank(settings) {
    const units = (settings.units && settings.units.length) ? settings.units : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const data = await loadUnits(units);
    const all = {};
    const mk = (type) => {
      if (all[type]) return all[type];
      let qs = [];
      if (type === "sent2ko") qs = makeSent2ko(data);
      else if (window.QBank) qs = QBank.make(data, { types: [type], choices: 4 });
      // qbank의 make는 단원 정보를 잃어서, 단어/문장에서 다시 찾아 붙임
      qs.forEach((q) => { if (!q.unit) { const src = data.words.concat(data.sents, data.talks).find((x) => x.en === q.speak || x.q === q.speak || x.a === q.speak || x.en === q.full || x.en === q.answer || x.a === q.answer); q.unit = src ? src.unit : units[0]; } });
      return (all[type] = qs);
    };
    const off = settings.off || {};
    const custom = (settings.custom || []).filter((c) => c.active !== false && (!c.unit || units.includes(+c.unit))).map((c) => ({
      type: "custom", prompt: c.prompt, sub: c.sub || "알맞은 답을 고르세요.", answer: c.answer, choices: shuffle(c.choices.filter(Boolean)), ko: c.explain || "", speak: /[a-z]/i.test(c.answer) ? c.answer : "", unit: +c.unit || 0,
    }));
    const regions = REGIONS.map((R, i) => {
      const types = settings.regionTypes === "mix" ? ["en2ko", "ko2en", "blank", "talk", "order", "sent2ko"] : R.types;
      let pool = types.flatMap(mk).concat(custom).filter((q) => !off[keyOf(q)]);
      if (pool.length < 4) pool = pool.concat(["en2ko", "ko2en", "blank"].flatMap(mk).filter((q) => !off[keyOf(q)]));
      pool = shuffle(pool);
      // 교사가 고른 복습 세트(많이 틀린 문제)를 먼저
      if (settings.focus && settings.focus.length) { const f = new Set(settings.focus); pool = pool.filter((x) => f.has(keyOf(x))).concat(pool.filter((x) => !f.has(keyOf(x)))); }
      return pool;
    });
    return { regions, used: new Set(), units, source: data.source, count: Object.values(all).reduce((n, a) => n + a.length, 0) + custom.length };
  }

  function next(bank, region) {
    const pool = bank.regions[region] || [];
    let q = pool.find((x) => !bank.used.has(keyOf(x)));
    if (!q) { bank.used.clear(); q = pool[0]; }  // 다 썼으면 다시
    if (!q) return null;
    bank.used.add(keyOf(q));
    return Object.assign({ key: keyOf(q) }, q, { choices: q.choices ? shuffle(q.choices) : q.choices });
  }

  function check(q, ans) {
    if (window.QBank) return QBank.check(q, ans);
    return String(ans).trim().toLowerCase() === String(q.answer).trim().toLowerCase();
  }

  // ---------- 화면 (설계서 9쪽 QUIZ / SAFE LEDGE 시안) ----------
  // 돌려주는 값: { correct, timeout, answer, ms }
  function ask(q, opt) {
    opt = opt || {};
    const el = document.getElementById("quiz");
    const N = ["①", "②", "③", "④"];
    const limit = opt.time || 0;
    const t0 = performance.now();
    return new Promise((resolve) => {
      let done = false, timer = null, picked = [];
      const unitTxt = q.unit ? `UNIT ${String(q.unit).padStart(2, "0")}` : "BONUS";
      el.innerHTML = `
        <div class="qcard">
          <div class="qhead"><span>◆ ${unitTxt} · QUESTION ${String(opt.no || 1).padStart(2, "0")} · ${TYPE_NAME[q.type] || ""}</span>
            <span class="qtime" id="qTime">${limit ? limit + "초" : ""}</span></div>
          ${opt.title ? `<div class="qtitle">${opt.title}</div>` : ""}
          <div class="qprompt ${q.big ? "big" : ""}">${esc(q.prompt).replace(/\n/g, "<br>")}</div>
          <div class="qsub">${esc(q.sub || "")} ${q.speak ? `<button class="say" id="qSay" title="듣기">🔊</button>` : ""}</div>
          <div class="qbody" id="qBody"></div>
          <div class="qfb" id="qFb"></div>
        </div>`;
      el.hidden = false;
      const body = el.querySelector("#qBody");
      if (q.type === "order") {
        body.innerHTML = `<div class="oline" id="oLine"></div><div class="opieces" id="oPieces"></div>
          <div class="orow"><button class="ghost" id="oReset">다시</button><button class="primary" id="oOk">확인</button></div>`;
        const line = body.querySelector("#oLine"), pcs = body.querySelector("#oPieces");
        const draw = () => {
          line.innerHTML = picked.map((i) => `<span class="chip on">${esc(q.pieces[i])}</span>`).join("") || `<span class="hint">단어를 순서대로 누르세요</span>`;
          pcs.innerHTML = q.pieces.map((w, i) => `<button class="chip" data-i="${i}" ${picked.includes(i) ? "disabled" : ""}>${esc(w)}</button>`).join("");
        };
        draw();
        pcs.onclick = (e) => { const b = e.target.closest("button[data-i]"); if (!b || done) return; picked.push(+b.dataset.i); draw(); Sound.play("tick"); };
        body.querySelector("#oReset").onclick = () => { if (done) return; picked = []; draw(); };
        body.querySelector("#oOk").onclick = () => { if (done || !picked.length) return; finish(picked.map((i) => q.pieces[i]).join(" ")); };
      } else {
        body.innerHTML = `<div class="choices">${q.choices.map((c, i) => `<button class="choice" data-c="${esc(c)}"><b>${N[i]}</b> ${esc(c)}</button>`).join("")}</div>`;
        body.onclick = (e) => { const b = e.target.closest(".choice"); if (!b || done) return; finish(b.dataset.c, b); };
      }
      const say = el.querySelector("#qSay"); if (say) say.onclick = () => window.QBank && QBank.speak(q.speak);
      if (limit) {
        timer = setInterval(() => {
          const left = Math.max(0, limit - (performance.now() - t0) / 1000);
          const tt = el.querySelector("#qTime"); if (tt) { tt.textContent = Math.ceil(left) + "초"; tt.classList.toggle("warn", left < 6); }
          if (left <= 0) finish(null);
        }, 200);
      }
      function finish(ans, btn) {
        if (done) return; done = true; clearInterval(timer);
        const timeout = ans === null;
        const correct = !timeout && check(q, ans);
        el.querySelectorAll("button").forEach((b) => (b.disabled = true));
        el.querySelectorAll(".choice").forEach((b) => { if (check(q, b.dataset.c)) b.classList.add("right"); });
        if (btn && !correct) btn.classList.add("wrong");
        const fb = el.querySelector("#qFb");
        const meaning = q.ko && q.ko !== q.answer ? ` = ${esc(q.ko)}` : "";
        const tagTxt = opt.effect ? opt.effect(correct, timeout) : "";
        fb.className = "qfb " + (correct ? "ok" : "no");
        fb.innerHTML = `<span>${correct ? "정답!" : timeout ? "시간 초과!" : "아쉬워요!"} ${correct ? "" : "정답:"} <b>${esc(q.full || q.answer)}</b>${meaning}</span>${tagTxt ? `<span class="qtag">${tagTxt}</span>` : ""}`;
        Sound.play(correct ? "right" : "wrong");
        if (q.speak && opt.tts !== false && window.QBank) QBank.speak(q.full || (q.type === "order" ? q.answer : q.speak));
        const ms = Math.round(performance.now() - t0);
        setTimeout(() => { el.hidden = true; el.innerHTML = ""; resolve({ correct, timeout, answer: ans, ms }); }, opt.explainMs || CFG.EXPLAIN_MS);
      }
    });
  }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  return { buildBank, next, ask, check, keyOf, TYPE_NAME, loadUnits, makeSent2ko, esc };
})();
