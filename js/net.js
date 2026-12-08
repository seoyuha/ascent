/* =========================================================
   net.js — 2~4인 대전 (설계서 5쪽)
   · 교사가 연 방에 방 번호로 들어가는 방식 (Firebase 또는 같은 기기 체험 모드)
   · 연습 로봇과 대전: 인터넷 없이 로봇 1~3명과 바로 겨루기
   데이터: rooms/{code}/meta     { status: lobby|play|ended, startAt, timeMin, created }
           rooms/{code}/players/{pid} { label, cls, no, color, x, y, anim, face, best, asked, correct, done, t }
           rooms/{code}/attacks/{pid}/{id} { card, from, fromLabel, t }
           rooms/{code}/winner   { pid, label, t }   ← 먼저 쓴 사람만 성공 (선착순)
   ========================================================= */
"use strict";
const COLORS = ["#ff8a65", "#4fc3f7", "#aed581", "#ffd54f", "#ba68c8", "#f06292"];

const Net = (() => {
  // ---------------- 진짜 방 (Firebase / 체험 모드 공통) ----------------
  function room(code, me) {
    const pid = me.pid;
    const R = {
      code, pid, me, players: {}, meta: {}, winner: null, status: "", game: null, offs: [], sendT: 0, seen: new Set(), endTimer: null,
      async join() {
        const meta = await Store.get(`rooms/${code}/meta`);
        if (!meta) throw new Error("없는 방 번호예요.");
        if (meta.map!==CFG.MAP_VERSION) throw new Error("다른 버전의 맵입니다. 선생님이 새 버전으로 방을 만들어 주세요.");
        if (meta.status === "ended") throw new Error("이미 끝난 방이에요.");
        const ps = (await Store.get(`rooms/${code}/players`)) || {};
        const others = Object.keys(ps).filter((k) => k !== pid && ps[k].label !== me.label);
        if (others.length >= CFG.MAX_PLAYERS) throw new Error("방이 가득 찼어요 (최대 4명).");
        const used = Object.values(ps).map((p) => p.color);
        me.color = COLORS.find((c) => !used.includes(c)) || COLORS[0];
        await Store.set(`rooms/${code}/players/${pid}`, { label: me.label, cls: me.cls, no: me.no, color: me.color, x: CFG.W / 2, y: CFG.WORLD_H - 30, best: 0, asked: 0, correct: 0, t: Date.now() });
        Store.onDisconnectRemove(`rooms/${code}/players/${pid}`);
        this.offs.push(Store.on(`rooms/${code}/meta`, (m) => { this.meta = m || {}; this.onMeta && this.onMeta(this.meta); }));
        this.offs.push(Store.on(`rooms/${code}/players`, (v) => { this.players = v || {}; this.onPlayers && this.onPlayers(this.players); }));
        this.offs.push(Store.on(`rooms/${code}/winner`, (w) => { this.winner = w; if (w) this.onWinner(w); }));
        this.offs.push(Store.on(`rooms/${code}/attacks/${pid}`, (list) => this.onAttacks(list || {})));
        this.meta = meta;
        return this;
      },
      leave() { this.offs.forEach((f) => f()); this.offs = []; clearTimeout(this.endTimer); Store.remove(`rooms/${code}/attacks/${pid}`); },
      attach(game) { this.game = game; },
      detach() { this.game = null; },
      tick(dt) {
        const G = this.game && this.game.state; if (!G) return;
        this.sendT -= dt;
        if (this.sendT <= 0) {
          this.sendT = 0.12;   // 초당 8번 위치 보내기
          const p = G.p;
          Store.update(`rooms/${code}/players/${pid}`, { x: Math.round(p.x), y: Math.round(p.y), anim: p.anim, face: p.face, best: G.stats.best, asked: G.stats.asked, correct: G.stats.correct, t: Date.now() });
        }
        // 시간 제한
        if (this.meta.timeMin && this.meta.startAt) {
          const left = this.meta.startAt + this.meta.timeMin * 60000 - Store.now();
          this.status = left > 0 ? `⏱ ${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}` : "시간 종료!";
          if (left <= 0 && !G.ended) this.game.end("time");
        }
        if (this.meta.status === "ended" && !G.ended) this.game.end("teacher");
        if (this.meta.status === "paused" !== !!this._paused) { this._paused = this.meta.status === "paused"; this.game.togglePause(this._paused); }
      },
      ghosts() {
        const out = [];
        for (const [k, v] of Object.entries(this.players)) {
          if (k === pid || v.x == null) continue;
          const gh = this._gh || (this._gh = {});
          const o = gh[k] || (gh[k] = { x: v.x, y: v.y, w: CFG.PLAYER_W, h: CFG.PLAYER_H });
          o.x += (v.x - o.x) * 0.3; o.y += (v.y - o.y) * 0.3;   // 부드럽게
          Object.assign(o, { anim: v.anim || "idle", face: v.face || 1, label: v.label, color: v.color, pid: k, best: v.best });
          out.push(o);
        }
        return out;
      },
      opponents() { return Object.entries(this.players).filter(([k, v]) => k !== pid && !v.done).map(([k, v]) => ({ pid: k, label: v.label, color: v.color })); },
      sendAttack(target, card) { Store.push(`rooms/${code}/attacks/${target.pid}`, { card, from: pid, fromLabel: me.label, t: Date.now() }); },
      onAttacks(list) {
        for (const [id, a] of Object.entries(list)) {
          if (this.seen.has(id)) continue;
          this.seen.add(id);
          if (this.game) this.game.receiveAttack(a);
          Store.remove(`rooms/${code}/attacks/${pid}/${id}`);
        }
      },
      async claimWin() {
        const ok = await Store.claim(`rooms/${code}/winner`, { pid, label: me.label, t: Store.TS() });
        await Store.update(`rooms/${code}/players/${pid}`, { done: true, best: 800 });
        return ok;
      },
      onWinner(w) {
        if (w.pid === pid) return;
        this.status = `🏆 ${w.label} 정상 도착!`;
        const G = this.game && this.game.state;
        if (G && !G.ended) { this.game.toast(`🏆 ${w.label} 정상 도착! 곧 경기가 끝나요`, "#f2c14e"); this.endTimer = setTimeout(() => this.game && this.game.end("lost"), 3000); }
      },
      ranking() { return rank(this.players, this.winner); },
    };
    return R;
  }

  function rank(players, winner) {
    return Object.entries(players || {}).map(([k, v]) => ({ pid: k, label: v.label, color: v.color, best: v.best || 0, asked: v.asked || 0, correct: v.correct || 0, win: winner && winner.pid === k }))
      .sort((a, b) => (b.win - a.win) || (b.best - a.best) || ((b.asked ? b.correct / b.asked : 0) - (a.asked ? a.correct / a.asked : 0)));
  }

  // ---------------- 연습 로봇과 대전 (인터넷 필요 없음) ----------------
  function bots(n, me) {
    const names = ["로봇 A", "로봇 B", "로봇 C"];
    const list = [];
    for (let i = 0; i < n; i++) list.push({ pid: "bot" + i, label: names[i], color: COLORS[i + 1], idx: 0, wait: 1 + Math.random() * 2, hop: null, anim: "idle", x: CFG.W / 2 + (i - 1) * 60, y: CFG.WORLD_H - CFG.PLAYER_H, w: CFG.PLAYER_W, h: CFG.PLAYER_H, face: 1, best: 0, asked: 0, correct: 0, visited: new Set(), skill: 0.82 - i * 0.06, slowUntil: 0 });
    let t = 0;
    const R = {
      code: "BOT", pid: me.pid, me, status: "", game: null, winner: null,
      attach(game) { this.game = game; }, detach() { this.game = null; }, leave() {},
      tick(dt) {
        const G = this.game && this.game.state; if (!G || G.ended) return;
        if (G.paused) return;
        t += dt;
        for (const b of list) stepBot(b, dt, this);
      },
      ghosts() { return list; },
      opponents() { return list.filter((b) => !b.done).map((b) => ({ pid: b.pid, label: b.label, color: b.color })); },
      sendAttack(target) { const b = list.find((x) => x.pid === target.pid); if (b) { b.slowUntil = t + 4; } },
      async claimWin() { if (this.winner) return false; this.winner = { pid: me.pid, label: me.label }; return true; },
      ranking() {
        const G = this.game && this.game.state;
        const ps = Object.fromEntries(list.map((b) => [b.pid, b]));
        ps[me.pid] = { label: me.label + " (나)", color: "#fff", best: R.myBest || 0, asked: R.myAsked || 0, correct: R.myCorrect || 0 };
        return rank(ps, this.winner);
      },
    };
    function stepBot(b, dt, R) {
      if (b.done) return;
      const main = World.main;
      if (b.hop) {   // 점프 중 (포물선)
        const h = b.hop;
        h.k += dt / h.dur;
        const k = Math.min(1, h.k);
        b.x = h.x0 + (h.x1 - h.x0) * k;
        b.y = h.y0 + (h.y1 - h.y0) * k - Math.sin(k * Math.PI) * h.arc;
        b.anim = k < 0.5 ? "jump" : "fall";
        if (k >= 1) { b.hop = null; b.anim = "land"; b.wait = 0.8 + Math.random() * 1.6 + (t < b.slowUntil ? 2.5 : 0); }
        return;
      }
      b.wait -= dt;
      if (b.wait < 1.2 && b.anim === "land") b.anim = "idle";
      if (b.wait > 0) return;
      const cur = main[b.idx];
      if (cur && cur.safe && !b.visited.has(cur.id)) {  // 안전 발판: 문제 푸는 척
        b.visited.add(cur.id); b.asked++;
        if (Math.random() < 0.72) b.correct++;
        else if (Math.random() < 0.6 && R.game) {           // 틀리면 가끔 나에게 방해
          const card = Object.keys(ATTACKS)[Math.floor(Math.random() * Object.keys(ATTACKS).length)];
          R.game.receiveAttack({ card, fromLabel: b.label });
        }
        b.wait = 3 + Math.random() * 4; return;
      }
      const ok = Math.random() < b.skill - b.idx / main.length * 0.12;
      let to = ok ? b.idx + 1 : Math.max(0, b.idx - 1 - Math.floor(Math.random() * 4));
      to = Math.min(main.length - 1, to);
      const P = main[to];
      const x1 = P === World.floor ? CFG.W / 2 : P.x + P.w / 2 - b.w / 2;
      const y1 = (P === World.floor ? CFG.WORLD_H : P.y) - b.h;
      b.face = x1 > b.x ? 1 : -1;
      b.hop = { x0: b.x, y0: b.y, x1, y1, k: 0, dur: ok ? 0.75 : 1.1, arc: ok ? 90 : 40 };
      b.idx = to;
      b.best = Math.max(b.best, World.heightM(y1 + b.h));
      if (P.goal && !R.winner) {
        b.done = true; R.winner = { pid: b.pid, label: b.label };
        R.status = `🏆 ${b.label} 정상 도착!`;
        if (R.game) { R.game.toast(`🏆 ${b.label} 정상 도착! 곧 경기가 끝나요`, "#f2c14e"); setTimeout(() => R.game && R.game.end("lost"), 3000); }
      }
    }
    return R;
  }

  return { room, bots, rank };
})();
