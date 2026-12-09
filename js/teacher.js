/* =========================================================
   teacher.js — 교사 관리 및 문제 은행 (설계서 12쪽)
   대전 방 · 학습 리포트 · 문제 은행(끄기/추가/CSV) · 수업 설정 · 학급 명단(비밀번호 발급)
   ========================================================= */
"use strict";
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => Quiz.esc(s);
  const pad = (n) => String(n).padStart(2, "0");
  let settings = {}, bankCache = null, roomOffs = [];

  async function loadSettings() {
    settings = Object.assign({}, DEFAULT_SETTINGS, (await Store.get("settings")) || {});
    return settings;
  }
  async function saveSettings(patch) {
    Object.assign(settings, patch);
    const { off, custom, ...rest } = settings;
    await Store.set("settings", rest);
  }

  // ---------------- 로그인 ----------------
  async function login() {
    const h = await sha256(CFG.TEACHER_SALT + $("#tPw").value);
    if (h !== CFG.TEACHER_HASH) { $("#tMsg").textContent = "비밀번호가 맞지 않아요."; return; }
    sessionStorage.setItem("ascent_teacher", "1");
    open();
  }
  async function open() {
    $("#tLogin").hidden = true; $("#tMain").hidden = false;
    await loadSettings();
    fillClasses();
    summary();
    show("room");
  }
  function fillClasses() {
    const opts = (settings.classes || CFG.CLASSES).map((c) => `<option>${esc(c)}</option>`).join("");
    ["#rpClass", "#roClass", "#rmClass"].forEach((s) => ($(s).innerHTML = opts));
    $("#roClasses").value = (settings.classes || CFG.CLASSES).join(", ");
  }
  async function summary() {
    const roster = (await Store.get("roster")) || {};
    const n = Object.values(roster).reduce((a, r) => a + Object.keys(r || {}).length, 0);
    const runs = (await Store.get("runs")) || {};
    let asked = 0, correct = 0;
    for (const c of Object.values(runs)) for (const st of Object.values(c || {})) for (const r of Object.values(st || {})) { asked += r.asked || 0; correct += r.correct || 0; }
    const bank = await getBank();
    const off = (await Store.get("qoff")) || {};
    const active = bank.list.filter((q) => !off[q.key]).length;
    $("#tSummary").textContent = `${(settings.classes || []).join("·")} | 명단 ${n}명 | 활성 문제 ${active}개 | 정답률 ${asked ? Math.round(correct / asked * 100) + "%" : "-"} | ${Store.mode === "firebase" ? "온라인" : "체험 모드(이 기기)"}`;
  }

  function show(p) {
    document.querySelectorAll("#tNav button").forEach((b) => b.classList.toggle("on", b.dataset.p === p));
    document.querySelectorAll(".tpane").forEach((x) => (x.hidden = x.dataset.pane !== p));
    ({ room: () => { const c = lobbyCls || localStorage.getItem("ascent_lobby") || $("#rmClass").value; if (c) watchLobby(c); }, report: drawReport, bank: drawBank, settings: drawSettings, roster: drawRoster })[p]();
  }

  // ---------------- 반 대전 (방 번호 없이 반 전체 입장 → 4명씩 자동 팀) ----------------
  // lobbies/{반}/meta { status: open|play|closed, timeMin, map, created, startAt, auto }
  // lobbies/{반}/players/{pid} { label, no, t, team }   team = 팀 방 번호 "{반}-{n}" (rooms/{team} 에 그대로 경기)
  let lobbyOff = null, lobbyCls = null, lobbyData = null, assigning = false;
  const TEAM = CFG.MAX_PLAYERS || 4;
  const teamCode = (cls, n) => `${cls}-${n}`;
  const teamNo = (code) => +String(code).split("-").pop();
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  async function openLobby() {
    const cls = $("#rmClass").value, base = `lobbies/${cls}`;
    const old = await Store.get(base + "/meta");
    if (old && old.status !== "closed" && !(await confirm2(`${cls} 반 대전이 이미 열려 있어요. 처음부터 새로 열까요? (지금 팀은 모두 끝나요)`))) { watchLobby(cls); return; }
    if (old) await closeLobby(cls, true);
    await Store.set(base, { meta: { status: "open", map: CFG.MAP_VERSION, created: Date.now(), timeMin: +$("#rmTime").value, auto: false } });
    localStorage.setItem("ascent_lobby", cls);
    watchLobby(cls);
  }
  async function closeLobby(cls, silent) {
    const base = `lobbies/${cls}`, d = (await Store.get(base)) || {};
    const teams = [...new Set(Object.values(d.players || {}).map((p) => p.team).filter(Boolean))];
    for (const code of teams) { await Store.update(`rooms/${code}/meta`, { status: "ended" }); }
    await Store.update(base + "/meta", { status: "closed" });
    if (!silent) watchLobby(cls);
  }
  function watchLobby(cls) {
    if (lobbyOff) lobbyOff();
    lobbyCls = cls; $("#rmClass").value = cls;
    lobbyOff = Store.on(`lobbies/${cls}`, (d) => { lobbyData = d || {}; drawLobby(); autoAssign(); });
  }
  // 팀 자동 배정: 처음엔 모두 섞어 4명 이하로 고르게, 이후 들어온 학생은 4명이 안 찬 팀(가장 적은 팀)부터, 다 찼으면 새 팀
  function plan(players, fresh) {
    const ids = Object.keys(players);
    if (fresh) {
      const order = shuffle(ids.slice()), nTeams = Math.max(1, Math.ceil(order.length / TEAM)), out = {};
      order.forEach((id, i) => (out[id] = i % nTeams + 1));
      return out;
    }
    const count = {};
    for (const p of Object.values(players)) if (p.team) count[teamNo(p.team)] = (count[teamNo(p.team)] || 0) + 1;
    const out = {};
    for (const id of ids.filter((k) => !players[k].team).sort((a, b) => (players[a].t || 0) - (players[b].t || 0))) {
      const open = Object.keys(count).map(Number).filter((n) => count[n] < TEAM).sort((a, b) => count[a] - count[b] || a - b);
      const n = open.length ? open[0] : (Math.max(0, ...Object.keys(count).map(Number)) + 1);
      out[id] = n; count[n] = (count[n] || 0) + 1;
    }
    return out;
  }
  async function applyPlan(cls, map) {
    const m = lobbyData.meta || {}, playing = m.status === "play";
    for (const [id, n] of Object.entries(map)) {
      const code = teamCode(cls, n), rm = await Store.get(`rooms/${code}/meta`);
      if (!rm || rm.status === "ended") {
        await Store.remove(`rooms/${code}`);
        await Store.set(`rooms/${code}/meta`, { status: playing ? "play" : "lobby", map: CFG.MAP_VERSION, created: Date.now(), timeMin: m.timeMin || 0, startAt: playing ? Store.now() : null, team: n, cls });
      }
      await Store.update(`lobbies/${cls}/players/${id}`, { team: code });
    }
  }
  async function makeTeams() {
    const cls = lobbyCls, ps = (lobbyData && lobbyData.players) || {};
    if (!Object.keys(ps).length) return;
    assigning = true;
    try {
      const old = [...new Set(Object.values(ps).map((p) => p.team).filter(Boolean))];
      for (const code of old) await Store.remove(`rooms/${code}`);
      for (const id of Object.keys(ps)) await Store.update(`lobbies/${cls}/players/${id}`, { team: null });
      await applyPlan(cls, plan(ps, true));
      await Store.update(`lobbies/${cls}/meta`, { auto: true });
    } finally { assigning = false; }
  }
  async function autoAssign() {
    const m = lobbyData && lobbyData.meta; if (!m || !m.auto || m.status === "closed" || assigning) return;
    const ps = lobbyData.players || {}; if (!Object.values(ps).some((p) => !p.team)) return;
    assigning = true;
    try { await applyPlan(lobbyCls, plan(ps, false)); } finally { assigning = false; }
  }
  async function lobbyAct(act) {
    const cls = lobbyCls, base = `lobbies/${cls}`, teams = [...new Set(Object.values((lobbyData && lobbyData.players) || {}).map((p) => p.team).filter(Boolean))];
    if (act === "teams") return makeTeams();
    if (act === "close") return closeLobby(cls);
    if (act === "play") { const now = Store.now(); for (const c of teams) { const rm = await Store.get(`rooms/${c}/meta`); await Store.update(`rooms/${c}/meta`, { status: "play", startAt: rm && rm.status === "paused" && rm.startAt ? rm.startAt : now }); } await Store.update(base + "/meta", { status: "play", startAt: now }); }
    if (act === "paused") { for (const c of teams) await Store.update(`rooms/${c}/meta`, { status: "paused" }); }
    if (act === "again") { for (const c of teams) { await Store.remove(`rooms/${c}/winner`); await Store.remove(`rooms/${c}/attacks`); await Store.remove(`rooms/${c}/players`); await Store.update(`rooms/${c}/meta`, { status: "lobby", startAt: null, map: CFG.MAP_VERSION }); } await Store.update(base + "/meta", { status: "open", startAt: null }); }
    if (act === "kick") {}
  }
  function drawLobby() {
    const box = $("#rmLobby"), d = lobbyData || {}, m = d.meta;
    if (!m || m.status === "closed") { box.innerHTML = m ? `<p class="muted">${esc(lobbyCls)} 반 대전이 닫혀 있어요.</p>` : ""; drawRooms([]); return; }
    const ps = Object.entries(d.players || {}).sort((a, b) => (a[1].no || 0) - (b[1].no || 0));
    const teams = {};
    ps.forEach(([id, p]) => { if (p.team) (teams[p.team] = teams[p.team] || []).push(p); });
    const waiting = ps.filter(([, p]) => !p.team);
    const st = { open: "입장 중", play: "경기 중" }[m.status] || m.status;
    box.innerHTML = `<div class="tpane" style="margin:10px 0"><div class="row" style="margin:0"><h3 style="margin:0">${esc(lobbyCls)} 반 대전</h3><span class="tag">${st}</span>
      <span class="muted">입장 ${ps.length}명 · 팀 ${Object.keys(teams).length}개 · 제한 ${m.timeMin ? m.timeMin + "분" : "없음"}${m.auto ? " · 늦게 온 학생 자동 배정 켜짐" : ""}</span></div>
      <p>${ps.map(([, p]) => `<span class="tag" style="margin:2px;${p.team ? "" : "opacity:.6"}">${esc(p.label)}${p.team ? " · " + teamNo(p.team) + "팀" : ""}</span>`).join("") || '<span class="muted">학생들이 \'대전 참가\'를 누르면 여기에 나타나요.</span>'}</p>
      ${waiting.length && m.auto ? `<p class="muted">배정 중: ${waiting.length}명</p>` : ""}
      <div class="row"><button class="${m.auto ? "ghost" : "primary"}" data-lb="teams" ${ps.length ? "" : "disabled"}>${m.auto ? "팀 다시 섞기" : "👥 팀 자동 배정 (4명씩)"}</button>
        ${m.auto ? `<button class="primary" data-lb="play">▶ 모든 팀 출발</button><button class="ghost" data-lb="paused">⏸ 모두 멈춤</button><button class="ghost" data-lb="again">한 판 더 (같은 팀)</button>` : ""}
        <button class="link" data-lb="close">반 대전 닫기</button></div></div>`;
    drawRooms(Object.keys(teams).sort((a, b) => teamNo(a) - teamNo(b)));
  }
  function drawRooms(codes) {
    roomOffs.forEach((f) => f()); roomOffs = [];
    codes = codes || [];
    const box = $("#rmList");
    box.innerHTML = "";
    codes.forEach((code) => {
      const div = document.createElement("div");
      div.className = "tpane"; div.style.margin = "10px 0";
      box.appendChild(div);
      roomOffs.push(Store.on(`rooms/${code}`, (r) => {
        if (!r || !r.meta) { div.innerHTML = `<b>방 ${code}</b> <span class="muted">— 지워진 방</span> <button class="link" data-forget="${code}">목록에서 빼기</button>`; return; }
        const m = r.meta, ps = Object.entries(r.players || {});
        const st = { lobby: "대기 중", play: "진행 중", paused: "멈춤", ended: "끝남" }[m.status];
        const left = m.startAt && m.timeMin ? Math.max(0, m.startAt + m.timeMin * 60000 - Store.now()) : null;
        const rk = Net_rank(r.players, r.winner);
        div.innerHTML = `<div class="row" style="margin:0"><h3 style="margin:0"><span style="font-size:1.4em;color:var(--gold)">${teamNo(code)}팀</span></h3>
          <span class="tag">${st}</span><span class="muted">${ps.length}/4명 · 제한 ${m.timeMin ? m.timeMin + "분" : "없음"}${left !== null && m.status === "play" ? ` · 남은 ${Math.floor(left / 60000)}:${pad(Math.floor(left / 1000) % 60)}` : ""}${r.winner ? ` · 🏆 ${esc(r.winner.label)} 정상!` : ""}</span></div>
          <table class="tbl"><tr><th>순위</th><th>학생</th><th>높이</th><th>최고</th><th>영어</th></tr>${rk.map((p, i) => `<tr><td>${p.win ? "🏆" : pad(i + 1)}</td><td style="color:${p.color}">${esc(p.label)}</td><td>${r.players[p.pid] && r.players[p.pid].y != null ? Math.max(0, Math.floor((CFG.WORLD_H - r.players[p.pid].y - CFG.PLAYER_H) / CFG.PX_PER_M)) + "m" : "-"}</td><td>${p.best}m</td><td>${p.correct}/${p.asked}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">학생을 기다리는 중…</td></tr>`}</table>
          <div class="row">${m.status === "lobby" ? `<button class="primary" data-act="play" data-code="${code}" ${ps.length ? "" : "disabled"}>▶ 모두 출발</button>` : ""}
            ${m.status === "play" ? `<button class="ghost" data-act="paused" data-code="${code}">⏸ 잠시 멈춤</button>` : ""}${m.status === "paused" ? `<button class="primary" data-act="play" data-code="${code}">▶ 다시 시작</button>` : ""}
            ${m.status !== "ended" ? `<button class="ghost" data-act="ended" data-code="${code}">■ 끝내기</button>` : `<button class="ghost" data-act="again" data-code="${code}">한 판 더 (대기실로)</button>`}
            </div>`;
      }));
    });
  }
  function Net_rank(players, winner) {
    return Object.entries(players || {}).map(([k, v]) => ({ pid: k, label: v.label, color: v.color, best: v.best || 0, asked: v.asked || 0, correct: v.correct || 0, win: winner && winner.pid === k }))
      .sort((a, b) => (b.win - a.win) || (b.best - a.best) || ((b.asked ? b.correct / b.asked : 0) - (a.asked ? a.correct / a.asked : 0)));
  }
  async function roomAct(code, act) {
    const base = `rooms/${code}`;
    if (act === "play") { const m = await Store.get(base + "/meta"); await Store.update(base + "/meta", { status: "play", startAt: m.startAt && m.status === "paused" ? m.startAt : Store.now() }); }
    if (act === "paused") await Store.update(base + "/meta", { status: "paused" });
    if (act === "ended") await Store.update(base + "/meta", { status: "ended" });
    if (act === "again") { await Store.remove(base + "/winner"); await Store.remove(base + "/attacks"); await Store.remove(base + "/players"); await Store.update(base + "/meta", { status: "lobby", map:CFG.MAP_VERSION,startAt: null }); }
    if (act === "delete") { await Store.remove(base); }
  }

  // ---------------- 학습 리포트 ----------------
  let reportRows = [], wrongAgg = [];
  async function drawReport() {
    const cls = $("#rpClass").value, mode = $("#rpMode").value, day = $("#rpDay").value;
    const runs = (await Store.get(`runs/${cls}`)) || {};
    const since = day === "today" ? new Date().setHours(0, 0, 0, 0) : day === "7" ? Date.now() - 7 * 864e5 : 0;
    const agg = {};
    reportRows = Object.entries(runs).map(([no, rs]) => {
      const list = Object.values(rs || {}).filter((r) => (!mode || r.mode === mode) && r.t >= since);
      if (!list.length) return null;
      const sum = (k) => list.reduce((n, r) => n + (r[k] || 0), 0);
      list.forEach((r) => (r.answers || []).forEach((a) => { const g = agg[a.k] || (agg[a.k] = { p: a.p, u: a.u, ty: a.ty, n: 0, wrong: 0, to: 0, key: a.k }); g.n++; if (!a.ok) g.wrong++; if (a.to) g.to++; }));
      const wrong = list.flatMap((r) => r.wrong || []);
      return { no, runs: list.length, best: Math.max(...list.map((r) => r.best || 0)), falls: sum("falls"), asked: sum("asked"), correct: sum("correct"), noAns: sum("noAns"),
        playMin: Math.round(sum("playMs") / 60000), summit: list.filter((r) => r.summit).length, wrong: wrong.slice(-5).map((w) => w.p).join(" / ") };
    }).filter(Boolean).sort((a, b) => a.no.localeCompare(b.no));
    $("#rpTable").innerHTML = `<tr><th>번호</th><th>판</th><th>최고 높이</th><th>추락</th><th>정답률</th><th>미응답</th><th>시간</th><th>정상</th><th>최근 오답</th></tr>` +
      (reportRows.map((r) => `<tr><td>${esc(cls)} / ${r.no}</td><td>${r.runs}</td><td>${r.best}m</td><td>${r.falls}</td><td>${r.asked ? (r.correct / r.asked * 100).toFixed(1) + "% (" + r.correct + "/" + r.asked + ")" : "-"}</td><td>${r.noAns}</td><td>${r.playMin}분</td><td>${r.summit ? "🏆×" + r.summit : ""}</td><td class="muted">${esc(r.wrong)}</td></tr>`).join("") || `<tr><td colspan="9" class="muted">기록이 없어요.</td></tr>`);
    wrongAgg = Object.values(agg).filter((g) => g.wrong).sort((a, b) => b.wrong / b.n - a.wrong / a.n || b.wrong - a.wrong).slice(0, 15);
    $("#rpWrong").innerHTML = `<tr><th>문항</th><th>단원 / 유형</th><th>오답률</th><th>미응답</th></tr>` + (wrongAgg.map((g) => `<tr><td>${esc(g.p)}</td><td>${g.u} / ${Quiz.TYPE_NAME[g.ty] || g.ty}</td><td>${Math.round(g.wrong / g.n * 100)}% (${g.wrong}/${g.n})</td><td>${g.to}</td></tr>`).join("") || `<tr><td colspan="4" class="muted">-</td></tr>`);
    $("#rpFocusInfo").textContent = settings.focus && settings.focus.length ? `복습 세트 ${settings.focus.length}문항 사용 중` : "";
  }
  function reportCsv() {
    const cls = $("#rpClass").value;
    const head = ["학급", "번호", "판 수", "최고 높이(m)", "추락", "출제", "정답", "정답률(%)", "미응답", "플레이(분)", "정상 도착", "최근 오답"];
    const rows = reportRows.map((r) => [cls, r.no, r.runs, r.best, r.falls, r.asked, r.correct, r.asked ? (r.correct / r.asked * 100).toFixed(1) : "", r.noAns, r.playMin, r.summit, r.wrong]);
    download(`영어점프왕_${cls}_${new Date().toISOString().slice(0, 10)}.csv`, [head, ...rows]);
  }

  // ---------------- 문제 은행 ----------------
  async function getBank(force) {
    if (bankCache && !force) return bankCache;
    const units = settings.units || DEFAULT_SETTINGS.units;
    const custom = Object.entries((await Store.get("custom")) || {}).map(([id, c]) => Object.assign({ id }, c));
    const bank = await Quiz.buildBank(Object.assign({}, settings, { off: {}, custom, focus: [] }));
    const seen = new Map();
    bank.regions.forEach((pool, ri) => pool.forEach((q) => { const k = Quiz.keyOf(q); if (!seen.has(k)) seen.set(k, Object.assign({ key: k, regions: [] }, q)); seen.get(k).regions.push(ri); }));
    custom.forEach((c) => { for (const q of seen.values()) if (q.type === "custom" && q.prompt === c.prompt) q.customId = c.id; });
    bankCache = { list: [...seen.values()], units, source: bank.source, custom };
    return bankCache;
  }
  async function drawBank() {
    const units = settings.units || [];
    $("#bkUnits").innerHTML = Array.from({ length: 12 }, (_, i) => i + 1).map((u) => `<label><input type="checkbox" value="${u}" ${units.includes(u) ? "checked" : ""}> ${u}단원</label>`).join("");
    $("#bkTypes").value = settings.regionTypes || "auto";
    $("#bkFilter").innerHTML = `<option value="">모든 유형</option>` + Object.entries(Quiz.TYPE_NAME).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    await drawQList();
  }
  async function drawQList() {
    const bank = await getBank();
    const off = (await Store.get("qoff")) || {};
    const f = $("#bkFilter").value, s = $("#bkSearch").value.trim().toLowerCase();
    const list = bank.list.filter((q) => (!f || q.type === f) && (!s || (q.prompt + " " + q.answer).toLowerCase().includes(s)));
    $("#bkInfo").textContent = `불러온 곳: ${bank.source.includes("online") ? "공통 문제 은행(온라인)" : "게임에 들어 있는 사본"} · 문제 ${bank.list.length}개 · 끈 문제 ${Object.keys(off).length}개`;
    $("#bkTable").innerHTML = `<tr><th>문항</th><th>정답</th><th>단원 / 유형</th><th>지역</th><th>상태</th></tr>` + list.slice(0, 400).map((q) => `<tr>
      <td>${esc(q.prompt).replace(/\n/g, " ")}</td><td>${esc(q.answer)}</td><td>${q.unit || "-"} / ${Quiz.TYPE_NAME[q.type]}</td>
      <td class="muted">${[...new Set(q.regions)].map((r) => REGIONS[r].name.slice(0, 2)).join(" ")}</td>
      <td><button class="link ${off[q.key] ? "st-off" : "st-on"}" data-toggle="${esc(q.key)}">${off[q.key] ? "끔" : "사용"}</button>${q.customId ? ` <button class="link" data-delc="${q.customId}">삭제</button>` : ""}</td></tr>`).join("")
      + (list.length > 400 ? `<tr><td colspan="5" class="muted">… ${list.length - 400}개 더 (검색으로 찾아요)</td></tr>` : "");
  }
  async function toggleQ(key) {
    const k = key;
    const off = (await Store.get("qoff")) || {};
    if (off[k]) await Store.remove(`qoff/${k}`); else await Store.set(`qoff/${k}`, true);
    drawQList(); summary();
  }
  function addQuestionForm() {
    const m = $("#modal");
    m.innerHTML = `<div class="mcard" style="text-align:left;width:min(560px,100%)"><h3>＋ 문제 추가 (선생님 문제)</h3>
      <label class="field"><span>문제</span><input id="aqP" placeholder="예: What does “climb” mean?"></label>
      <div class="grid2">${[1, 2, 3, 4].map((i) => `<label class="field"><span>보기 ${i}${i === 1 ? " (정답)" : ""}</span><input id="aqC${i}"></label>`).join("")}</div>
      <div class="grid2"><label class="field"><span>단원</span><select id="aqU">${Array.from({ length: 12 }, (_, i) => `<option>${i + 1}</option>`).join("")}</select></label>
      <label class="field"><span>해설 (정답 뒤에 보여 줌)</span><input id="aqE" placeholder="예: 오르다"></label></div>
      <p class="err" id="aqMsg"></p><div class="row"><button class="ghost" id="aqNo">닫기</button><button class="primary" id="aqOk">저장</button></div></div>`;
    m.hidden = false;
    $("#aqNo").onclick = () => (m.hidden = true);
    $("#aqOk").onclick = async () => {
      const c = { prompt: $("#aqP").value.trim(), choices: [1, 2, 3, 4].map((i) => $("#aqC" + i).value.trim()).filter(Boolean), unit: +$("#aqU").value, explain: $("#aqE").value.trim() };
      c.answer = c.choices[0];
      const err = validate(c, (bankCache && bankCache.custom) || []);
      if (err) { $("#aqMsg").textContent = err; return; }
      await Store.push("custom", c); m.hidden = true; await getBank(true); drawQList(); summary();
    };
  }
  function validate(c, existing) {
    if (!c.prompt) return "문제를 써 주세요.";
    if (c.choices.length < 2) return "보기를 2개 이상 써 주세요.";
    if (!c.answer || !c.choices.includes(c.answer)) return "정답이 보기 안에 있어야 해요.";
    if (new Set(c.choices.map((x) => x.toLowerCase())).size !== c.choices.length) return "같은 보기가 두 번 있어요.";
    if (!(c.unit >= 1 && c.unit <= 12)) return "단원은 1~12 사이예요.";
    if (existing.some((e) => e.prompt === c.prompt)) return "이미 같은 문제가 있어요.";
    return "";
  }
  async function importCsv(file) {
    const text = await file.text();
    const rows = parseCsv(text).filter((r) => r.some((x) => x.trim()));
    const head = rows.shift().map((h) => h.trim());
    const col = (n) => head.findIndex((h) => h.includes(n));
    const ci = { u: col("단원"), p: col("문제"), a: col("정답"), e: col("해설"), c: [col("보기1"), col("보기2"), col("보기3"), col("보기4")] };
    if (ci.p < 0 || ci.a < 0 || ci.c[0] < 0) { $("#bkMsg").textContent = "CSV 첫 줄에 '단원, 문제, 보기1~보기4, 정답, 해설' 이 있어야 해요. [CSV 양식 받기]를 써 보세요."; return; }
    const existing = ((bankCache && bankCache.custom) || []).slice();
    let ok = 0; const errs = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const c = { unit: +(r[ci.u] || 0), prompt: (r[ci.p] || "").trim(), choices: ci.c.map((k) => (k >= 0 ? (r[k] || "").trim() : "")).filter(Boolean), answer: (r[ci.a] || "").trim(), explain: ci.e >= 0 ? (r[ci.e] || "").trim() : "" };
      if (/^[1-4]$/.test(c.answer)) c.answer = c.choices[+c.answer - 1];   // 정답을 번호로 써도 됨
      const err = validate(c, existing);
      if (err) { errs.push(`${i + 2}번째 줄: ${err}`); continue; }
      existing.push(c); await Store.push("custom", c); ok++;
    }
    $("#bkMsg").textContent = `${ok}문제 가져옴` + (errs.length ? ` · 건너뜀 ${errs.length}줄 — ${errs.slice(0, 3).join(" / ")}${errs.length > 3 ? " …" : ""}` : "");
    await getBank(true); drawQList(); summary();
  }
  function parseCsv(t) {
    t = t.replace(/^﻿/, "");
    const out = []; let row = [], cur = "", q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ",") { row.push(cur); cur = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; row.push(cur); out.push(row); row = []; cur = ""; } else cur += ch;
    }
    if (cur || row.length) { row.push(cur); out.push(row); }
    return out;
  }
  function download(name, rows) {
    const csv = "﻿" + rows.map((r) => r.map((x) => `"${String(x == null ? "" : x).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = name; a.click();
  }

  // ---------------- 수업 설정 ----------------
  function drawSettings() {
    $("#stTroubleInterval").value=String(settings.troubleInterval??45);$("#stTroubleCap").value=String(settings.troubleCap??2);
    $("#stTime").value = String(settings.quizTime); $("#stCap").value = String(settings.penaltyCap);
    $("#stStreak").checked = !!settings.streakBonus; $("#stTimeout").checked = !!settings.timeoutPenalty;
    $("#stMulti").checked = !!settings.multi; $("#stPQuiz").checked = !!settings.practiceQuiz; $("#stSession").value = String(settings.sessionMin || 0);
  }

  // ---------------- 학급 · 명단 ----------------
  async function drawRoster(fresh) {
    const cls = $("#roClass").value;
    const r = (await Store.get(`roster/${cls}`)) || {};
    const nos = Object.keys(r).sort();
    if (fresh) {
      $("#roList").innerHTML = `<p>${esc(cls)} ${fresh.length}명 명단을 만들었어요. 처음 비밀번호는 모두 <b>${CFG.STUDENT_DEFAULT_PW}</b>이에요. 학생이 메뉴의 '비밀번호 바꾸기'에서 바꿀 수 있어요.</p>`;
      return;
    }
    $("#roList").innerHTML = nos.length ? `<p>${nos.length}명 등록됨</p><div class="row">${nos.map((no) => `<button class="ghost" data-reset="${no}" title="이 학생 비밀번호를 ${CFG.STUDENT_DEFAULT_PW}으로 되돌리기">${no}번 🔑</button>`).join("")}</div><p class="muted">🔑 = 비밀번호를 ${CFG.STUDENT_DEFAULT_PW}으로 되돌려요 (잊어버린 학생용)</p>` : `<p class="muted">아직 명단이 없어요. 명단이 없으면 학생은 비밀번호 없이 들어와요.</p>`;
  }
  const newPw = () => CFG.STUDENT_DEFAULT_PW;   // 처음 비밀번호는 모두 0000 (학생이 메뉴에서 바꿀 수 있어요)
  async function makeRoster() {
    const cls = $("#roClass").value, n = Math.max(1, Math.min(40, +$("#roCount").value || 25));
    const exist = (await Store.get(`roster/${cls}`)) || {};
    if (Object.keys(exist).length && !(await confirm2(`${cls} 명단이 이미 있어요. 모든 학생 비밀번호를 ${CFG.STUDENT_DEFAULT_PW}으로 되돌릴까요?`))) return;
    const fresh = [], data = {};
    for (let no = 1; no <= n; no++) { const pw = newPw(); fresh.push([no, pw]); data[pad(no)] = { h: await sha256(`ascent:${cls}:${no}:${pw}`), t: Date.now() }; }
    await Store.set(`roster/${cls}`, data);
    drawRoster(fresh); summary();
  }
  async function resetOne(no) {
    const cls = $("#roClass").value, pw = newPw();
    await Store.set(`roster/${cls}/${no}`, { h: await sha256(`ascent:${cls}:${+no}:${pw}`), t: Date.now() });
    alert2(`${cls} ${no}번 비밀번호를 ${pw}으로 되돌렸어요.`);
  }
  function confirm2(text) { return new Promise((res) => { const m = $("#modal"); m.innerHTML = `<div class="mcard"><p>${esc(text)}</p><div class="row"><button class="ghost" id="cN">아니요</button><button class="primary" id="cY">네</button></div></div>`; m.hidden = false; $("#cN").onclick = () => { m.hidden = true; res(false); }; $("#cY").onclick = () => { m.hidden = true; res(true); }; }); }
  function alert2(text) { const m = $("#modal"); m.innerHTML = `<div class="mcard"><p style="font-size:1.3em">${esc(text)}</p><button class="primary" id="aOk">확인</button></div>`; m.hidden = false; $("#aOk").onclick = () => (m.hidden = true); }

  // ---------------- 연결 ----------------
  function wire() {
    $("#tGo").onclick = login; $("#tPw").onkeydown = (e) => { if (e.key === "Enter") login(); };
    $("#tNav").onclick = (e) => { const b = e.target.closest("button"); if (b) show(b.dataset.p); };
    $("#rmOpen").onclick = openLobby;
    $("#rmClass").onchange = () => watchLobby($("#rmClass").value);
    $("#rmLobby").onclick = (e) => { const b = e.target.closest("button[data-lb]"); if (b) lobbyAct(b.dataset.lb); };
    $("#rmList").onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.act) roomAct(b.dataset.code, b.dataset.act);
    };
    ["#rpClass", "#rpMode", "#rpDay"].forEach((s) => ($(s).onchange = drawReport));
    $("#rpCsv").onclick = reportCsv;
    $("#rpFocus").onclick = async () => { await saveSettings({ focus: wrongAgg.map((g) => g.key) }); drawReport(); };
    $("#rpFocusOff").onclick = async () => { await saveSettings({ focus: [] }); drawReport(); };
    $("#bkSave").onclick = async () => {
      const units = [...document.querySelectorAll("#bkUnits input:checked")].map((i) => +i.value);
      if (!units.length) { $("#bkMsg").textContent = "단원을 하나 이상 골라요."; return; }
      await saveSettings({ units, regionTypes: $("#bkTypes").value }); bankCache = null; $("#bkMsg").textContent = "저장했어요. 다음 판부터 반영돼요."; drawQList(); summary();
    };
    $("#bkFilter").onchange = drawQList; $("#bkSearch").oninput = () => { clearTimeout(window._bs); window._bs = setTimeout(drawQList, 200); };
    $("#bkTable").onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.toggle) toggleQ(b.dataset.toggle);
      if (b.dataset.delc) { await Store.remove(`custom/${b.dataset.delc}`); await getBank(true); drawQList(); }
    };
    $("#bkAdd").onclick = addQuestionForm;
    $("#bkCsv").onchange = (e) => { if (e.target.files[0]) importCsv(e.target.files[0]); e.target.value = ""; };
    $("#bkCsvSample").onclick = () => download("영어점프왕_문제_양식.csv", [["단원", "문제", "보기1", "보기2", "보기3", "보기4", "정답", "해설"], [6, "What does “climb” mean?", "오르다", "씻다", "자다", "걷다", "오르다", "climb = 오르다"], [8, "I ___ my homework yesterday.", "do", "did", "does", "doing", "2", "어제 = 과거형 did"]]);
    $("#stSave").onclick = async () => {
      await saveSettings({ troubleInterval:+$("#stTroubleInterval").value,troubleCap:+$("#stTroubleCap").value,quizTime: +$("#stTime").value, penaltyCap: +$("#stCap").value, streakBonus: $("#stStreak").checked, timeoutPenalty: $("#stTimeout").checked, multi: $("#stMulti").checked, practiceQuiz: $("#stPQuiz").checked, sessionMin: +$("#stSession").value });
      $("#stInfo").textContent = "저장했어요. 다음 판부터 반영돼요.";
    };
    $("#roClassSave").onclick = async () => { const list = $("#roClasses").value.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean); if (!list.length) return; await saveSettings({ classes: list }); fillClasses(); summary(); };
    $("#roClass").onchange = () => drawRoster();
    $("#roMake").onclick = makeRoster;
    $("#roDel").onclick = async () => { const cls = $("#roClass").value; if (await confirm2(`${cls} 명단을 지울까요? (기록은 남아요)`)) { await Store.remove(`roster/${cls}`); drawRoster(); summary(); } };
    $("#roList").onclick = (e) => { const b = e.target.closest("button[data-reset]"); if (b) resetOne(b.dataset.reset); };
  }

  window.addEventListener("DOMContentLoaded", async () => {
    wire();
    await Store.init();
    if (sessionStorage.getItem("ascent_teacher")) open();
  });
})();
