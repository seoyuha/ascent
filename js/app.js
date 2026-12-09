/* =========================================================
   app.js — 화면 흐름 (설계서 3·10·11쪽)
   로그인 → 모드 선택 → 지역 등반 → 안전 착지 → 영어 문제 → … → 정상 / 수업 종료
   ========================================================= */
"use strict";
const HOODS = [
  { c: "#c0603a", need: 0, name: "기본 두건" }, { c: "#4f8a5b", need: 5, name: "이끼 두건" }, { c: "#4f74a8", need: 10, name: "얼음 두건" },
  { c: "#8e5cc7", need: 15, name: "보라 두건" }, { c: "#d6c29a", need: 20, name: "모래 두건" }, { c: "#222833", need: 30, name: "밤하늘 두건" },
];

const App = (() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => Quiz.esc(s);
  const A = {
    user: null,         // { cls, no, label, guest }
    profile: {},
    settings: Object.assign({}, DEFAULT_SETTINGS),
    prefs: Object.assign({ noShake: false, contrast: false, bigText: false, gauge: true, guide: true, hood: "#c0603a", noTTS: false, sound: true }, JSON.parse(localStorage.getItem("ascent_prefs") || "{}")),
    room: null,
  };

  A.show = (id) => {
    if (id !== "result") document.body.classList.remove("victory");
    document.querySelectorAll(".screen").forEach((s) => (s.hidden = s.id !== id));
    document.body.dataset.screen = id;
  };
  A.savePrefs = () => { localStorage.setItem("ascent_prefs", JSON.stringify(A.prefs)); Sound.on = A.prefs.sound; document.body.classList.toggle("big", A.prefs.bigText); };
  const pad = (n) => String(n).padStart(2, "0");
  const uPath = (u) => `${u.cls}/${pad(u.no)}`;

  async function loadSettings() {
    const [s, off, custom] = await Promise.all([Store.get("settings"), Store.get("qoff"), Store.get("custom")]);
    A.settings = Object.assign({}, DEFAULT_SETTINGS, s || {});
    A.settings.off = off || {};
    A.settings.custom = custom ? Object.values(custom) : [];
    return A.settings;
  }

  // ---------------- 첫 화면 · 로그인 (설계서 11쪽) ----------------
  async function initTitle() {
    const st = await loadSettings();
    const roster = (await Store.get("roster")) || {};
    const classes = [...new Set([...(st.classes || CFG.CLASSES), ...Object.keys(roster)])];
    $("#lgClass").innerHTML = classes.map((c) => `<option value="${esc(c)}">${esc(c.replace("-", "학년 "))}반</option>`).join("");
    const fillNo = () => {
      const r = roster[$("#lgClass").value];
      const nos = r ? Object.keys(r).map(Number).sort((a, b) => a - b) : Array.from({ length: CFG.STUDENTS_PER_CLASS }, (_, i) => i + 1);
      $("#lgNo").innerHTML = nos.map((n) => `<option value="${n}">${pad(n)}</option>`).join("");
      $("#lgHint").textContent = "내 반과 번호를 고르고 '등반 시작'을 눌러요.";
    };
    $("#lgClass").onchange = fillNo; fillNo();
    const last = JSON.parse(localStorage.getItem("ascent_last") || "null");
    if (last && classes.includes(last.cls)) { $("#lgClass").value = last.cls; fillNo(); $("#lgNo").value = last.no; }
    $("#modeBadge").textContent = Store.mode === "firebase" ? "● 온라인 (반 전체 기록)" : "● 체험 모드 (이 기기에만 저장)";
    $("#modeBadge").className = "badge " + (Store.mode === "firebase" ? "on" : "");
    A.show("title");
  }

  async function login(guest) {
    const msg = $("#lgMsg"); msg.textContent = "";
    if (guest) { A.user = { cls: "손님", no: 0, label: "손님", guest: true }; A.profile = {}; return openMenu(); }
    const cls = $("#lgClass").value, no = +$("#lgNo").value;   // 반·번호만 고르면 들어가요 (비밀번호 없음)
    if (!cls || !no) { msg.textContent = "반과 번호를 골라요."; return; }
    A.user = { cls, no, label: `${cls.split("-")[1] || cls}반 ${pad(no)}`, guest: false };
    localStorage.setItem("ascent_last", JSON.stringify({ cls, no }));
    A.profile = (await Store.get(`profile/${uPath(A.user)}`)) || {};
    openMenu();
  }

  // 학생 비밀번호 바꾸기 (처음 비밀번호 0000)
  function changePw() {
    const u = A.user, m = $("#modal");
    m.innerHTML = `<div class="mcard"><h3>🔑 비밀번호 바꾸기</h3>
      <p><input type="password" id="pwOld" inputmode="numeric" maxlength="4" placeholder="지금 비밀번호 (처음은 ${CFG.STUDENT_DEFAULT_PW})"></p>
      <p><input type="password" id="pwNew" inputmode="numeric" maxlength="4" placeholder="새 비밀번호 (숫자 4자리)"></p>
      <p><input type="password" id="pwNew2" inputmode="numeric" maxlength="4" placeholder="새 비밀번호 한 번 더"></p>
      <p class="err" id="pwMsg"></p><div class="row"><button class="ghost" id="pwNo">취소</button><button class="primary" id="pwYes">바꾸기</button></div></div>`;
    m.hidden = false;
    $("#pwNo").onclick = () => (m.hidden = true);
    $("#pwYes").onclick = async () => {
      const o = $("#pwOld").value, n = $("#pwNew").value, n2 = $("#pwNew2").value, say = (t) => ($("#pwMsg").textContent = t);
      if (!/^\d{4}$/.test(n)) return say("새 비밀번호는 숫자 4자리로 해요.");
      if (n !== n2) return say("새 비밀번호 두 개가 달라요.");
      if (n === CFG.STUDENT_DEFAULT_PW) return say(`${CFG.STUDENT_DEFAULT_PW} 말고 다른 번호로 해요.`);
      const path = `roster/${u.cls}/${pad(u.no)}`, rec = await Store.get(path);
      if (!rec || (await sha256(`ascent:${u.cls}:${u.no}:${o}`)) !== rec.h) return say("지금 비밀번호가 맞지 않아요.");
      await Store.set(path, { h: await sha256(`ascent:${u.cls}:${u.no}:${n}`), t: Date.now(), changed: true });
      m.innerHTML = `<div class="mcard"><p style="font-size:1.2em">비밀번호를 바꿨어요. 다음부터 새 비밀번호로 들어와요.</p><button class="primary" id="pwOk">확인</button></div>`;
      $("#pwOk").onclick = () => (m.hidden = true);
    };
  }

  async function openMenu() {
    await loadSettings();
    const u = A.user;
    $("#menuWho").textContent = u.guest ? "손님 (연습만 기록 없이)" : `${u.cls} / ${pad(u.no)}번`;
    const save = u.guest ? null : await Store.get(`save/${uPath(u)}`);
    A.resume = save && save.mode === "solo" && save.mapVersion === CFG.MAP_VERSION ? save : null;
    $("#btnResume").hidden = !A.resume;
    if (A.resume) $("#btnResume").querySelector("small").textContent = `${World.heightM(A.resume.y + CFG.PLAYER_H)}m 지점 · 벌칙 ${(A.resume.penalties || []).length}개`;
    $("#btnSolo").disabled = u.guest; $("#btnMulti").disabled = u.guest || !A.settings.multi;
    $("#btnMulti").querySelector("small").textContent = A.settings.multi ? "반 전체 입장 · 4명씩 자동 팀" : "선생님이 대전을 꺼 두었어요";
    $("#btnPw").hidden = true;
    watchClassMatch();
    A.show("menu");
  }

  // ---------------- 판 시작 ----------------
  async function begin(mode, extra) {
    extra = extra || {};
    $("#loading").hidden = false;
    const settings = await loadSettings();
    const bank = await Quiz.buildBank(settings);
    $("#loading").hidden = true;
    A.bankInfo = bank;
    Game.start(Object.assign({ mode, settings, bank, student: A.user }, extra));
  }

  // ---------------- 대전 ----------------
  // 선생님이 반 대전을 열면 메뉴에 있던 학생은 저절로 반 대기실로 들어가요
  let menuMatchOff = null;
  function watchClassMatch() {
    if (menuMatchOff) { menuMatchOff(); menuMatchOff = null; }
    const u = A.user; if (!u || u.guest || !A.settings.multi) return;
    menuMatchOff = Store.on(`lobbies/${u.cls}/meta`, (m) => {
      const live = m && (m.status === "open" || m.status === "play");
      $("#btnMulti").querySelector("small").textContent = live ? "● 선생님이 반 대전을 열었어요 — 눌러서 입장" : "반 전체 입장 · 4명씩 자동 팀";
      $("#btnMulti").classList.toggle("live", !!live);
      if (live && document.body.dataset.screen === "menu" && !Game.state && !A.room && !A.skipAutoJoin) joinClass();
    });
  }
  // 반 대전: 방 번호 없이 반 전체가 들어오고, 선생님 화면이 4명씩 팀(= 팀 방)을 자동으로 배정
  let classOffs = [];
  function leaveClass() { classOffs.forEach((f) => f()); classOffs = []; }
  async function joinClass() {
    leaveClass(); leaveRoom();
    const u = A.user, base = `lobbies/${u.cls}`, msg = $("#roomMsg");
    const me = { pid: (u.cls + "_" + pad(u.no)).replace(/[^\w-]/g, ""), label: u.label, cls: u.cls, no: u.no };
    msg.textContent = ""; A.show("join");
    let entered = false, meta = null;
    const state = (t, i) => { $("#joinState").textContent = t; $("#joinInfo").textContent = i || ""; };
    state("반 대전에 들어가는 중…");
    classOffs.push(Store.on(base + "/meta", async (m) => {
      meta = m;
      if (!m || m.status === "closed") { entered = false; state("선생님이 아직 반 대전을 열지 않았어요", "이 화면에서 기다리면 열리는 대로 자동으로 들어가요."); return; }
      if (m.map && m.map !== CFG.MAP_VERSION) { state("게임 버전이 달라요", "새로고침(F5) 한 뒤 다시 들어와요."); return; }
      if (!entered) { entered = true; await Store.update(`${base}/players/${me.pid}`, { label: me.label, no: me.no, t: Date.now() }); }
    }));
    classOffs.push(Store.on(base + "/players", (ps) => {
      ps = ps || {}; const mine = ps[me.pid];
      if (!meta || meta.status === "closed" || !mine) return;
      const n = Object.keys(ps).length;
      if (!mine.team) { state("✔ 입장 완료! 팀 배정을 기다려요", `지금 ${n}명 들어왔어요. 선생님이 4명씩 팀을 짜 줄 거예요.`); return; }
      if (A.room && A.room.code === mine.team) return;
      if (Game.state) return;                        // 경기 중에는 팀을 바꾸지 않아요
      const mates = Object.keys(ps).filter((k) => ps[k].team === mine.team).sort((a, b) => (ps[a].no || 0) - (ps[b].no || 0));
      leaveRoom(); joinRoom(mine.team, mates.indexOf(me.pid));
    }));
  }
  async function joinRoom(code, colorIdx) {
    const msg = $("#roomMsg"); msg.textContent = "";
    const me = { pid: (A.user.cls + "_" + pad(A.user.no)).replace(/[^\w-]/g, ""), label: A.user.label, cls: A.user.cls, no: A.user.no, colorIdx: colorIdx >= 0 ? colorIdx : null };
    const R = Net.room(code, me);
    try { await R.join(); } catch (e) { msg.textContent = e.message; return; }
    A.room = R;
    A.show("lobby");
    $("#lobbyCode").textContent = /-\d+$/.test(code) ? code.split("-").pop() + "팀" : code;
    const draw = () => {
      const ps = Object.values(R.players);
      $("#lobbyList").innerHTML = ps.map((p) => `<li style="--c:${p.color}"><b>${esc(p.label)}</b>${p.label === me.label ? " (나)" : ""}</li>`).join("") || "<li>들어오는 중…</li>";
      $("#lobbyMsg").textContent = R.meta.status === "play" ? "시작!" : "선생님이 시작하면 모두 함께 출발해요.";
    };
    R.onPlayers = draw;
    R.onMeta = (m) => {
      draw();
      if ((m.status === "play" || m.status === "paused") && !Game.state && document.body.dataset.screen === "lobby") begin("multi", { net: R });
      if (m.status === "ended" && document.body.dataset.screen === "lobby") { leaveRoom(); leaveClass(); openMenu(); }
    };
    draw();
    if (R.meta.status === "play") begin("multi", { net: R });
  }
  function leaveRoom() { if (A.room) A.room.leave(); A.room = null; }

  // 오답 → 방해 카드 대상 고르기 (8초 안에 안 고르면 자동)
  A.pickTarget = (card, opps) => new Promise((resolve) => {
    if (!opps.length) return resolve(null);
    if (opps.length === 1) return resolve(opps[0]);
    const m = $("#modal");
    const C = ATTACKS[card];
    let left = 8;
    m.innerHTML = `<div class="mcard"><h3>${C.icon} 방해 카드: ${C.name}</h3><p>${C.desc}<br>누구에게 보낼까요? <span id="pkT">${left}</span>초</p>
      <div class="targets">${opps.map((o, i) => `<button data-i="${i}" style="--c:${o.color}">${esc(o.label)}</button>`).join("")}</div></div>`;
    m.hidden = false;
    const done = (o) => { clearInterval(tm); m.hidden = true; m.innerHTML = ""; resolve(o); };
    const tm = setInterval(() => { left--; const e = $("#pkT"); if (e) e.textContent = left; if (left <= 0) done(opps[Math.floor(Math.random() * opps.length)]); }, 1000);
    m.querySelector(".targets").onclick = (e) => { const b = e.target.closest("button"); if (b) done(opps[+b.dataset.i]); };
  });

  // ---------------- 저장 · 기록 ----------------
  A.logAnswer = (G, entry, res) => { (G.answers || (G.answers = [])).push({ k: entry.key, u: entry.unit || 0, ty: entry.type, ok: res.correct ? 1 : 0, to: res.timeout ? 1 : 0, ms: res.ms, p: String(entry.prompt).slice(0, 80) }); };

  A.saveRun = async (G, state, final, summary) => {
    const u = A.user; if (!u || u.guest || G.mode === "practice") return;
    const base = uPath(u);
    const rec = {
      mode: G.mode, map: CFG.MAP_VERSION, t: G.startedAt, upd: Date.now(), best: G.stats.best, falls: G.stats.falls, asked: G.stats.asked, correct: G.stats.correct,
      noAns: G.stats.noAns, summit: !!(summary && summary.summit), playMs: Math.round(G.playMs), units: G.bank.units.join(","), final: !!final,
      wrong: G.stats.wrong.slice(-30).map((w) => ({ p: String(w.prompt).slice(0, 80), a: String(w.answer).slice(0, 60), g: w.given == null ? "" : String(w.given).slice(0, 60), u: w.unit || 0, ty: w.type, to: w.timeout ? 1 : 0 })),
      answers: (G.answers || []).slice(-60), room: G.net && G.net.code !== "BOT" ? G.net.code : "",
    };
    if (G.mode === "multi" && G.net && G.net.code === "BOT") { G.net.myBest = G.stats.best; G.net.myAsked = G.stats.asked; G.net.myCorrect = G.stats.correct; return; }
    try {
      await Store.set(`runs/${base}/${G.runId}`, rec);
      if (G.mode === "solo") {
        if (final && summary && summary.summit) await Store.remove(`save/${base}`);
        else await Store.set(`save/${base}`, state);
      }
    } catch (e) { console.warn("기록 저장 실패", e); }
  };

  A.addCollection = (G, type) => {
    if (!A.user || A.user.guest || G.mode === "practice") return;
    const c = A.profile.collection || (A.profile.collection = {});
    c[type] = (c[type] || 0) + 1;
    if (type === "crown") A.profile.crown = true;
    Store.set(`profile/${uPath(A.user)}/collection`, c);
    if (type === "crown") Store.set(`profile/${uPath(A.user)}/crown`, true);
  };
  A.unlock = (G, k) => {
    if (!A.user || A.user.guest) return;
    const a = A.profile.ach || (A.profile.ach = {});
    if (a[k]) return;
    a[k] = Date.now();
    Store.set(`profile/${uPath(A.user)}/ach/${k}`, a[k]);
  };

  // ---------------- 결과 화면 (설계서 10쪽 수업 종료) ----------------
  A.showResult = (s, G) => {
    const acc = s.asked ? (s.correct / s.asked * 100).toFixed(1) : "-";
    const title = { summit: "🏆 정상 정복!", time: "⏱ 시간 종료", teacher: "수업 종료", lost: "경기 종료", quit: "오늘의 등반 기록" }[s.reason] || "등반 기록";
    const items = s.collected.map((id) => World.items.find((i) => i.id === id)).filter(Boolean);
    const coins = items.filter((i) => i.type === "coin").length;
    const special = items.filter((i) => i.type !== "coin").map((i) => i.type==="glimmer"?"별빛 조각":REGIONS[i.region].itemName);
    document.body.classList.toggle("victory", !!s.summit);
    let html = `${s.summit ? '<img class="vcrown" src="assets/ui/victory_crown.png" alt="">' : ""}<h2>${title}</h2>
      <div class="stats">
        <div><b>${s.height}m</b><span>현재 높이</span></div><div><b>${s.best}m</b><span>최고 높이</span></div>
        <div><b>${s.falls}</b><span>추락</span></div><div><b>${s.cleansed||0}</b><span>방해물 정화</span></div><div><b>${s.correct}/${s.asked}</b><span>영어 정답 (${acc}%)</span></div>
        <div><b>${Math.floor(s.playMs / 60000)}분 ${Math.floor(s.playMs / 1000) % 60}초</b><span>등반 시간</span></div>
      </div>
      <p class="muted">수집: 은화 ${coins}개${special.length ? " · " + special.join(", ") : ""} · 비밀 통로 ${s.secrets.length}곳${s.ach.length ? "<br>새 업적: " + s.ach.map((k) => "🏆 " + ACHIEVEMENTS[k].name).join(", ") : ""}</p>`;
    if (s.mode === "multi" && G.net) {
      const rk = G.net.ranking();
      html += `<h3>대전 순위</h3><table class="tbl"><tr><th>순위</th><th>학생</th><th>최고 높이</th><th>정답률</th></tr>${rk.map((r, i) => `<tr${r.pid === G.net.pid ? ' class="me"' : ""}><td>${r.win ? "🏆" : pad(i + 1)}</td><td style="color:${r.color}">${esc(r.label)}</td><td>${r.best}m</td><td>${r.asked ? (r.correct / r.asked * 100).toFixed(1) + "%" : "-"}</td></tr>`).join("")}</table>`;
    }
    if (s.wrong.length) {
      html += `<h3>다시 볼 문제 (${s.wrong.length})</h3><ul class="wrongs">${s.wrong.map((w) => `<li>${esc(w.prompt).replace(/\n/g, " ")} → <b>${esc(w.answer)}</b>${w.timeout ? " <i>(미응답)</i>" : ""}</li>`).join("")}</ul>
        <button class="primary" id="btnReview">틀린 문제 다시 풀기</button>`;
    }
    html += `<div class="row"><button class="ghost" id="btnResMenu">메뉴로</button>${s.mode === "solo" && !s.summit ? '<button class="primary" id="btnResGo">이어서 등반</button>' : ""}</div>`;
    $("#resultBody").innerHTML = html;
    A.show("result");
    $("#btnResMenu").onclick = () => { leaveRoom(); leaveClass(); openMenu(); };
    const go = $("#btnResGo"); if (go) go.onclick = async () => { const sv = await Store.get(`save/${uPath(A.user)}`); begin("solo", { resume: sv }); };
    const rv = $("#btnReview"); if (rv) rv.onclick = () => review(s.wrong);
  };

  // 오답 다시 풀기 (복습 달인 업적)
  async function review(wrong) {
    const bank = A.bankInfo;
    let fixed = 0;
    for (const w of wrong) {
      const q = bank && bank.regions.flat().find((x) => Quiz.keyOf(x) === w.key);
      if (!q) continue;
      const res = await Quiz.ask(Object.assign({}, q, { choices: q.choices && q.choices.slice() }), { no: 0, title: "복습", time: 0, tts: !A.prefs.noTTS });
      if (res.correct) fixed++;
    }
    if (!A.user.guest && fixed) {
      A.profile.reviewed = (A.profile.reviewed || 0) + fixed;
      await Store.set(`profile/${uPath(A.user)}/reviewed`, A.profile.reviewed);
      if (A.profile.reviewed >= 5) A.unlock({ mode: "solo" }, "review5");
    }
    const rv = $("#btnReview"); if (rv) { rv.disabled = true; rv.textContent = `복습 완료: ${fixed}개 맞힘`; }
  }

  // ---------------- 세 가지 기록 (설계서 10쪽) ----------------
  async function openBoard() {
    const st = A.settings;
    const roster = (await Store.get("roster")) || {};
    const classes = [...new Set([...(st.classes || CFG.CLASSES), ...Object.keys(roster)])];
    $("#bdClass").innerHTML = classes.map((c) => `<option>${esc(c)}</option>`).join("");
    if (A.user && !A.user.guest) $("#bdClass").value = A.user.cls;
    A.show("board");
    drawBoard();
  }
  async function drawBoard() {
    const cls = $("#bdClass").value, mode = $("#bdMode").value, tab = document.querySelector("#bdTabs .on").dataset.tab, day = $("#bdDay").value;
    const runs = (await Store.get(`runs/${cls}`)) || {};
    const today = new Date().toDateString();
    const rows = Object.entries(runs).map(([no, rs]) => {
      const list = Object.values(rs || {}).filter((r) => r.mode === mode && r.map === CFG.MAP_VERSION && (day === "all" || new Date(r.t).toDateString() === today));
      if (!list.length) return null;
      const best = Math.max(...list.map((r) => r.best || 0));
      const done = list.filter((r) => r.summit);
      const minFalls = done.length ? Math.min(...done.map((r) => r.falls)) : null;
      const asked = list.reduce((n, r) => n + (r.asked || 0), 0), correct = list.reduce((n, r) => n + (r.correct || 0), 0);
      return { no, best, falls: minFalls, anyFalls: Math.min(...list.map((r) => r.falls || 0)), asked, correct, acc: asked ? correct / asked * 100 : null, t: Math.min(...list.map((r) => r.upd || r.t)) };
    }).filter(Boolean);
    let sorted, head, cell;
    if (tab === "height") { sorted = rows.sort((a, b) => b.best - a.best || a.t - b.t); head = "최고 높이"; cell = (r) => r.best + "m"; }
    else if (tab === "falls") { sorted = rows.filter((r) => r.falls !== null).sort((a, b) => a.falls - b.falls); head = "최소 추락 (완주)"; cell = (r) => r.falls + "회"; }
    else { sorted = rows.filter((r) => r.asked >= 10).sort((a, b) => b.acc - a.acc || b.correct - a.correct); head = "영어 정답률 (10문항 이상)"; cell = (r) => r.acc.toFixed(1) + "%"; }
    let rank = 0, prev = null;
    $("#bdTable").innerHTML = `<tr><th>순위</th><th>학생</th><th>${head}</th><th>최고 높이</th><th>추락</th><th>정답률</th></tr>` + (sorted.map((r, i) => {
      const key = cell(r); if (key !== prev) rank = i + 1; prev = key;   // 동률은 공동 순위
      const me = A.user && !A.user.guest && A.user.cls === cls && pad(A.user.no) === r.no;
      return `<tr${me ? ' class="me"' : ""}><td>${pad(rank)}</td><td>${esc(cls)} / ${r.no}</td><td><b>${key}</b></td><td>${r.best}m</td><td>${r.falls ?? r.anyFalls}</td><td>${r.acc == null ? "-" : r.acc.toFixed(1) + "%"}</td></tr>`;
    }).join("") || `<tr><td colspan="6" class="muted">아직 기록이 없어요.</td></tr>`);
  }

  // ---------------- 도감 · 업적 · 치장 (설계서 8쪽) ----------------
  function openBook() {
    const c = (A.profile && A.profile.collection) || {};
    const ach = (A.profile && A.profile.ach) || {};
    const coins = c.coin || 0;
    const kinds = [["coin", "은화"], ...REGIONS.map((r) => [r.item, r.itemName]), ["feather", "정화의 깃털"], ["glimmer","별빛 조각"], ["secret", "비밀 통로"]];
    $("#bookItems").innerHTML = kinds.map(([k, n]) => `<div class="itm ${c[k] ? "" : "lock"}"><canvas width="40" height="40" data-k="${k}"></canvas><b>${n}</b><span>${c[k] ? "× " + c[k] : "?"}</span></div>`).join("");
    document.querySelectorAll("#bookItems canvas").forEach((cv) => { const g = cv.getContext("2d"); Art.item(g, cv.dataset.k === "secret" ? "map" : cv.dataset.k, 20, 20, 0); });
    $("#bookAch").innerHTML = Object.entries(ACHIEVEMENTS).map(([k, a]) => `<li class="${ach[k] ? "got" : ""}"><b>${ach[k] ? "🏆" : "🔒"} ${a.name}</b><span>${a.desc}</span></li>`).join("");
    $("#bookHoods").innerHTML = HOODS.map((h) => `<button class="hood ${A.prefs.hood === h.c ? "on" : ""}" ${coins >= h.need ? "" : "disabled"} data-c="${h.c}" style="--c:${h.c}"><i></i>${h.name}<small>${coins >= h.need ? "" : "은화 " + h.need + "개"}</small></button>`).join("")
      + `<p class="muted">치장은 모양만 바뀌어요 (능력치 변화 없음).${A.profile.crown ? " 👑 정복 왕관 착용 중" : " 정상에 오르면 정복 왕관이 생겨요."}</p>`;
    $("#bookHoods").onclick = (e) => { const b = e.target.closest(".hood"); if (!b || b.disabled) return; A.prefs.hood = b.dataset.c; A.savePrefs(); openBook(); };
    A.show("book");
  }

  // ---------------- 설정 (접근성, 설계서 11쪽) ----------------
  function openPrefs() {
    const P = A.prefs;
    const opts = [["bigText", "글자 크게"], ["noShake", "화면 흔들림 끄기"], ["contrast", "고대비 발판"], ["gauge", "충전 게이지 보이기"], ["guide", "연습 모드 점프 궤적 안내"], ["sound", "효과음"], ["noTTS", "정답 영어 읽어 주기 끄기"]];
    $("#prefList").innerHTML = opts.map(([k, n]) => `<label class="sw"><input type="checkbox" data-k="${k}" ${P[k] ? "checked" : ""}> ${n}</label>`).join("");
    $("#prefList").onchange = (e) => { const k = e.target.dataset.k; if (k) { P[k] = e.target.checked; A.savePrefs(); } };
    A.show("prefs");
  }

  // ---------------- 연결 ----------------
  function wire() {
    $("#btnLogin").onclick = () => login(false);
    $("#lgNo").onkeydown = (e) => { if (e.key === "Enter") login(false); };
    $("#btnGuest").onclick = () => login(true);
    $("#btnSolo").onclick = async () => {
      if (A.resume && !(await confirmBox("이어하던 기록이 있어요. 새로 시작하면 이어하기 기록이 사라져요. 새로 시작할까요?"))) return;
      if (A.resume) await Store.remove(`save/${uPath(A.user)}`);
      begin("solo");
    };
    $("#btnResume").onclick = () => begin("solo", { resume: A.resume });
    $("#btnMulti").onclick = () => { A.skipAutoJoin = false; joinClass(); };
    $("#btnPw").onclick = changePw;
    document.querySelectorAll("[data-bots]").forEach((b) => (b.onclick = () => {
      const me = { pid: "me", label: A.user.guest ? "나" : A.user.label };
      begin("multi", { net: Net.bots(+b.dataset.bots, me) });
    }));
    $("#btnPractice").onclick = () => {
      $("#practiceRegions").innerHTML = REGIONS.map((r, i) => `<button data-r="${i}"><b>${r.name}</b><small>${r.from}–${r.to}m</small></button>`).join("");
      A.show("practice");
    };
    $("#practiceRegions").onclick = (e) => { const b = e.target.closest("button[data-r]"); if (b) begin("practice", { startRegion: +b.dataset.r }); };
    $("#btnBoard").onclick = openBoard;
    $("#bdTabs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; document.querySelectorAll("#bdTabs button").forEach((x) => x.classList.toggle("on", x === b)); drawBoard(); };
    ["#bdClass", "#bdMode", "#bdDay"].forEach((s) => ($(s).onchange = drawBoard));
    $("#btnBook").onclick = openBook;
    $("#btnPrefs").onclick = openPrefs;
    $("#btnLogout").onclick = () => { A.user = null; initTitle(); };
    document.querySelectorAll("[data-back]").forEach((b) => (b.onclick = () => { if (b.dataset.back === "menu") { if (["join", "lobby"].includes(document.body.dataset.screen)) A.skipAutoJoin = true; leaveRoom(); leaveClass(); A.user ? openMenu() : initTitle(); } else A.show(b.dataset.back); }));
    $("#btnPause").onclick = () => Game.togglePause();
    $("#btnPContinue").onclick = () => Game.togglePause(false);
    $("#btnPEnd").onclick = () => { $("#pause").hidden = true; const G = Game.state; if (G) { G.paused = false; Game.end("quit"); } };
    $("#btnPRestart").onclick = () => Game.restartRegion();
    $("#btnPPrefs").onclick = () => { const P = A.prefs; P.noShake = !P.noShake; A.savePrefs(); $("#btnPPrefs").textContent = "흔들림 " + (P.noShake ? "켜기" : "끄기"); };
  }

  function confirmBox(text) {
    return new Promise((res) => {
      const m = $("#modal");
      m.innerHTML = `<div class="mcard"><p>${esc(text)}</p><div class="row"><button class="ghost" id="cNo">아니요</button><button class="primary" id="cYes">네</button></div></div>`;
      m.hidden = false;
      $("#cNo").onclick = () => { m.hidden = true; res(false); };
      $("#cYes").onclick = () => { m.hidden = true; res(true); };
    });
  }
  A.confirm = confirmBox;

  A.boot = async () => {
    A.savePrefs();
    World.load(window.WORLD_DATA);
    wire();
    await Promise.all([Art.load(), Store.init()]);
    await initTitle();
    // 개발용: ?play=solo|practice|bots 로 바로 시작
    const q = new URLSearchParams(location.search);
    if (q.has("play")) {
      A.user = { cls: "손님", no: 0, label: "손님", guest: true };
      const m = q.get("play");
      if (m === "bots") begin("multi", { net: Net.bots(3, { pid: "me", label: "나" }) });
      else begin(m === "practice" ? "practice" : "solo", { startRegion: +(q.get("r") || 0) });
    }
  };
  return A;
})();
window.addEventListener("DOMContentLoaded", () => App.boot());
